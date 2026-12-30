//! A small speaker embedding: log-mel features, five depthwise-separable blocks, attentive pooling. The weights
//! (voices.bin, made by train/export.py) are inside the binary, so telling people apart never needs the internet.

const RATE: f32 = 16000.0;
const FFT: usize = 512;
const WIN: usize = 400;
const HOP: usize = 160;
const MEL: usize = 40;
pub const DIM: usize = 96;
static BIN: &[u8] = include_bytes!("../voices.bin");

/// A layer: 8-bit weights with a scale for each output, and a bias. Batch normalization is folded in.
struct Layer {
    w: Vec<f32>,
    b: Vec<f32>,
    inp: usize,
}
struct Reader(usize);
impl Reader {
    fn u16(&mut self) -> usize {
        self.0 += 2;
        u16::from_le_bytes([BIN[self.0 - 2], BIN[self.0 - 1]]) as usize
    }
    fn f32s(&mut self, n: usize) -> Vec<f32> {
        let v = BIN[self.0..self.0 + 4 * n].chunks_exact(4).map(|c| f32::from_le_bytes([c[0], c[1], c[2], c[3]])).collect();
        self.0 += 4 * n;
        v
    }
    fn layer(&mut self) -> Layer {
        let (out, inp) = (self.u16(), self.u16());
        let (s, b) = (self.f32s(out), self.f32s(out));
        let w = BIN[self.0..self.0 + out * inp].iter().enumerate().map(|(i, &q)| q as i8 as f32 * s[i / inp]).collect();
        self.0 += out * inp;
        Layer { w, b, inp }
    }
}

#[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
#[inline(always)]
fn dot(a: &[f32], b: &[f32]) -> f32 {
    use core::arch::wasm32::*;
    let n = a.len().min(b.len());
    // SAFETY: every load is inside the first n numbers of both slices; wasm has no alignment to keep.
    unsafe {
        let (p, q) = (a.as_ptr(), b.as_ptr());
        let l = |i: usize| f32x4_mul(v128_load(p.add(i) as *const v128), v128_load(q.add(i) as *const v128));
        let mut s = [f32x4_splat(0.0); 4];
        let mut i = 0;
        while i + 16 <= n {
            s[0] = f32x4_add(s[0], l(i));
            s[1] = f32x4_add(s[1], l(i + 4));
            s[2] = f32x4_add(s[2], l(i + 8));
            s[3] = f32x4_add(s[3], l(i + 12));
            i += 16;
        }
        let t = f32x4_add(f32x4_add(s[0], s[1]), f32x4_add(s[2], s[3]));
        let mut r = f32x4_extract_lane::<0>(t) + f32x4_extract_lane::<1>(t) + f32x4_extract_lane::<2>(t) + f32x4_extract_lane::<3>(t);
        while i < n {
            r += *p.add(i) * *q.add(i);
            i += 1;
        }
        r
    }
}
#[cfg(not(all(target_arch = "wasm32", target_feature = "simd128")))]
fn dot(a: &[f32], b: &[f32]) -> f32 {
    a.iter().zip(b).map(|(x, y)| x * y).sum()
}

impl Layer {
    fn out(&self) -> usize {
        self.b.len()
    }
    /// Every row of x by the matrix.
    fn all(&self, x: &[f32]) -> Vec<f32> {
        let mut y = Vec::with_capacity(x.len() / self.inp * self.out());
        for r in x.chunks_exact(self.inp) {
            for (w, b) in self.w.chunks_exact(self.inp).zip(&self.b) {
                y.push(dot(r, w) + b);
            }
        }
        y
    }
    /// Each channel by itself along the time, with gaps of d.
    fn along(&self, x: &[f32], d: usize) -> Vec<f32> {
        let (c, k) = (self.out(), self.inp);
        let t = x.len() / c;
        let mut y = Vec::with_capacity(x.len());
        for _ in 0..t {
            y.extend_from_slice(&self.b);
        }
        for j in 0..k {
            for i in 0..t {
                let Some(at) = (i + d * j).checked_sub(d * (k / 2)).filter(|&a| a < t) else { continue };
                let (row, from) = (&mut y[i * c..(i + 1) * c], &x[at * c..(at + 1) * c]);
                for q in 0..c {
                    row[q] += from[q] * self.w[q * k + j];
                }
            }
        }
        y
    }
}
fn relu(x: &mut [f32]) {
    x.iter_mut().for_each(|v| *v = v.max(0.0));
}

