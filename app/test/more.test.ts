import { describe, expect, it } from "vitest";
import { cards, graded, pieces } from "../src/text/study";
import { findings, minutes } from "../src/text/minutes";
import { crc, zip } from "../src/text/zip";
import { build, runs } from "../src/text/pdf";
import { readForm } from "../src/store/formfile";
import { LETTERS, letterDate } from "../src/text/letters";
import { BELL } from "../src/text/when";
import { drop, remind, tasks, tick } from "../src/text/tasks";
import { fromDom, say, toHtml, toText } from "../src/text/markdown";

const geo = ["አማዞን በምድር ላይ እጅግ በጣም ሰፊ ወንዝ ነው።", "አንዳንዴ ስድስት ማይሎች ስፋት ይኖረዋል።", "የምሥራቅ አፍሪካ ደሴቶች በህንድ ውቅያኖስ ውስጥ ይገኛሉ።", "ፒራሚዶቹን በጨለማ ማየት ይቻላል።", "The Nile is 6650 kilometres long and flows north."];
describe("study", () => {
  it("leaves out a telling word", () => { const c = cards(geo); expect(c.length).toBeGreaterThanOrEqual(2); for (const x of c) { expect(x.s).toBe(geo[x.k]); expect(x.s.slice(x.from, x.to)).toMatch(/^[\p{L}\p{N}]+$/u); expect(["በጣም", "ላይ", "ነው", "The", "is"]).not.toContain(x.s.slice(x.from, x.to)); } const nile = c.find((x) => x.k === 4); if (nile) expect(nile.s.slice(nile.from, nile.to)).toBe("6650"); });
  it("comes later the better it is known", () => { const a = graded(undefined, true, 0), b = graded(a, true, 0); expect(b.due).toBeGreaterThan(a.due); expect(graded(b, false, 5)).toEqual({ box: 0, due: 5 }); });
  it("joins marks that lie close", () => { expect(pieces([100, 110, 300], 310)).toEqual([[92, 132], [292, 310]]); });
});
describe("minutes", () => {
  it("finds decisions and tasks", () => {
    const f = findings(["We have decided to buy two computers.", "Dawit will send the budget on Friday.", "The weather was good.", "አዲስ ቢሮ ለመከራየት ተወስኗል።", "አልማዝ ሪፖርቱን ማዘጋጀት አለባት።"]);
    expect(f.decided).toEqual(["We have decided to buy two computers.", "አዲስ ቢሮ ለመከራየት ተወስኗል።"]); expect(f.todo).toEqual(["Dawit will send the budget on Friday.", "አልማዝ ሪፖርቱን ማዘጋጀት አለባት።"]);
  });
  it("writes them down", () => { const s = minutes({ title: "Budget", day: "2026-12-30", place: "", present: "Almaz, Dawit", topics: "", decided: "Buy it", todo: "Dawit: call\nAlmaz: write", next: "" }, "en"); expect(s).toContain("## Present\n\n- Almaz\n- Dawit"); expect(tasks([{ id: "a", note: s }]).map((k) => k.s)).toEqual(["Dawit: call", "Almaz: write"]); expect(s).not.toContain("Next"); });
});
describe("files", () => {
  it("zip", async () => { expect(crc(new TextEncoder().encode("123456789"))).toBe(0xcbf43926); const b = new Uint8Array(await zip([{ name: "ሀ.txt", data: new Uint8Array([1, 2]) }]).arrayBuffer()); expect([...b.slice(0, 4)]).toEqual([80, 75, 3, 4]); expect(b.length).toBe(30 + 7 + 2 + 46 + 7 + 22); });
  it("pdf", () => { const s = new TextDecoder("latin1").decode(build([new Uint8Array([1]), new Uint8Array([2])])), at = [...s.matchAll(/(\d{10}) 00000 n/g)].map((m) => +m[1]); expect(at).toHaveLength(8); at.forEach((a, k) => expect(s.slice(a).startsWith(`${k + 1} 0 obj`)).toBe(true)); expect(runs("a **b** ==c== *d*").map((r) => r.s)).toEqual(["a ", "b", " ", "c", " ", "d"]); });
  it("takes only forms", () => {
    const form = { id: "f1", name: "Farm", created: 1, fields: [{ id: "a", label: "Name", type: "text", evil: 1 }] };
    const r = readForm(JSON.stringify({ dimts: "form", form, entries: [{ id: "e1", created: 2, values: { a: "x", b: "y", c: 3 } }, { id: "../x", created: 2, values: {} }] }));
    expect(r).toEqual({ form: { id: "f1", name: "Farm", created: 1, fields: [{ id: "a", label: "Name", type: "text" }] }, entries: [{ id: "e1", form: "f1", created: 2, values: { a: "x" } }] });
    for (const x of ["", "{}", JSON.stringify({ dimts: "form", form: { ...form, id: "a/b" } })]) expect(() => readForm(x)).toThrow("formfile");
  });
});
describe("letters", () => {
  it("leave nothing undefined", () => { for (const l of LETTERS) for (const lang of ["am", "en"] as const) { const v = Object.fromEntries(l.fields.map((f) => [f.id, f.must ? (f.type === "date" ? "2026-12-30" : "XX") : ""])); const s = l.make(v, lang); expect(s).not.toMatch(/undefined|NaN|Invalid/); expect(s).not.toMatch(/\n\n\n/); } });
  it("dates", () => { expect(letterDate(new Date(2026, 11, 30), "en")).toBe("30 December 2026"); expect(letterDate(new Date(2026, 11, 30), "am")).toMatch(/ 21 ቀን 2019 ዓ\.ም\.$/); });
});
describe("tasks with a time", () => {
  const note = "# x\n\n- [ ] Pills ⏰ 2026-12-30 20:00 daily\n- [ ] Call", [a, b] = tasks([{ id: "n", note }]);
  it("tick, remind, drop", () => {
    expect(a).toMatchObject({ s: "Pills", repeat: "daily" }); expect(b.at).toBeUndefined();
    expect(tasks([{ id: "n", note: tick(note, a, true) }])[0]).toMatchObject({ s: "Pills", done: false }); expect(tick(note, b, true)).toContain("- [x] Call");
    const later = remind(note, b, +new Date(2027, 0, 1, 9)); expect(later).toContain("- [ ] Call ⏰ 2027-01-01 09:00"); expect(remind(later, b, 0)).toBe(note); expect(drop(note, b)).toBe(note.slice(0, note.lastIndexOf("\n")));
  });
  it("in words for people", () => { say.when = () => "soon"; expect(toText(note)).toContain("☐ Pills (soon)"); expect(toHtml(note)).toContain('data-at="2026-12-30 20:00 daily"'); expect(BELL.test("⏰ later")).toBe(false); void fromDom; });
});
