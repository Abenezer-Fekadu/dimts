/// <reference lib="webworker" />
/**
 * The recognizer in the browser: tinyasr's WebAssembly build, on its own thread so the page stays responsive.
 * With cross-origin isolation (see public/sw.js) it also splits its work over helper threads (helper.ts), which is
 * what makes live recognition possible on slower phones.
 */
import { readPack } from "./pack";
import { packStream } from "../store/packs";
import type { LiveEvent, RecognizeOptions, Word } from "./types";
import { SIMD } from "./files";
import HelperWorker from "./helper?worker&inline";

type Exports = Record<string, (...a: number[]) => number> & { memory?: WebAssembly.Memory; __tls_size: { value: number } };

const SPIN = 2000;
let x: Exports, memory: WebAssembly.Memory;
let helpers: Worker[] = [], ctl: Int32Array;
let models = 0, live = 0, file = 0, loaded = "";

const mem = () => new Uint8Array(memory.buffer);
const now = () => performance.now() / 1000;

/** tinyasr's parallel-for: every helper reports once per step, so ctx is never used after this returns. */
function parallelFor(n: number, task: number, ctx: number) {
  const H = helpers.length;
  ctl[1] = n; ctl[4] = task; ctl[5] = ctx;
  Atomics.store(ctl, 2, 0); Atomics.store(ctl, 3, 0);
  Atomics.add(ctl, 0, 1); Atomics.notify(ctl, 0);
  for (let i; (i = Atomics.add(ctl, 2, 1)) < n;) x.tinyasr_web_task(task, ctx, i);
  for (let k = 0, done; (done = Atomics.load(ctl, 3)) < H; k++) if (k > SPIN) Atomics.wait(ctl, 3, done, 1);
}

async function compile(name: string, base: string) {
  const r = await fetch(base + "engine/" + name);
  if (!r.ok) throw new Error("Could not load the speech engine");
  return WebAssembly.compile(await r.arrayBuffer());
}

async function init(base: string) {
  const cores = navigator.hardwareConcurrency || 1;
  // big.LITTLE phones: a step is as slow as its slowest thread, so don't use the last (small) cores
  const threads = Math.min(4, cores >= 8 ? 4 : Math.max(1, cores - 1));
  if (self.crossOriginIsolated && threads > 1) {
    try {
      const mod = await compile(`tinyasr-mt${SIMD}.wasm`, base);
      memory = new WebAssembly.Memory({ initial: 1024, maximum: 16384, shared: true });
      ctl = new Int32Array(new SharedArrayBuffer(64));
      const ex = (await WebAssembly.instantiate(mod, { env: { memory, now, parallel_for: parallelFor } })).exports as unknown as Exports;
      const STACK = 1 << 20;
      await new Promise<void>((resolve, reject) => {
        let up = 0;
        const timer = setTimeout(() => reject(new Error("helper threads did not start")), 10000);
        for (let k = 1; k < threads; k++) {
          const w = new HelperWorker();
          helpers.push(w);
          w.onerror = (e) => { e.preventDefault(); clearTimeout(timer); reject(e); };
          w.onmessage = () => { if (++up === threads - 1) { clearTimeout(timer); resolve(); } };
          w.postMessage({ mod, memory, ctl, top: ex.tinyasr_alloc(STACK) + STACK, tls: ex.tinyasr_alloc(ex.__tls_size.value), spin: SPIN });
        }
      });
      x = ex;
      return;
    } catch (e) {
      console.warn("Speech engine: using one thread", e);
      helpers.forEach((w) => w.terminate());
      helpers = [];
    }
  }
  const mod = await compile(`tinyasr${SIMD}.wasm`, base);
  x = (await WebAssembly.instantiate(mod, { env: { now } })).exports as unknown as Exports;
  memory = x.memory!;
}

function str(p: number): string {
  if (!p) return "";
  const m = mem();
  let e = p;
  while (m[e]) e++;
  return new TextDecoder().decode(m.slice(p, e));
}
/** Runs f with NUL-terminated strings and an error buffer in the engine's memory. */
function call(strings: string[], f: (p: number[], err: number, errLen: number) => number): number {
  const bufs = strings.map((s) => {
    const b = new TextEncoder().encode(s + "\0"), p = x.tinyasr_alloc(b.length);
    mem().set(b, p);
    return [p, b.length] as const;
  });
  const err = x.tinyasr_alloc(512);
  mem()[err] = 0;
  const r = f(bufs.map((b) => b[0]), err, 512), why = str(err);
  bufs.forEach(([p, n]) => x.tinyasr_dealloc(p, n));
  x.tinyasr_dealloc(err, 512);
  if (!r) throw new Error(why || "The speech engine could not start");
  return r;
}
function withPcm(a: Float32Array, f: (p: number, n: number) => number): number {
  const p = x.tinyasr_alloc(a.length * 4);
  new Float32Array(memory.buffer, p, a.length).set(a);
  try { return f(p, a.length); } finally { x.tinyasr_dealloc(p, a.length * 4); }
}

