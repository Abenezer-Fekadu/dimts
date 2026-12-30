/// <reference lib="webworker" />
/** Listens to voices on its own thread. The model comes with the app (voices.wasm), so nothing has to be downloaded. */
import file from "./voices.wasm?url";
import { LONG, RATE } from "./group";

type Exports = { memory: WebAssembly.Memory; voices_room(n: number): number; voices_embed(p: number, n: number, out: number): number };
const MOST = Math.ceil((LONG + 0.1) * RATE);
let x: Exports, room = 0, out = 0;
const ready = (async () => {
  const r = await fetch(file);
  if (!r.ok) throw new Error("Could not load the voice model");
  x = (await WebAssembly.instantiate(await r.arrayBuffer(), {})).instance.exports as unknown as Exports;
  room = x.voices_room(MOST);
  out = x.voices_room(96);
})();
onmessage = async ({ data }: MessageEvent<{ id: number; pcm: Float32Array }>) => {
  try {
    await ready;
    const pcm = data.pcm.subarray(0, MOST);
    new Float32Array(x.memory.buffer, room, pcm.length).set(pcm);
    const ok = x.voices_embed(room, pcm.length, out);
    postMessage({ id: data.id, e: ok ? new Float32Array(x.memory.buffer, out, 96).slice() : null });
  } catch (e) { postMessage({ id: data.id, error: String((e as Error)?.message || e) }); }
};
