/**
 * Who speaks when: every stretch of speech is a list of 96 numbers (engine/voices), close together for the same person.
 * Those that are alike are put together until only different voices are left.
 */
import type { Word } from "../engine/types";
import { ENDS, isBreak } from "../text/words";

export const RATE = 16000, LONG = 1.6, STEP = 0.8;
/** Below this likeness two groups are two people. Measured on talks the model has never heard: engine/voices/README.md. */
export const ALIKE = 0.3;

/** Where speech is, from the times of the words, cut into looks of 1.6 seconds that overlap by half. */
export function looks(words: Word[], dur: number): [number, number][] {
  const out: [number, number][] = [], runs: [number, number][] = [];
  for (const w of words) {
    if (isBreak(w) || w.end <= w.start) continue;
    const r = runs[runs.length - 1];
    if (r && w.start - r[1] < 0.25) r[1] = Math.max(r[1], w.end); else runs.push([w.start, w.end]);
  }
  for (const [a, b] of runs) {
    // a short "yes" is looked at together with a little of what is around it
    if (b - a <= LONG) { const m = (a + b) / 2, half = Math.max(0.4, (b - a) / 2); out.push([Math.max(0, m - half), Math.min(dur, m + half)]); continue; }
    for (let t = a; ; t += STEP) { if (t + LONG >= b) { out.push([b - LONG, b]); break; } out.push([t, t + LONG]); }
  }
  return out;
}

const dot = (a: Float32Array, b: Float32Array) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
function middle(list: Float32Array[]): Float32Array {
  const m = new Float32Array(list[0].length);
  for (const v of list) for (let i = 0; i < m.length; i++) m[i] += v[i];
  const n = Math.sqrt(dot(m, m)) || 1;
  return m.map((x) => x / n);
}

/** Joins the two most alike again and again: until `people` are left, or none are alike enough. The likeness of two groups is the average of all their pairs. */
export function cluster(e: Float32Array[], people = 0, alike = ALIKE): number[] {
  const n = e.length;
  if (!n) return [];
  const s = e.map((a) => Float32Array.from(e, (b) => dot(a, b))), size = Array<number>(n).fill(1), own = e.map((_, i) => i), on = new Set(own);
  // the best partner of each, kept up to date, so that an hour of talk is no trouble
  const best = new Int32Array(n), look = (i: number) => { let b = -1; for (const j of on) if (j !== i && (b < 0 || s[i][j] > s[i][b])) b = j; best[i] = b; };
  for (const i of on) look(i);
  while (on.size > Math.max(1, people)) {
    let a = -1;
    for (const i of on) if (a < 0 || s[i][best[i]] > s[a][best[a]]) a = i;
    const b = best[a];
    if (!people && s[a][b] < alike) break;
    for (const j of on) if (j !== a && j !== b) s[a][j] = s[j][a] = (s[a][j] * size[a] + s[b][j] * size[b]) / (size[a] + size[b]);
    size[a] += size[b];
    on.delete(b);
    own.forEach((o, k) => { if (o === b) own[k] = a; });
    if (on.size > 1) for (const j of on) if (j === a || best[j] === a || best[j] === b) look(j);
  }
  return own;
}

/** Looks that overlap are mostly the same breath: each leans a little on its neighbours. */
export function steady(at: [number, number][], e: Float32Array[]): Float32Array[] {
  return e.map((v, i) => {
    const m = Float32Array.from(v);
    for (const k of [i - 1, i + 1]) if (e[k] && Math.abs(at[k][0] - at[i][0]) < STEP + 0.1) for (let q = 0; q < m.length; q++) m[q] += e[k][q] / 2;
    return middle([m]);
  });
}