async function load(id: string) {
  if (loaded === id) return;
  freeAll();
  const files: Record<string, [number, number]> = {};
  try {
    await readPack(await packStream(id), (name, size) => {
      const p = x.tinyasr_alloc(size);
      if (!p) throw new Error("Not enough memory on this device");
      files[name] = [p, size];
      return () => mem().subarray(p, p + size);
    });
    const [a, v, t] = [files["asr.tzf"], files["vad.onnx"], files["para.tpar"]];
    models = call([], (_, e, n) => x.tinyasr_load(a[0], a[1], v[0], v[1], e, n));
    if (t) call([], (_, e, n) => x.tinyasr_set_para(models, t[0], t[1], e, n));
  } finally {
    Object.values(files).forEach(([p, n]) => x.tinyasr_dealloc(p, n));
  }
  if (helpers.length) x.tinyasr_set_parallel_for(models, x.tinyasr_web_parallel_for(), 0, helpers.length + 1);
  loaded = id;
}
function freeAll() {
  if (live) x.tinyasr_session_free(live);
  if (file) x.tinyasr_file_free(file);
  if (models) x.tinyasr_free(models);
  live = file = models = 0;
  loaded = "";
}

/** A wider beam (4) makes 7-8% fewer word mistakes and is what word biasing needs, for ~20% more time: an older phone goes without while live. */
const beam = (o: RecognizeOptions) => (o.words?.length || !o.lowPower ? 4 : 1);
function bias(o: RecognizeOptions, set: (title: number) => number) {
  if (o.words?.length) call([o.words.join(" ")], ([p]) => (set(p), 1));
}
function drain(): Word[] {
  const out: Word[] = [];
  for (let r; (r = x.tinyasr_file_next(file));) out.push(...JSON.parse(str(r)));
  return out;
}

const methods: Record<string, (a: any) => unknown> = {
  async load({ id }) { await load(id); return { threads: helpers.length + 1 }; },
  liveStart(o: RecognizeOptions) {
    if (live) x.tinyasr_session_free(live);
    live = 0;
    live = call([o.lang], ([l], e, n) => x.tinyasr_session_new(models, l, x.tinyasr_clock(), beam(o), o.lowPower ? 1 : 0, e, n));
    bias(o, (t) => x.tinyasr_session_set_context(live, t, 0, 0, 0));
  },
  livePush(a: Float32Array): LiveEvent[] {
    return live ? JSON.parse(str(withPcm(a, (p, n) => x.tinyasr_session_push(live, p, n))) || "[]") : [];
  },
  liveStop(): LiveEvent[] {
    if (!live) return [];
    const ev = JSON.parse(str(x.tinyasr_session_finish(live)) || "[]");
    x.tinyasr_session_free(live);
    live = 0;
    return ev;
  },
  fileStart(o: RecognizeOptions) {
    methods.fileCancel(0);
    file = call([o.lang], ([l], e, n) => x.tinyasr_file_new(models, l, 4, e, n));
    if (o.song) x.tinyasr_file_set_song(file, 1);
    bias(o, (t) => x.tinyasr_file_set_context(file, t, 0, 0, 0));
  },
  filePush(a: Float32Array): Word[] {
    if (!file) return [];
    withPcm(a, (p, n) => x.tinyasr_file_push(file, p, n));
    return drain();
  },
  fileEnd(): Word[] {
    if (!file) return [];
    x.tinyasr_file_finish(file);
    const w = drain();
    methods.fileCancel(0);
    return w;
  },
  fileCancel() { if (file) x.tinyasr_file_free(file); file = 0; },
};

// one at a time, in order: load() is asynchronous and must finish before what comes after it
let queue: Promise<unknown> = Promise.resolve();
onmessage = (ev: MessageEvent) => {
  const { id, method, arg } = ev.data;
  queue = queue.then(async () => {
    try {
      if (method === "init") { await init(arg); postMessage({ id, result: null }); return; }
      postMessage({ id, result: await methods[method](arg) });
    } catch (e) {
      postMessage({ id, error: String((e as Error)?.message || e) });
    }
  });
};
