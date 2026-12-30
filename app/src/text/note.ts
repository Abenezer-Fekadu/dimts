import { matches, tokens } from "./amharic";
import { short } from "./subtitles";
import type { Segment } from "./words";

/** A page made from a recording: title, marked moments, key sentences and the text in paragraphs. Nothing is made up. */
export function makeNote(o: { title: string; when: string; segs: Segment[]; keys: number[]; marks?: number[]; words: { marks: string; keys: string; text: string } }): string {
  const { segs } = o, line = (s: string) => s.replace(/\s+/g, " ").trim(), out = [`# ${line(o.title)}`, `*${o.when}*`];
  const moment = (m: number) => segs.reduce((best, s, k) => (s.start <= m + 0.5 ? k : best), 0);
  if (o.marks?.length && segs.length) out.push(`## ${o.words.marks}`, [...new Set(o.marks.map(moment))].map((k) => `- **${short(segs[k].start)}** ${line(segs[k].text)}`).join("\n"));
  if (o.keys.length) out.push(`## ${o.words.keys}`, o.keys.map((k) => `- ${line(segs[k].text)}`).join("\n"));
  if (segs.length) out.push(`## ${o.words.text}`);
  let para: string[] = [];
  const flush = () => { if (para.length) out.push(para.join(" ")); para = []; };
  for (const s of segs) {
    // a new paragraph where the speaker made one, or after a good handful of sentences
    if (s.para || para.length >= 6) flush();
    para.push(line(s.text));
  }
  flush();
  return out.join("\n\n");
}

export const core = (w: string) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
/** The one word that a correction changed, if it was just one: it may be wrong elsewhere too. */
export function oneFix(before: string, after: string): [string, string] | null {
  const a = before.split(/\s+/), b = after.trim().split(/\s+/);
  if (a.length !== b.length) return null;
  const k = a.findIndex((w, i) => core(w) !== core(b[i]));
  if (k < 0 || a.some((w, i) => i !== k && core(w) !== core(b[i]))) return null;
  return core(a[k]) && core(b[k]) ? [core(a[k]), core(b[k])] : null;
}
export const swap = (w: string, [from, to]: [string, string]) => (core(w) === from ? w.replace(from, () => to) : w);

/** The part of a text around what was searched for. */
export function around(text: string, q: string, size = 110): string {
  const words = text.split(/\s+/), first = tokens(q)[0], k = Math.max(0, words.findIndex((w) => matches(w, first ?? "")));
  let from = k, to = k, n = 0;
  while (n < size && (from > 0 || to < words.length)) { if (to < words.length) n += words[to++].length + 1; if (from > 0 && k - from < 4) n += words[--from].length + 1; else if (to >= words.length) break; }
  return (from ? "… " : "") + words.slice(from, to).join(" ") + (to < words.length ? " …" : "");
}
