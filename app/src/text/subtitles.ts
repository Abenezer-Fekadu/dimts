import type { Word } from "../engine/types";
import { isBreak, join } from "./words";

export interface Cue { start: number; end: number; text: string }

export interface CueOptions { lineChars: number; lines: number; maxSec: number }
export const DEFAULTS: CueOptions = { lineChars: 32, lines: 2, maxSec: 6 };

function wrap(words: string[], width: number): string[] {
  const lines: string[] = [];
  for (const w of words) {
    const last = lines[lines.length - 1];
    if (last !== undefined && [...last].length + 1 + [...w].length <= width) lines[lines.length - 1] = last + " " + w;
    else lines.push(w);
  }
  return lines;
}

/** Words into readable cues: broken at sentence ends and pauses, short enough to read, never overlapping. */
export function cues(all: Word[], o: CueOptions = DEFAULTS): Cue[] {
  const words = all.filter((w) => !isBreak(w)), out: Cue[] = [];
  let cur: Word[] = [];
  const flush = () => {
    if (!cur.length) return;
    out.push({ start: cur[0].start, end: cur[cur.length - 1].end, text: wrap(join(cur).split(" "), o.lineChars).join("\n") });
    cur = [];
  };
  for (const w of words) {
    if (cur.length) {
      const last = cur[cur.length - 1];
      const lines = wrap(join([...cur, w]).split(" "), o.lineChars).length;
      if (lines > o.lines || w.end - cur[0].start > o.maxSec || w.start - last.end > 0.7 || /[።፧?!.]$/.test(last.text)) flush();
    }
    cur.push(w);
  }
  flush();
  // short cues stay long enough to read, if there is room before the next
  out.forEach((c, i) => {
    const room = i + 1 < out.length ? out[i + 1].start - 0.05 : Infinity;
    c.end = Math.max(c.start + 0.1, Math.min(room, Math.max(c.end + 0.2, c.start + 1)));
  });
  return out;
}

export function clock(t: number, sep = ","): string {
  const ms = Math.max(0, Math.round(t * 1000)), p = (n: number, l = 2) => String(n).padStart(l, "0");
  return `${p(Math.floor(ms / 3.6e6))}:${p(Math.floor(ms / 6e4) % 60)}:${p(Math.floor(ms / 1000) % 60)}${sep}${p(ms % 1000, 3)}`;
}
export const srt = (c: Cue[]) => c.map((q, i) => `${i + 1}\n${clock(q.start)} --> ${clock(q.end)}\n${q.text}\n`).join("\n");
export const vtt = (c: Cue[]) => "WEBVTT\n\n" + c.map((q) => `${clock(q.start, ".")} --> ${clock(q.end, ".")}\n${q.text}\n`).join("\n");
/** 1:02:03 or 4:05 */
export function short(t: number): string {
  const s = Math.floor(t), h = Math.floor(s / 3600), p = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : `${Math.floor(s / 60)}:${p(s % 60)}`;
}
export function transcript(segs: { start: number; text: string; para: boolean }[], times: boolean): string {
  return segs.map((s, i) => (i && s.para ? "\n" : "") + (times ? `[${short(s.start)}] ` : "") + s.text).join("\n");
}