pub struct Voices {
    first: Layer,
    blocks: Vec<[Layer; 3]>,
    merge: Layer,
    ask: Layer,
    weigh: Layer,
    last: Layer,
    bank: Vec<(usize, Vec<f32>)>,
    window: Vec<f32>,
    turn: Vec<(f32, f32)>,
}
const GAPS: [usize; 5] = [1, 2, 3, 4, 6];

impl Voices {
    #[allow(clippy::new_without_default)]
    pub fn new() -> Self {
        let mut r = Reader(0);
        let first = r.layer();
        let blocks = GAPS.iter().map(|_| [r.layer(), r.layer(), r.layer()]).collect();
        let (merge, ask, weigh, last) = (r.layer(), r.layer(), r.layer(), r.layer());
        let (mel, hz) = (|f: f32| 2595.0 * (1.0 + f / 700.0).log10(), |m: f32| 700.0 * (10f32.powf(m / 2595.0) - 1.0));
        let (a, b) = (mel(60.0), mel(7600.0));
        let p: Vec<f32> = (0..MEL + 2).map(|i| hz(a + (b - a) * i as f32 / (MEL + 1) as f32)).collect();
        let bank = (0..MEL)
            .map(|i| {
                let v: Vec<f32> = (0..=FFT / 2)
                    .map(|k| {
                        let f = k as f32 * RATE / FFT as f32;
                        ((f - p[i]) / (p[i + 1] - p[i])).min((p[i + 2] - f) / (p[i + 2] - p[i + 1])).max(0.0)
                    })
                    .collect();
                let from = v.iter().position(|&x| x > 0.0).unwrap_or(0);
                let to = v.iter().rposition(|&x| x > 0.0).map_or(from, |k| k + 1);
                (from, v[from..to].to_vec())
            })
            .collect();
        let tau = std::f32::consts::TAU;
        Voices {
            first,
            blocks,
            merge,
            ask,
            weigh,
            last,
            bank,
            window: (0..WIN).map(|i| 0.5 - 0.5 * (tau * i as f32 / (WIN - 1) as f32).cos()).collect(),
            turn: (0..FFT / 2).map(|i| (tau * i as f32 / FFT as f32).cos()).zip((0..FFT / 2).map(|i| -(tau * i as f32 / FFT as f32).sin())).collect(),
        }
    }
    fn fft(&self, x: &mut [(f32, f32)]) {
        let n = x.len();
        let bits = n.trailing_zeros();
        for i in 0..n {
            let j = i.reverse_bits() >> (usize::BITS - bits);
            if j > i {
                x.swap(i, j);
            }
        }
        let mut len = 2;
        while len <= n {
            for part in x.chunks_exact_mut(len) {
                let (lo, hi) = part.split_at_mut(len / 2);
                for (k, (a, b)) in lo.iter_mut().zip(hi).enumerate() {
                    let (c, s) = self.turn[k * (n / len)];
                    let v = (b.0 * c - b.1 * s, b.0 * s + b.1 * c);
                    *b = (a.0 - v.0, a.1 - v.1);
                    *a = (a.0 + v.0, a.1 + v.1);
                }
            }
            len *= 2;
        }
    }
    /// Loudness in 40 bands every 10 ms, without what stays the same all the time (the microphone, the room).
    fn features(&self, pcm: &[f32]) -> Vec<f32> {
        let gain = 0.08 / ((pcm.iter().map(|x| x * x).sum::<f32>() / pcm.len() as f32).sqrt() + 1e-4);
        let t = (pcm.len() - WIN) / HOP + 1;
        let mut y = Vec::with_capacity(t * MEL);
        let mut z = vec![(0.0, 0.0); FFT];
        for i in 0..t {
            z.fill((0.0, 0.0));
            for ((q, x), w) in z.iter_mut().zip(&pcm[i * HOP..i * HOP + WIN]).zip(&self.window) {
                q.0 = x * w * gain;
            }
            self.fft(&mut z);
            for (from, w) in &self.bank {
                y.push((w.iter().zip(&z[*from..]).map(|(w, q)| w * (q.0 * q.0 + q.1 * q.1)).sum::<f32>() + 1e-6).ln());
            }
        }
        for k in 0..MEL {
            let m = y.iter().skip(k).step_by(MEL).sum::<f32>() / t as f32;
            y.iter_mut().skip(k).step_by(MEL).for_each(|v| *v -= m);
        }
        y
    }
    /// At least a tenth of a second of sound (16 kHz) as 96 numbers of length one.
    pub fn embed(&self, pcm: &[f32]) -> Option<Vec<f32>> {
        if pcm.len() < 1600 {
            return None;
        }
        let f = self.features(pcm);
        let t0 = f.len() / MEL;
        // the first layer looks at five steps and moves by two; its weights are [channel][band][step]
        let mut pad = vec![0.0; (t0 + 4) * MEL];
        pad[2 * MEL..2 * MEL + f.len()].copy_from_slice(&f);
        let t = t0.div_ceil(2);
        let mut wide = Vec::with_capacity(t * 5 * MEL);
        for i in 0..t {
            wide.extend_from_slice(&pad[2 * i * MEL..(2 * i + 5) * MEL]);
        }
        let mut x = self.first.all(&wide);
        relu(&mut x);
        let c = self.first.out();
        let deep = c * self.blocks.len();
        let mut all = vec![0.0; t * deep];
        for (n, [a, d, b]) in self.blocks.iter().enumerate() {
            let mut h = a.all(&x);
            relu(&mut h);
            h = d.along(&h, GAPS[n]);
            relu(&mut h);
            h = b.all(&h);
            x.iter_mut().zip(&h).for_each(|(x, h)| *x += h);
            for i in 0..t {
                all[i * deep + n * c..i * deep + (n + 1) * c].copy_from_slice(&x[i * c..(i + 1) * c]);
            }
        }
        let mut m = self.merge.all(&all);
        relu(&mut m);
        let mut q = self.ask.all(&m);
        q.iter_mut().for_each(|v| *v = v.tanh());
        let w = self.weigh.all(&q);
        let p = self.merge.out();
        let mut stats = vec![0.0; 2 * p];
        for k in 0..p {
            let top = (0..t).fold(f32::MIN, |a, i| a.max(w[i * p + k]));
            let (mut s, mut a, mut b) = (0.0, 0.0, 0.0);
            for i in 0..t {
                let (e, v) = ((w[i * p + k] - top).exp(), m[i * p + k]);
                s += e;
                a += e * v;
                b += e * v * v;
            }
            a /= s;
            stats[k] = a;
            stats[p + k] = (b / s - a * a).max(1e-6).sqrt();
        }
        let mut e = self.last.all(&stats);
        let n = e.iter().map(|x| x * x).sum::<f32>().sqrt().max(1e-9);
        e.iter_mut().for_each(|x| *x /= n);
        Some(e)
    }
}

// ---- for JavaScript
static MODEL: std::sync::OnceLock<Voices> = std::sync::OnceLock::new();
/// Room for n numbers, kept until the page is gone.
#[unsafe(no_mangle)]
pub extern "C" fn voices_room(n: usize) -> *mut f32 {
    Box::leak(vec![0f32; n].into_boxed_slice()).as_mut_ptr()
}
/// # Safety
/// `pcm` holds n numbers and `out` has room for 96, both from voices_room.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn voices_embed(pcm: *const f32, n: usize, out: *mut f32) -> i32 {
    let (x, y) = unsafe { (std::slice::from_raw_parts(pcm, n), std::slice::from_raw_parts_mut(out, DIM)) };
    match MODEL.get_or_init(Voices::new).embed(x) {
        Some(e) => {
            y.copy_from_slice(&e);
            1
        }
        None => 0,
    }
}