/** Divides them among a given number of people: from many beginnings, the division whose groups hold together best. Always the same answer for the same recording. */
export function divide(e: Float32Array[], people: number, tries = 20): number[] {
  const k = Math.min(people, e.length);
  let seed = 3, best: number[] = [], most = -Infinity;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const near = (v: Float32Array, c: Float32Array[]) => { let b = 0, s = -2; c.forEach((m, q) => { const d = dot(v, m); if (d > s) { s = d; b = q; } }); return [b, s]; };
  for (let t = 0; t < tries; t++) {
    let c = [e[Math.floor(chance() * e.length)]], who: number[] = [];
    while (c.length < k) { const far = e.map((v) => Math.max(0, 1 - near(v, c)[1])); let r = chance() * far.reduce((x, y) => x + y, 0), i = 0; while (i < e.length - 1 && (r -= far[i]) > 0) i++; c.push(e[i]); }
    for (let round = 0; round < 15; round++) {
      const now = e.map((v) => near(v, c)[0]), same = now.every((w, i) => w === who[i]);
      who = now;
      if (same) break;
      c = c.map((m, q) => { const l = e.filter((_, i) => who[i] === q); return l.length ? middle(l) : m; });
    }
    const sum = e.reduce((x, v, i) => x + dot(v, c[who[i]]), 0);
    if (sum > most) { most = sum; best = who; }
  }
  return best;
}

export interface Voice { from: number; to: number; who: number }
/** The person of each look, numbered in the order they first speak. Without a number of people it is found first. */
export function people(at: [number, number][], raw: Float32Array[], count = 0, alike = ALIKE): Voice[] {
  if (!raw.length) return [];
  // long recordings: group some of it, spread over the whole, then give the rest to who is nearest
  const e = steady(at, raw), MOST = 1200, some = e.length <= MOST ? e : Array.from({ length: MOST }, (_, k) => e[Math.floor((k * e.length) / MOST)]);
  if (!count) {
    const size = new Map<number, number>();
    for (const g of cluster(some, 0, alike)) size.set(g, (size.get(g) ?? 0) + 1);
    // a single odd look is no person
    count = Math.max(1, [...size.values()].filter((n) => n > Math.max(1, some.length * 0.02)).length);
  }
  const who = divide(some, count), mid = [...new Set(who)].map((q) => middle(some.filter((_, i) => who[i] === q)));
  const order = new Map<number, number>();
  return at.map(([from, to], i) => { let b = 0; mid.forEach((m, k) => { if (dot(e[i], m) > dot(e[i], mid[b])) b = k; }); if (!order.has(b)) order.set(b, order.size); return { from, to, who: order.get(b)! }; });
}

/** Gives every word its person: the look whose middle is nearest. One or two words alone in the middle of someone else's sentence stay with them. */
export function label(words: Word[], v: Voice[]): Word[] {
  if (!v.length) return words.map(({ who: _, ...w }) => w);
  let k = 0;
  const mid = v.map((x) => (x.from + x.to) / 2), who = words.map((w) => { const m = (w.start + w.end) / 2; while (k + 1 < v.length && Math.abs(mid[k + 1] - m) <= Math.abs(mid[k] - m)) k++; return v[k].who; });
  // looks are longer than words, so a change is found a little early or late: it belongs at the end of a sentence or in a pause
  const real = words.flatMap((w, i) => (isBreak(w) ? [] : [i]));
  const rest = (i: number) => (i <= 0 || i >= real.length ? -1 : (ENDS.test(words[real[i - 1]].text) ? 0.5 : 0) + Math.min(1, words[real[i]].start - words[real[i - 1]].end));
  for (let i = 1; i < real.length; i++) {
    if (who[real[i]] === who[real[i - 1]]) continue;
    let to = i;
    for (let j = Math.max(1, i - 3); j <= Math.min(real.length - 1, i + 3); j++) if (Math.abs(words[real[j]].start - words[real[i]].start) < 1 && rest(j) > rest(to) + 0.1) to = j;
    const [x, y] = [who[real[i - 1]], who[real[i]]];
    for (let j = to; j < i; j++) who[real[j]] = y;
    for (let j = i; j < to; j++) who[real[j]] = x;
    i = Math.max(i, to);
  }
  for (let a = 0; a < real.length;) {
    let b = a;
    while (b < real.length && who[real[b]] === who[real[a]]) b++;
    const prev = a ? who[real[a - 1]] : -1, next = b < real.length ? who[real[b]] : -2, first = words[real[a]], last = words[real[b - 1]];
    const alone = (a === 0 || first.start - words[real[a - 1]].end > 0.35) && (b >= real.length || words[real[b]].start - last.end > 0.35);
    if (prev === next && !alone && last.end - first.start < 0.8) for (let i = a; i < b; i++) who[real[i]] = prev;
    a = b;
  }
  return words.map(({ who: _, ...w }, i) => (isBreak(w) ? w : { ...w, who: who[i] }));
}
