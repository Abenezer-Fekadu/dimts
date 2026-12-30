import { BLOCK, BLOCK_BYTES, decode } from "../audio/adpcm";
import { parts, type Item } from "../store/db";
import { looks, people, RATE, type Voice } from "./group";
import VoiceWorker from "./worker?worker";

/** Any stretch of a recording, without unpacking all of it. */
function sound(p: Uint8Array[]) {
  const starts: number[] = []; let n = 0;
  for (const x of p) { starts.push(n); n += Math.floor(x.length / BLOCK_BYTES); }
  let kept = -1, pcm = new Int16Array(0);
  const block = (k: number) => {
    if (k === kept) return pcm;
    let i = starts.length - 1;
    while (i > 0 && starts[i] > k) i--;
    const o = (k - starts[i]) * BLOCK_BYTES;
    kept = k;
    return (pcm = decode(p[i].subarray(o, o + BLOCK_BYTES)));
  };
  return (from: number, to: number) => {
    const a = Math.max(0, Math.floor(from * RATE)), b = Math.min(n * BLOCK, Math.floor(to * RATE)), out = new Float32Array(Math.max(0, b - a));
    for (let i = a; i < b;) { const k = Math.floor(i / BLOCK), s = block(k), end = Math.min(b, (k + 1) * BLOCK); for (; i < end; i++) out[i - a] = s[i - k * BLOCK] / 32768; }
    return out;
  };
}

/** What was heard, kept while the page is open: another number of people needs no second listening. */
const heard = new Map<string, { at: [number, number][]; e: Float32Array[] }>();
export async function listen(item: Item, step: (part: number) => void, stop: AbortSignal): Promise<void> {
  if (heard.has(item.id)) return;
  const all = looks(item.words, item.dur), cut = sound(await parts<Uint8Array>("audio", item.id)), at: [number, number][] = [], e: Float32Array[] = [];
  const w = new VoiceWorker();
  try {
    for (let i = 0; i < all.length; i++) {
      const pcm = cut(...all[i]), got = await new Promise<Float32Array | null>((ok, no) => {
        stop.onabort = () => no(new DOMException("stopped", "AbortError"));
        if (stop.aborted) stop.onabort(new Event("abort"));
        w.onmessage = ({ data }) => (data.error ? no(new Error(data.error)) : ok(data.e));
        w.onerror = (x) => { x.preventDefault(); no(new Error(x.message || "The voice model stopped")); };
        w.postMessage({ id: i, pcm }, [pcm.buffer]);
      });
      if (got) { at.push(all[i]); e.push(got); }
      if (i % 4 === 0) step(i / all.length);
    }
  } finally { w.terminate(); }
  heard.clear();
  heard.set(item.id, { at, e });
}
export function tell(id: string, count: number): Voice[] { const h = heard.get(id); return h ? people(h.at, h.e, count) : []; }
export const forget = (id: string) => heard.delete(id);
