import type { Item } from "../store/db";

/** One "- [ ]" line of a note. */
export interface Task { id: string; line: number; s: string; done: boolean }
const TASK = /^(\s*[-*]\s+\[)([ xX])(\]\s*)(.*)$/;
/** The tasks of every note, newest note first. */
export const tasks = (list: Pick<Item, "id" | "note">[]): Task[] => list.flatMap((i) => (i.note ?? "").split("\n").flatMap((l, line) => {
  const m = l.match(TASK);
  return m?.[4].trim() ? [{ id: i.id, line, s: m[4].replace(/\*\*|==/g, "").trim(), done: m[2] !== " " }] : [];
}));
/** The note with that task ticked or not. Unchanged when the line is no longer that task. */
export function tick(note: string, k: Task, done: boolean): string {
  const lines = note.split("\n"), m = lines[k.line]?.match(TASK);
  if (!m || m[4].replace(/\*\*|==/g, "").trim() !== k.s) return note;
  lines[k.line] = m[1] + (done ? "x" : " ") + m[3] + m[4];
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
