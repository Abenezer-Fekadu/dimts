import type { Backend, RecognizeOptions, Word } from "./types";
import { nativeBackend } from "./native";
import { packOf } from "../store/catalog";
import EngineWorker from "./worker?worker";

function wasmBackend(): Backend {
  const w = new EngineWorker(), waiting = new Map<number, [(v: any) => void, (e: Error) => void]>();
  let next = 1;
  const call = <T>(method: string, arg?: unknown) => new Promise<T>((resolve, reject) => {
    waiting.set(next, [resolve, reject]);
    w.postMessage({ id: next++, method, arg });
  });
  w.onmessage = ({ data }) => {
    const p = waiting.get(data.id);
    waiting.delete(data.id);
    if (data.error !== undefined) p?.[1](new Error(data.error));
    else p?.[0](data.result);
  };
  // the engine itself died (out of memory): fail what waits, and start afresh next time
  w.onerror = (e) => {
    e.preventDefault();
    w.terminate();
    backend = undefined; ready = undefined;
    waiting.forEach(([, reject]) => reject(new Error(e.message || "The speech engine stopped")));
    waiting.clear();
  };
  const started = call("init", new URL(import.meta.env.BASE_URL, location.href).href);
  return {
    kind: "wasm",
    load: async (id) => { await started; return call("load", { id }); },
    liveStart: (o) => call("liveStart", o),
    livePush: (x) => call("livePush", x),
    liveStop: () => call("liveStop"),
    fileStart: (o) => call("fileStart", o),
    filePush: (x) => call("filePush", x),
    fileEnd: () => call("fileEnd"),
    fileCancel: () => call("fileCancel"),
  };
}

let backend: Backend | undefined;
let ready: { pack: string; p: Promise<{ threads: number }> } | undefined;

/** The engine with the language loaded. Loading takes a second or two the first time. */
export async function engine(lang: string): Promise<Backend> {
  const pack = packOf(lang)!.id;
  backend ??= nativeBackend ?? wasmBackend();
  const b = backend;
  if (ready?.pack !== pack) {
    const p = b.load(pack);
    ready = { pack, p };
    p.catch(() => { ready = undefined; });
  }
  await ready!.p;
  return b;
}
export function unload() { ready = undefined; }

/** Only one language is in memory at a time. Who uses it now: */
const using = new Map<string, number>();
const others = (pack: string) => [...using].some(([p, n]) => p !== pack && n > 0);
const use = (pack: string, d: 1 | -1) => using.set(pack, (using.get(pack) ?? 0) + d);

export interface LiveState { words: Word[]; open: Word[]; /** Seconds of sound not heard yet. */ lag: number }

/** Live recognition: feed sound, get text. Falls behind gracefully on a slow phone: nothing is dropped, `lag` grows. */
export class Live {
  private words: Word[] = [];
  private open: Word[] = [];
  private pushed = 0;
  private heard = 0;
  private queue: Float32Array[] = [];
  private pumping: Promise<void> | undefined;
  private started: Promise<Backend>;
  error?: Error;
  private pack: string;
  private held = true;
  constructor(o: RecognizeOptions, private onState: (s: LiveState) => void) {
    this.pack = packOf(o.lang)!.id;
    if (others(this.pack)) throw new Error("busy");
    use(this.pack, 1);
    this.started = engine(o.lang).then(async (b) => { await b.liveStart(o); return b; });
    this.started.catch((e) => { this.error = e; this.release(); });
  }
  private release() { if (this.held) use(this.pack, -1); this.held = false; }
  /** Resolves once the engine is listening. */
  ready() { return this.started.then(() => {}); }
  push(x: Float32Array) {
    this.queue.push(x);
    this.pushed += x.length;
    this.pumping ??= this.pump().catch((e) => { this.error = e; }).finally(() => { this.pumping = undefined; });
  }
  private async pump() {
    const b = await this.started;
    while (this.queue.length) {
      // what waited is sent together (up to 2 s): fewer trips when behind
      const take: Float32Array[] = [];
      let n = 0;
      while (this.queue.length && n < 32000) { const q = this.queue.shift()!; take.push(q); n += q.length; }
      const x = new Float32Array(n);
      take.reduce((at, q) => (x.set(q, at), at + q.length), 0);
      this.apply(await b.livePush(x));
      this.heard += n;
      this.emit();
    }
  }
  private apply(ev: Awaited<ReturnType<Backend["livePush"]>>) {
    for (const e of ev) {
      if (e.type === "commit") this.words.push(...e.words);
      else if (e.type === "replace") this.words = e.words;
      else if (e.type === "partial") this.open = [...e.open, ...e.tail];
    }
  }
  private emit() { this.onState({ words: this.words, open: this.open, lag: (this.pushed - this.heard) / 16000 }); }
  /** Hear what is left, then return the final words. */
  async stop(): Promise<Word[]> {
    try {
      while (this.pumping) await this.pumping;
      if (this.error) throw this.error;
      this.apply(await (await this.started).liveStop());
      this.open = [];
      this.emit();
      return this.words;
    } finally { this.release(); }
  }
}

/** A whole recording, from sound pieces of any length. */
export async function transcribe(
  o: RecognizeOptions, sound: AsyncIterable<Float32Array>, onWords: (words: Word[], sec: number) => void, cancelled: () => boolean,
): Promise<Word[] | null> {
  const pack = packOf(o.lang)!.id;
  while (others(pack)) { // someone is talking in another language: wait for them to finish
    if (cancelled()) return null;
    await new Promise((r) => setTimeout(r, 400));
  }
  use(pack, 1);
  try { return await write(o, sound, onWords, cancelled); } finally { use(pack, -1); }
}
async function write(
  o: RecognizeOptions, sound: AsyncIterable<Float32Array>, onWords: (words: Word[], sec: number) => void, cancelled: () => boolean,
): Promise<Word[] | null> {
  const b = await engine(o.lang), words: Word[] = [];
  await b.fileStart(o);
  let n = 0;
  // Long pieces on purpose: at the end of each, the library drops what it takes for silence, which with small pieces
  // cuts the soft beginning of a sentence (seen with the 20 ms packets of voice notes).
  for await (const piece of batches(sound, 160000)) {
    if (cancelled()) { await b.fileCancel(); return null; }
    words.push(...await b.filePush(piece));
    n += piece.length;
    onWords(words, n / 16000);
  }
  words.push(...await b.fileEnd());
  return words;
}

export async function* batches(sound: AsyncIterable<Float32Array>, size: number): AsyncGenerator<Float32Array> {
  let buf = new Float32Array(size), n = 0;
  for await (const x of sound) {
    for (let i = 0; i < x.length;) {
      const k = Math.min(size - n, x.length - i);
      buf.set(x.subarray(i, i + k), n);
      n += k;
      i += k;
      if (n === size) { yield buf; buf = new Float32Array(size); n = 0; }
    }
  }
  if (n) yield buf.subarray(0, n);
}
