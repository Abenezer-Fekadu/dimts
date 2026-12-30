import { del, delParts, get, part, parts, put } from "./db";
import { CATALOG, packInfo, type PackInfo } from "./catalog";
import { native } from "../engine/native";

/** A pack on this device, kept as it was downloaded in parts of 1 MB, so a lost connection only loses the last part. */
interface Stored { id: string; version: number; bytes: number; count: number; done: boolean }
const PART = 1 << 20;

export async function installed(): Promise<string[]> {
  if (native) return native.packs();
  const out: string[] = [];
  for (const p of CATALOG) if ((await get<Stored>("packs", p.id))?.done) out.push(p.id);
  return out;
}
/** Bytes of an unfinished download. */
export async function partial(id: string): Promise<number> {
  const s = await get<Stored>("packs", id);
  return s && !s.done && s.version === packInfo(id)?.version ? s.bytes : 0;
}
export async function removePack(id: string) {
  await del("packs", id);
  await delParts("packParts", id);
  await native?.removePack(id);
}

class Sink {
  private buf = new Uint8Array(PART);
  private n = 0;
  constructor(private s: Stored, private onBytes: (n: number) => void) {}
  get bytes() { return this.s.bytes + this.n; }
  async push(b: Uint8Array) {
    for (let i = 0; i < b.length;) {
      const k = Math.min(PART - this.n, b.length - i);
      this.buf.set(b.subarray(i, i + k), this.n);
      this.n += k;
      i += k;
      if (this.n === PART) await this.flush();
    }
    this.onBytes(this.bytes);
  }
  async flush() {
    if (!this.n) return;
    await put("packParts", new Blob([this.buf.slice(0, this.n)]), [this.s.id, this.s.count]);
    this.s.bytes += this.n;
    this.s.count++;
    this.n = 0;
    await put("packs", this.s);
  }
}

async function finish(p: PackInfo, s: Stored) {
  const blob = new Blob(await parts<Blob>("packParts", p.id));
  const hash = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  if ([...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("") !== p.sha256) {
    await removePack(p.id);
    throw new Error("damaged");
  }
  if (native) { // the native engine keeps its own copy
    await native.addPack(p.id, blob);
    await delParts("packParts", p.id);
    await del("packs", p.id);
  } else await put("packs", { ...s, done: true });
}

/** Download, continuing where the last try stopped. */
export async function download(id: string, onBytes: (n: number) => void, signal?: AbortSignal) {
  const p = packInfo(id)!;
  let s = await get<Stored>("packs", id);
  if (!s || s.version !== p.version || s.done) {
    await removePack(id);
    s = { id, version: p.version, bytes: 0, count: 0, done: false };
  }
  if (s.bytes < p.bytes) {
    const host = native ? await native.packHost() : import.meta.env.BASE_URL;
    if (!host) throw new Error("network");
    const r = await fetch(host + p.file, { signal, headers: s.bytes ? { Range: `bytes=${s.bytes}-` } : {} });
    if (!r.ok || !r.body) throw new Error("network");
    if (s.bytes && r.status !== 206) { // this server cannot continue: start over
      await delParts("packParts", id);
      s = { ...s, bytes: 0, count: 0 };
    }
    const sink = new Sink(s, onBytes), reader = r.body.getReader();
    try {
      for (let c; !(c = await reader.read()).done;) await sink.push(c.value);
    } finally {
      await sink.flush();
    }
    if (s.bytes < p.bytes) throw new Error("network");
  }
  await finish(p, s);
}

/** Install from a .dmt file someone shared: no internet at all. */
export async function installFile(f: Blob, onBytes: (n: number) => void): Promise<string> {
  const p = CATALOG.find((c) => c.bytes === f.size);
  if (!p) throw new Error("unknown pack");
  await removePack(p.id);
  const s: Stored = { id: p.id, version: p.version, bytes: 0, count: 0, done: false }, sink = new Sink(s, onBytes);
  for (let at = 0; at < f.size; at += PART) await sink.push(new Uint8Array(await f.slice(at, at + PART).arrayBuffer()));
  await sink.flush();
  await finish(p, s);
  return p.id;
}

/** The pack as a file to pass on. */
export async function packFile(id: string): Promise<File | null> {
  const p = packInfo(id)!, b = await parts<Blob>("packParts", id);
  return b.length ? new File(b, `dimts-${p.id}-${p.version}.dmt`, { type: "application/octet-stream" }) : null;
}

/** For the engine: one part in memory at a time. */
export async function packStream(id: string): Promise<ReadableStream<Uint8Array>> {
  const s = await get<Stored>("packs", id);
  if (!s?.done) throw new Error("This language is not on the device yet");
  let n = 0;
  return new ReadableStream({
    async pull(c) {
      if (n >= s.count) { c.close(); return; }
      const b = await part<Blob>("packParts", id, n++);
      if (!b) c.error(new Error("The language pack is incomplete"));
      else c.enqueue(new Uint8Array(await b.arrayBuffer()));
    },
  });
}
