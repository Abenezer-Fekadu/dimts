import { common, keySentences, tokens } from "./amharic";
import { core } from "./note";

/** A sentence with its most telling word left out. */
export interface Card { s: string; from: number; to: number; /** Which sentence of the text. */ k: number }
/** Words that carry a sentence but say nothing by themselves. */
const EMPTY = new Set("about above after again against also although always among another because been before being below between both could does doing down during each either every from further have having here into itself just least less many might more most much must near never often only other ought over rather same should since some such than that their them then there these they this those though through under until upon very were what when where whether which while whose will with within without would your".split(" "));
/** Questions from a lecture: its key sentences, each with a gap. Nothing is made up, so nothing can be wrong that was not said. */
export function cards(sentences: string[], max = 20): Card[] {
  const count = new Map<string, number>(), stem = (w: string) => (tokens(w)[0] ?? "").slice(0, 5);
  for (const s of sentences) for (const w of new Set(s.split(/\s+/).map(stem))) count.set(w, (count.get(w) ?? 0) + 1);
  return keySentences(sentences, max, 2).flatMap((k): Card[] => {
    const s = sentences[k];
    let best = 0, card: Card | null = null;
    for (const m of s.matchAll(/\S+/g)) {
      const w = core(m[0]);
      if ([...w].length < 3 && !/\d/.test(w) || common(w) || EMPTY.has(w.toLowerCase())) continue;
      // long and rare words, numbers, and rather not the very first
      const score = Math.min(8, [...w].length) + (/\d/.test(w) ? 6 : 0) - 1.5 * Math.log(count.get(stem(w)) ?? 1) - (m.index ? 0 : 2);
      if (score > best) { best = score; const from = m.index! + m[0].indexOf(w); card = { s, k, from, to: from + w.length }; }
    }
    return card ? [card] : [];
  });
}

/** How well a card is known, and when it comes again: the better known, the later. */
export interface Known { box: number; due: number }
const DAYS = [0, 1, 3, 7, 16, 35];
export const graded = (old: Known | undefined, knew: boolean, now = Date.now()): Known => { const box = knew ? Math.min(DAYS.length - 1, (old?.box ?? 0) + 1) : 0; return { box, due: now + DAYS[box] * 864e5 - (box ? 6 * 36e5 : 0) }; };

/** Only the marked moments of a recording, each with a little before and after. */
export function pieces(marks: number[], dur: number, before = 8, after = 22): [number, number][] {
  const out: [number, number][] = [];
  for (const m of [...marks].sort((a, b) => a - b)) {
    const a = Math.max(0, m - before), z = Math.min(dur, m + after), last = out[out.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], z); else out.push([a, z]);
  }
  return out;
}
