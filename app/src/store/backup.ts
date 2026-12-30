import { all, part, put, type Entry, type Form, type Item } from "./db";

/** Everything in one file: "DIMTSB1\n", the length of the list, the list (JSON), then the sound one after another. */
const MAGIC = "DIMTSB1\n";
interface List { made: number; words: string; fixes?: [string, string][]; items: Item[]; forms: Form[]; entries: Entry[]; audio: { id: string; sizes: number[] }[] }

export async function backup(words: string, sound: boolean, fixes: [string, string][] = []): Promise<File> {
  const items = await all<Item>("items"), audio: List["audio"] = [], data: Blob[] = [];
  if (sound) for (const i of items) {
    const sizes: number[] = [];
    for (let n = 0, b; (b = await part<Uint8Array>("audio", i.id, n)); n++) { sizes.push(b.length); data.push(new Blob([b as BlobPart])); }
    if (sizes.length) audio.push({ id: i.id, sizes });
  }
  const list: List = { made: Date.now(), words, fixes, items, forms: await all("forms"), entries: await all("entries"), audio };
  const json = new TextEncoder().encode(JSON.stringify(list)), len = new DataView(new ArrayBuffer(4));
  len.setUint32(0, json.length, true);
  return new File([MAGIC, len.buffer, json, ...data], `dimts-${new Date().toLocaleDateString("sv")}.dimts`, { type: "application/octet-stream" });
}

/** Puts back what the file has. What is on the device stays, except where the file holds the same thing. */
export async function restore(f: Blob): Promise<{ items: number; forms: number; words: string; fixes?: [string, string][] }> {
  const start = MAGIC.length + 4;
  if ((await f.slice(0, MAGIC.length).text()) !== MAGIC) throw new Error("backup");
  const n = new DataView(await f.slice(MAGIC.length, start).arrayBuffer()).getUint32(0, true);
  let l: List;
  try { l = JSON.parse(await f.slice(start, start + n).text()); } catch { throw new Error("damaged"); }
  let at = start + n;
  if (at + l.audio.reduce((s, a) => s + a.sizes.reduce((x, y) => x + y, 0), 0) > f.size) throw new Error("damaged");
  const kept = new Set((await all<Item>("items")).filter((i) => i.dur).map((i) => i.id));
  for (const a of l.audio) for (const [k, size] of a.sizes.entries()) {
    await put("audio", new Uint8Array(await f.slice(at, at + size).arrayBuffer()), [a.id, k]);
    at += size;
  }
  const has = new Set(l.audio.map((a) => a.id));
  // without its sound (a small backup, on a new phone) a recording is a text
  for (const i of l.items) await put("items", has.has(i.id) || kept.has(i.id) ? i : { ...i, dur: 0, done: true });
  for (const x of l.forms) await put("forms", x);
  for (const x of l.entries) await put("entries", x);
  return { items: l.items.length, forms: l.forms.length, words: l.words, fixes: l.fixes };
}
