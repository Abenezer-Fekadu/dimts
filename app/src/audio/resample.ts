/** Any rate to 16 kHz mono, piece by piece. Going down, each output sample is the mean of the input it covers. */
export class Resampler {
  private pos = 0; // input position of the next output sample, relative to the next input piece
  private prev = 0;
  private acc = 0; // input already summed for the output sample in progress
  private readonly r: number;
  constructor(rate: number) { this.r = rate / 16000; }
  push(x: Float32Array): Float32Array {
    const r = this.r;
    if (r === 1) return x.slice();
    if (r < 1) {
      const out: number[] = [];
      let t = this.pos;
      for (; t < x.length - 1; t += r) {
        const k = Math.floor(t), a = k < 0 ? this.prev : x[k];
        out.push(a + (x[k + 1] - a) * (t - k));
      }
      this.pos = t - x.length;
      this.prev = x[x.length - 1];
      return Float32Array.from(out);
    }
    const out = new Float32Array(Math.ceil(x.length / r) + 1);
    let n = 0, left = this.pos || r; // input still to cover for this output sample
    for (let i = 0; i < x.length; i++) {
      let w = 1;
      while (w >= left) {
        out[n++] = (this.acc + x[i] * left) / r;
        w -= left;
        this.acc = 0;
        left = r;
      }
      this.acc += x[i] * w;
      left -= w;
    }
    this.pos = left;
    return out.subarray(0, n);
  }
}
