import type { Entry, Form } from "../store/db";

/** What all entries of a form say together: how often each choice was given, and the middle and sum of numbers. */
export type Sum = { id: string; label: string } & ({ kind: "choice"; of: [string, number][]; n: number } | { kind: "number"; average: number; total: number; n: number });
const round = (n: number) => Math.round(n * 100) / 100;
export function summary(form: Form, entries: Entry[]): Sum[] {
  return form.fields.flatMap((f): Sum[] => {
    const said = entries.map((e) => (e.values[f.id] ?? "").trim()).filter(Boolean);
    if (!said.length) return [];
    if (f.type === "choice") {
      const count = new Map((f.options ?? []).map((o) => [o, 0]));
      for (const s of said) count.set(s, (count.get(s) ?? 0) + 1);
      return [{ id: f.id, label: f.label, kind: "choice", n: said.length, of: [...count].filter(([, n]) => n).sort((a, b) => b[1] - a[1]) }];
    }
    // a phone number is no amount
    const nums = f.type === "number" ? said.filter((s) => !/^[+0]\d{6,}$/.test(s)).map(Number).filter(Number.isFinite) : [];
    if (!nums.length) return [];
    const total = nums.reduce((a, b) => a + b, 0);
    return [{ id: f.id, label: f.label, kind: "number", n: nums.length, average: round(total / nums.length), total: round(total) }];
  });
}
