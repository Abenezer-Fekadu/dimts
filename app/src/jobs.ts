import { transcribe } from "./engine/engine";
import type { Word } from "./engine/types";
import { decode, Encoder, toFloat } from "./audio/adpcm";
import { openSound } from "./audio/file";
import { delParts, get, part, put, uid, type Item } from "./store/db";
import { explain } from "./i18n";
import { learned, recognize, set, state, toast } from "./state";
import { segments } from "./text/words";

const stopped = new Set<string>();
export const cancelJob = (id: string) => { stopped.add(id); };
const progress = (id: string, sec: number, dur: number, song?: boolean) => set({ jobs: { ...state.jobs, [id]: { sec, dur, song } } });
function over(id: string) {
  const { [id]: _, ...jobs } = state.jobs;
  stopped.delete(id);
  set({ jobs, library: state.library + 1 });
}
let line: Promise<unknown> = Promise.resolve();
/** Recordings are written out one after the other. */
const inLine = (f: () => Promise<void>) => (line = line.then(f, f));

/** Sound saved as it comes, about 8 s at a time. */
export class AudioStore {
  private enc = new Encoder();
  private hold: Uint8Array[] = [];
  private size = 0;
  private n = 0;
  constructor(private id: string) {}
  async push(x: Float32Array) { await this.add(this.enc.push(x)); }
  private async add(b: Uint8Array, force = false) {
    if (b.length) { this.hold.push(b); this.size += b.length; }
    if (!this.size || (this.size < 65536 && !force)) return;
    const all = new Uint8Array(this.size);
    this.hold.reduce((at, p) => (all.set(p, at), at + p.length), 0);
    this.hold = [];
    this.size = 0;
    await put("audio", all, [this.id, this.n++]);
  }
  finish() { return this.add(this.enc.finish(), true); }
}
async function* stored(id: string) {
  for (let n = 0; ; n++) {
    const b = await part<Uint8Array>("audio", id, n);
    if (!b) return;
    yield toFloat(decode(b));
  }
}

const count = (w: Word[]) => w.filter((x) => x.text.trim()).length;
/** People talking say some 100 words a minute. Far fewer means that most of it was taken for noise: often music. */
export const sparse = (w: Word[], dur: number) => dur > 15 && dur < 900 && count(w) < (dur / 60) * 45;

async function write(item: Item, sound: AsyncIterable<Float32Array>) {
  let saved = 0, before: Word[] = [];
  const hear = (from: AsyncIterable<Float32Array>, song: boolean) => transcribe({ ...recognize([], item.lang), song }, from, (w: Word[], sec) => {
    progress(item.id, sec, item.dur, song);
    if (sec - saved > 60 && !before.length) { saved = sec; put("items", { ...item, words: w }); }
  }, () => stopped.has(item.id));
  let song = !!item.song, words = await hear(sound, song);
  if (!words) return;
  if (item.kind === "import" && item.song === undefined && sparse(words, item.dur)) {
    before = words;
    const sung = await hear(stored(item.id), true).catch(() => words); // the first text is still good
    if (!sung) return;
    // a quiet talk gives the same words both times: then it stays a talk
    if (count(sung) > count(words) * 1.25 + 3) { words = sung; song = true; }
  }
  words = learned(words);
  // the title or a correction may have changed meanwhile
  const now = (await get<Item>("items", item.id)) ?? item;
  await put("items", { ...now, dur: item.dur, lang: item.lang, words, done: true, song: song || item.song, title: now.title || titleOf(words) });
}
export function titleOf(words: Word[]): string {
  const s = segments(words)[0]?.text ?? "";
  return s.length > 48 ? s.slice(0, 48).replace(/\s\S*$/, "") + "…" : s;
}

/** Typed or edited text as words, in place of heard ones: their "times" are only their order. */
export const wordsOf = (text: string): Word[] => { let n = 0; return text.trim().split(/(\n+)|[^\S\n]+/).filter(Boolean).map((w) => ({ text: w, start: n, end: n++ })); };

/** A voice note, video or lecture file: kept (small) and written out. Returns its id at once. */
export async function importFile(file: File): Promise<string> {
  const id = uid();
  const { dur, sound } = await openSound(file);
  const item: Item = { id, kind: "import", title: file.name.replace(/\.\w{2,5}$/, ""), created: Date.now(), dur, lang: state.prefs.lang, words: [], done: false };
  await put("items", item);
  progress(id, 0, dur);
  inLine(async () => {
    try {
      const store = new AudioStore(id);
      let n = 0;
      await write(item, (async function* () {
        for await (const x of sound) { n += x.length; await store.push(x); yield x; }
        await store.finish();
        item.dur = n / 16000;
      })());
    } catch (e) { toast(explain(e)); }
    over(id);
  });
  return id;
}

/** Write out a kept recording (again), perhaps in another language. */
export function rewrite(item: Item) {
  progress(item.id, 0, item.dur);
  inLine(async () => {
    try { await write(item, stored(item.id)); } catch (e) { toast(explain(e)); }
    over(item.id);
  });
}
export const dropAudio = (id: string) => delParts("audio", id);

/** Files shared to the app from Telegram, WhatsApp...: kept by the service worker, or handed over by the Android app. */
export async function takeShared(): Promise<File[]> {
  const base = import.meta.env.BASE_URL, list = await fetch(base + "shared/list").then((r) => r.json(), () => []);
  const files: File[] = [];
  for (const { url, name, type } of list as { url: string; name: string; type: string }[]) {
    const r = await fetch(url);
    if (r.ok) files.push(new File([await r.blob()], name, { type }));
  }
  await fetch(base + "shared/clear").catch(() => {});
  return files;
}
