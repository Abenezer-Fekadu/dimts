import type { Item } from "../store/db";
import { BELL, bellOf, following, stamp, type Repeat } from "./when";

/** One "- [ ]" line of a note. */
export interface Task { id: string; line: number; s: string; done: boolean; /** Reminds at this time. */ at?: number; repeat?: Repeat }
const plain = (s: string) => s.replace(BELL, "").replace(/\*\*|==/g, "").trim();
const TASK = /^(\s*[-*]\s+\[)([ xX])(\]\s*)(.*)$/;
/** The tasks of every note, newest note first. */
export const tasks = (list: Pick<Item, "id" | "note">[]): Task[] => list.flatMap((i) => (i.note ?? "").split("\n").flatMap((l, line) => {
  const m = l.match(TASK);
  return m && plain(m[4]) ? [{ id: i.id, line, s: plain(m[4]), done: m[2] !== " ", ...bellOf(m[4]) }] : [];
}));
/** The note with that task ticked or not, or with another reminder. Unchanged when the line is no longer that task. What repeats is never done: it moves on to its next time. */
export const tick = (note: string, k: Task, done: boolean) => edit(note, k, (box, s) => { const b = done ? bellOf(s) : null; return b?.repeat ? [box, s.replace(BELL, " " + stamp(following(b.at, b.repeat), b.repeat))] : [done ? "x" : " ", s]; });
export const remind = (note: string, k: Task, at: number, repeat: Repeat = "") => edit(note, k, (box, s) => [box, s.replace(BELL, "") + (at ? " " + stamp(at, repeat) : "")]);
export const drop = (note: string, k: Task) => edit(note, k, () => null);
function edit(note: string, k: Task, f: (box: string, s: string) => [string, string] | null): string {
  const lines = note.split("\n"), m = lines[k.line]?.match(TASK);
  if (!m || plain(m[4]) !== k.s) return note;
  const n = f(m[2], m[4]);
  if (n) lines[k.line] = m[1] + n[0] + m[3] + n[1]; else lines.splice(k.line, 1);
  return lines.join("\n");
}
/** New ones go on top. */
export const addTask = (note: string, s: string) => ["- [ ] " + s.replace(/\s+/g, " ").replace(/[.።]\s*$/, "").trim(), note].filter(Boolean).join("\n");

/** Words written on each of the last seven days, today last. */
export function week(list: Pick<Item, "created" | "words">[], now = new Date()): number[] {
  const days = Array<number>(7).fill(0), day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12).getTime();
  for (const i of list) {
    const ago = Math.round((day(now) - day(new Date(i.created))) / 864e5);
    if (ago >= 0 && ago < 7) days[6 - ago] += i.words.filter((w) => w.text.trim()).length;
  }
  return days;
}
