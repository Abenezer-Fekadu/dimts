import type { Word } from "../engine/types";
import { common, distance, tokens } from "./amharic";
import { core, swap } from "./note";

export type Fix = [wrong: string, right: string];
/** Words that a person corrected: heard one way, meant another. Not what was rewritten, and nothing a word in common use could be mixed up with. */
export function corrections(before: string, after: string): Fix[] {
  const cut = (s: string) => s.split(/\s+/).map(core).filter(Boolean), a = cut(before), b = cut(after);
  if (a.length > 4000 || b.length > 4000) return [];
  // the words both have, in order
  const n = b.length + 1, len = new Uint16Array((a.length + 1) * n);
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) len[i * n + j] = a[i] === b[j] ? len[(i + 1) * n + j + 1] + 1 : Math.max(len[(i + 1) * n + j], len[i * n + j + 1]);
  const out: Fix[] = [];
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    const from = i, to = j;
    while ((i < a.length || j < b.length) && !(i < a.length && j < b.length && a[i] === b[j])) { if (j >= b.length || (i < a.length && len[(i + 1) * n + j] >= len[i * n + j + 1])) i++; else j++; }
    // one word for one word: anything else was said differently, not heard wrongly
    if (i - from === j - to && i - from <= 2) for (let k = 0; k < i - from; k++) if (alike(a[from + k], b[to + k])) out.push([a[from + k], b[to + k]]);
  }
  return out.filter(([x, y], k) => out.findIndex((o) => o[0] === x && o[1] === y) === k);
}
function alike(a: string, b: string): boolean {
  const x = tokens(a).join(""), y = tokens(b).join("");
  if ([...x].length < 3 || [...y].length < 2 || common(a) || common(b) || /\d/.test(a + b)) return false;
  return distance(x, y) / Math.max(x.length, y.length) <= 0.5;
}
/** What was learned, put to use on newly heard words. */
export function apply(words: Word[], fixes: Fix[]): Word[] {
  if (!fixes.length) return words;
  const map = new Map(fixes);
  return words.map((w) => { const to = map.get(core(w.text)); return to ? { ...w, text: swap(w.text, [core(w.text), to]) } : w; });
}
/** A newer correction of the same word counts; and one that takes an older one back removes it. */
export const learn = (fixes: Fix[], [from, to]: Fix): Fix[] => [[from, to] as Fix, ...fixes.filter(([a, b]) => a !== from && !(a === to && b === from))].slice(0, 200);
