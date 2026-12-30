import type { Word } from "../engine/types";

/** A stretch of speech shown (and edited) as one: a sentence, or what lies between two long pauses. */
export interface Segment { start: number; end: number; from: number; to: number; text: string; para: boolean; who?: number }

export const isBreak = (w: Word) => /^\n+$/.test(w.text);
export const ENDS = /[።፧?!.…]["»”)]*$/;

export function join(words: Word[]): string {
  let s = "";
  for (const w of words) {
    if (isBreak(w)) s = s.trimEnd() + w.text;
    else s += (s && !w.join && !s.endsWith("\n") ? " " : "") + w.text;
  }
  return s;
}

export function segments(words: Word[], maxSec = 20): Segment[] {
  const out: Segment[] = [];
  let from = 0, para = true;
  const close = (to: number) => {
    const ws = words.slice(from, to).filter((w) => !isBreak(w));
    if (ws.length) {
      out.push({ start: ws[0].start, end: ws[ws.length - 1].end, from, to, text: join(ws), para, ...(ws[0].who === undefined ? {} : { who: ws[0].who }) });
      para = false;
    }
    from = to;
  };
  words.forEach((w, i) => {
    if (isBreak(w)) { close(i); from = i + 1; para = true; return; }
    const next = words[i + 1];
    const first = words[from];
    if (ENDS.test(w.text) || (next && !isBreak(next) && next.who !== w.who) || (next && next.start - w.end > 1.5) || (first && w.end - first.start > maxSec)) close(i + 1);
  });
  close(words.length);
  return out;
}

/** The words of an edited segment: same words keep their times, new ones share the time of what they replace. */
export function retime(old: Word[], text: string): Word[] {
  const next = text.trim().split(/\s+/).filter(Boolean);
  if (!next.length || !old.length) return [];
  if (next.length === old.length) return next.map((t, i) => ({ ...old[i], text: t, join: undefined }));
  let a = 0, b = 0;
  while (a < next.length && a < old.length && next[a] === old[a].text) a++;
  while (b < next.length - a && b < old.length - a && next[next.length - 1 - b] === old[old.length - 1 - b].text) b++;
  const mid = next.slice(a, next.length - b), by = old[0].who === undefined ? {} : { who: old[0].who };
  const t0 = a < old.length - b ? old[a].start : a ? old[a - 1].end : old[0].start;
  const t1 = a < old.length - b ? old[old.length - b - 1].end : b ? old[old.length - b].start : t0;
  const chars = mid.reduce((n, w) => n + w.length, 0) || 1;
  let at = 0;
  const timed = mid.map((w) => {
    const start = t0 + ((t1 - t0) * at) / chars;
    at += w.length;
    return { text: w, ...by, start, end: t0 + ((t1 - t0) * at) / chars };
  });
  return [...old.slice(0, a), ...timed, ...old.slice(old.length - b)];
}

/** With several people: their name in front of every turn, each turn a new paragraph. Alone or never told apart: as it was. */
export function dialogue(segs: Segment[], name: (who: number) => string): Segment[] {
  if (new Set(segs.map((s) => s.who)).size < 2) return segs;
  return segs.map((s, k) => (s.who !== undefined && (!k || segs[k - 1].who !== s.who) ? { ...s, para: true, text: name(s.who) + ": " + s.text } : { ...s, para: s.who === undefined && s.para }));
}
