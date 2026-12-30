/**
 * Speech kept at 4 bits a sample (IMA ADPCM, 16 kHz): an hour is 29 MB instead of 115 MB, encoding costs next to
 * nothing on an old phone, and every block stands alone, so a recording cut off by a dead battery is still readable.
 */
export const BLOCK = 4096; // samples
export const BLOCK_BYTES = 4 + BLOCK / 2;

const INDEX = [-1, -1, -1, -1, 2, 4, 6, 8];
const STEP = Int16Array.from({ length: 89 }, () => 0);
[7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209,
  230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749,
  3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623,
  27086, 29794, 32767].forEach((v, i) => (STEP[i] = v));

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
function advance(p: number, i: number, n: number): number {
  const s = STEP[i];
  let d = s >> 3;
  if (n & 4) d += s;
  if (n & 2) d += s >> 1;
  if (n & 1) d += s >> 2;
  return clamp(n & 8 ? p - d : p + d, -32768, 32767);
}

export class Encoder {
  private hold = new Float32Array(BLOCK);
  private n = 0;
  private index = 0;
  /** Whole blocks ready so far (maybe empty). */
  push(x: Float32Array): Uint8Array<ArrayBuffer> {
    const out = new Uint8Array(Math.floor((this.n + x.length) / BLOCK) * BLOCK_BYTES);
    let o = 0;
    for (let i = 0; i < x.length;) {
      const k = Math.min(BLOCK - this.n, x.length - i);
      this.hold.set(x.subarray(i, i + k), this.n);
      this.n += k;
      i += k;
      if (this.n === BLOCK) { out.set(this.block(), o); o += BLOCK_BYTES; this.n = 0; }
    }
    return out;
  }
  /** The last block, padded with silence. */
  finish(): Uint8Array<ArrayBuffer> {
    if (!this.n) return new Uint8Array(0);
    this.hold.fill(0, this.n);
    this.n = 0;
    return this.block();
  }
  private block() {
    const b = new Uint8Array(BLOCK_BYTES), v = (i: number) => clamp(Math.round(this.hold[i] * 32767), -32768, 32767);
    let p = v(0), i = this.index;
    b[0] = p & 255; b[1] = (p >> 8) & 255; b[2] = i;
    for (let k = 0; k < BLOCK; k++) {
      let d = v(k) - p, n = 0, s = STEP[i];
      if (d < 0) { n = 8; d = -d; }
      if (d >= s) { n |= 4; d -= s; }
      s >>= 1; if (d >= s) { n |= 2; d -= s; }
      s >>= 1; if (d >= s) n |= 1;
      p = advance(p, i, n);
      i = clamp(i + INDEX[n & 7], 0, 88);
      b[4 + (k >> 1)] |= k & 1 ? n << 4 : n;
    }
    this.index = i;
    return b;
  }
}

export function decode(b: Uint8Array): Int16Array<ArrayBuffer> {
  const blocks = Math.floor(b.length / BLOCK_BYTES), out = new Int16Array(blocks * BLOCK);
  for (let j = 0, o = 0; j < blocks; j++) {
    const at = j * BLOCK_BYTES;
    let p = ((b[at] | (b[at + 1] << 8)) << 16) >> 16, i = clamp(b[at + 2], 0, 88);
    for (let k = 0; k < BLOCK; k++) {
      const n = (b[at + 4 + (k >> 1)] >> (k & 1 ? 4 : 0)) & 15;
      p = advance(p, i, n);
      i = clamp(i + INDEX[n & 7], 0, 88);
      out[o++] = p;
    }
  }
  return out;
}

/** How loud the sound is along the way, 0 to 1, in n steps. Looks at a few blocks of each, so hours take no time. */
export function levels(parts: Uint8Array[], n: number): number[] {
  const at = parts.flatMap((p) => Array.from({ length: Math.floor(p.length / BLOCK_BYTES) }, (_, k) => p.subarray(k * BLOCK_BYTES, (k + 1) * BLOCK_BYTES)));
  const loud = Array.from({ length: n }, (_, k) => {
    const from = Math.floor((k * at.length) / n), to = Math.max(from + 1, Math.floor(((k + 1) * at.length) / n)), step = Math.max(1, (to - from) / 4);
    let sum = 0, count = 0;
    for (let j = from; j < to && j < at.length; j += step) for (const v of decode(at[Math.floor(j)])) { sum += v * v; count++; }
    return Math.sqrt(sum / (count || 1));
  });
  // from the quietest to the loudest part: music is loud all along, and would be one flat band
  const order = [...loud].sort((a, b) => a - b), low = order[Math.floor(n * 0.05)] ?? 0, top = Math.max((order[Math.floor(n * 0.95)] ?? 0) - low, 1);
  return loud.map((v) => Math.max(0, Math.min(1, (v - low) / top)));
}

/** A playable, seekable WAV file. Built in pieces so the browser can keep it on disk. */
export function wav(parts: Uint8Array[]): Blob {
  const pcm = parts.map((p) => new Blob([decode(p)])), bytes = pcm.reduce((n, p) => n + p.size, 0);
  const h = new DataView(new ArrayBuffer(44)), tag = (o: number, s: string) => [...s].forEach((c, i) => h.setUint8(o + i, c.charCodeAt(0)));
  tag(0, "RIFF"); h.setUint32(4, 36 + bytes, true); tag(8, "WAVEfmt ");
  h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 1, true); h.setUint32(24, 16000, true);
  h.setUint32(28, 32000, true); h.setUint16(32, 2, true); h.setUint16(34, 16, true); tag(36, "data"); h.setUint32(40, bytes, true);
  return new Blob([h, ...pcm], { type: "audio/wav" });
}
export function toFloat(p: Int16Array): Float32Array {
  const f = new Float32Array(p.length);
  for (let i = 0; i < p.length; i++) f[i] = p[i] / 32768;
  return f;
}
