/** Reads a language pack (.dmt). The format is described in tools/pack.py. */

export interface PackMeta { id: string; version: number; langs: string[]; files: { name: string; size: number }[] }

/** Pull exactly n bytes at a time from a stream. */
class Reader {
  private buf: Uint8Array = new Uint8Array(0);
  constructor(private r: ReadableStreamDefaultReader<Uint8Array>) {}
  private async more() {
    const { done, value } = await this.r.read();
    if (done || !value) throw new Error("The language pack is incomplete");
    this.buf = value;
  }
  /** Hands over the next n bytes in whatever pieces they arrive, without joining them. */
  async each(n: number, f: (part: Uint8Array, at: number) => void) {
    for (let at = 0; at < n;) {
      while (!this.buf.length) await this.more();
      const part = this.buf.subarray(0, n - at);
      this.buf = this.buf.subarray(part.length);
      f(part, at);
      at += part.length;
    }
  }
  async take(n: number): Promise<Uint8Array<ArrayBuffer>> {
    const out = new Uint8Array(n);
    await this.each(n, (p, at) => out.set(p, at));
    return out;
  }
  async u32() { return new DataView((await this.take(4)).buffer).getUint32(0, true); }
}

/** float16 bits -> float32 */
export function half(h: number): number {
  const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023;
  if (e === 0) return s * m * 2 ** -24;
  if (e === 31) return m ? NaN : s * Infinity;
  return s * (1 + m / 1024) * 2 ** (e - 15);
}

/**
 * Expands a pack. `alloc` gives the memory each file is written to (in the engine's own memory, so the 41 MB model
 * never exists twice). It may be called again for the same place, as WebAssembly memory can move when it grows.
 */
export async function readPack(
  gz: ReadableStream<Uint8Array>,
  alloc: (name: string, size: number) => () => Uint8Array,
): Promise<PackMeta> {
  const plain = gz.pipeThrough(new DecompressionStream("gzip") as unknown as ReadableWritablePair<Uint8Array, Uint8Array>);
  const r = new Reader(plain.getReader());
  if (new TextDecoder().decode(await r.take(4)) !== "DMP1") throw new Error("This is not a Dimts language pack");
  const meta: PackMeta = JSON.parse(new TextDecoder().decode(await r.take(await r.u32())));
  for (const file of meta.files) {
    const mem = alloc(file.name, file.size);
    let at = 0;
    const room = (n: number) => { if (at + n > file.size) throw new Error("The language pack is damaged"); };
    while (at < file.size) {
      const op = (await r.take(1))[0], n = await r.u32();
      if (op === 0) {
        room(n);
        const base = at;
        await r.each(n, (p, k) => mem().set(p, base + k));
        at += n;
      } else if (op === 1 || op === 3) {
        room(op === 1 ? n * 4 : n * 2);
        const b = await r.take(2 * n);
        if (op === 1) {
          const v = new Float32Array(n);
          for (let i = 0; i < n; i++) v[i] = half(b[i] | (b[n + i] << 8));
          mem().set(new Uint8Array(v.buffer), at);
          at += 4 * n;
        } else {
          const v = new Uint8Array(2 * n);
          for (let i = 0; i < n; i++) { v[2 * i] = b[i]; v[2 * i + 1] = b[n + i]; }
          mem().set(v, at);
          at += 2 * n;
        }
      } else if (op === 2) {
        room(n * 4);
        const rows = await r.u32(), scale = new Float32Array((await r.take(4 * rows)).buffer);
        const q = new Int8Array((await r.take(n)).buffer), v = new Float32Array(n), cols = n / rows;
        for (let i = 0; i < n; i++) v[i] = q[i] * scale[(i / cols) | 0];
        mem().set(new Uint8Array(v.buffer), at);
        at += 4 * n;
      } else throw new Error("The language pack needs a newer version of the app");
    }
  }
  return meta;
}
