import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { BLOCK, BLOCK_BYTES, decode, Encoder, wav } from "../src/audio/adpcm";
import { Resampler } from "../src/audio/resample";
import { half, readPack } from "../src/engine/pack";
import { CATALOG } from "../src/store/catalog";

const tone = (n: number, rate: number, f = 440) => Float32Array.from({ length: n }, (_, i) => 0.4 * Math.sin((2 * Math.PI * f * i) / rate));

describe("sound", () => {
  it("ADPCM is a quarter of the size and close to the original", async () => {
    const x = tone(BLOCK * 3 + 100, 16000), e = new Encoder(), parts: Uint8Array[] = [];
    for (let i = 0; i < x.length; i += 777) parts.push(e.push(x.subarray(i, i + 777)));
    parts.push(e.finish());
    const all = Buffer.concat(parts), y = decode(all);
    expect(all.length).toBe(4 * BLOCK_BYTES);
    let s = 0, n = 0;
    for (let i = 200; i < x.length; i++) { s += x[i] ** 2; n += (x[i] - y[i] / 32767) ** 2; }
    expect(10 * Math.log10(s / n)).toBeGreaterThan(25);
    // one block alone (after a crash, say) still decodes
    expect(decode(all.subarray(BLOCK_BYTES, 2 * BLOCK_BYTES))[50]).toBe(y[BLOCK + 50]);
    expect(wav([all]).size).toBe(44 + 2 * 4 * BLOCK);
  });
  it.each([48000, 44100, 16000, 8000])("%i Hz becomes 16 kHz, in any pieces", (rate) => {
    const x = tone(rate, rate), r = new Resampler(rate), out: number[] = [];
    for (let i = 0; i < x.length; i += 1000) out.push(...r.push(x.subarray(i, i + 1000)));
    expect(Math.abs(out.length - 16000)).toBeLessThan(4);
    let crossings = 0;
    for (let i = 1; i < out.length; i++) if (out[i - 1] < 0 && out[i] >= 0) crossings++;
    expect(Math.abs(crossings - 440)).toBeLessThan(3);
  });
});

describe("language pack", () => {
  it("reads float16", () => { expect([0x3c00, 0xc000, 0x3555, 1, 0].map(half)).toEqual([1, -2, 0.333251953125, 2 ** -24, 0]); });
  const am = CATALOG.find((p) => p.id === "am")!, file = new URL("../public/" + am.file, import.meta.url);
  it.skipIf(!existsSync(file))("the Amharic pack matches the catalog and unpacks", async () => {
    const gz = readFileSync(file), mem: Record<string, Uint8Array> = {};
    expect(gz.length).toBe(am.bytes);
    expect(createHash("sha256").update(gz).digest("hex")).toBe(am.sha256);
    const meta = await readPack(new Blob([gz]).stream(), (n, size) => { const m = (mem[n] = new Uint8Array(size)); return () => m; });
    expect(meta.id).toBe("am");
    expect(Object.keys(mem)).toEqual(["asr.tzf", "vad.onnx", "para.tpar"]);
    expect(createHash("sha256").update(mem["asr.tzf"]).digest("hex")).toMatchInlineSnapshot(`"1e1a131e8bde85c3f4d9847d8696e3b0e86ac4d179673bb142b28506026d5fa3"`);
  });
  it("refuses a cut or foreign file", async () => {
    const z = (b: Uint8Array) => new Blob([b as BlobPart]).stream().pipeThrough(new CompressionStream("gzip"));
    const a = () => () => new Uint8Array(0);
    await expect(readPack(z(new TextEncoder().encode("hello world")), a)).rejects.toThrow("not a Dimts");
    await expect(readPack(z(new TextEncoder().encode("DMP1\x05\0\0\0{}")), a)).rejects.toThrow("incomplete");
  });
});
