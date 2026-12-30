import { summary } from "../src/text/summary";
import { addTask, tasks, tick, week } from "../src/text/tasks";
import { sparse } from "../src/jobs";
import { describe, expect, it } from "vitest";
import om from "../src/lang/om.json";
import ti from "../src/lang/ti.json";
import { cut, mark } from "../src/translate";
import { closest, fold, keySentences, matches, parseNumber } from "../src/text/amharic";
import { cues, clock, srt } from "../src/text/subtitles";
import { join, retime, segments } from "../src/text/words";
import { csv } from "../src/text/csv";
import { parse, toHtml, toText } from "../src/text/markdown";
import { around, makeNote, oneFix, swap } from "../src/text/note";
import { newer } from "../src/update";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import notes from "../public/releases.json";
import catalog from "../public/packs/catalog.json";
import pkg from "../package.json";

const say = (s: string, each = 0.5) => s.split(" ").map((text, i) => ({ text, start: i * each, end: i * each + each * 0.8 }));

describe("Amharic", () => {
  it("finds words whatever the spelling", () => {
    expect(fold("ፀሐይ")).toBe(fold("ጸሀይ"));
    expect(fold("ዓመት")).toBe(fold("አመት"));
    expect(matches("ዛሬ ፀሐይ ወጣች።", "ጸሀይ")).toBe(true);
    expect(matches("ወደ ቤታቸው ሄዱ", "ቤታ")).toBe(true);
    expect(matches("የTelegram መልእክት", "telegram")).toBe(true);
    expect(matches("ወደ ቤት", "ገበያ")).toBe(false);
  });
  it("reads numbers", () => {
    const n = { "ሃያ አምስት": 25, "ሁለት መቶ ሃያ አምስት።": 225, "ሦስት ሺህ አምስት መቶ": 3500, "ሶስት": 3, "2 ሺህ": 2000, "225 ሄክታር": 225, "1,250": 1250, "2.5 ሄክታር": 2.5, "መቶ": 100, "አንድ ሚሊዮን ሁለት ሺህ": 1002000, "ሰላሳ": 30, "ዜሮ": 0, "አሥራ ሁለት": 12 };
    for (const [k, v] of Object.entries(n)) expect(parseNumber(k), k).toBe(v);
    expect(parseNumber("ሰላም ነው")).toBe(null);
  });
  it("picks the choice that was said", () => {
    const o = ["ጤፍ", "ስንዴ", "በቆሎ", "ማሽላ"];
    expect(closest("ስንዴ ነው።", o)).toBe("ስንዴ");
    expect(closest("በቆሎዎ", o)).toBe("በቆሎ");
    expect(closest("አላውቅም", o)).toBe(null);
  });
  it("picks key sentences in order", () => {
    const s = ["ቡና በኢትዮጵያ ትልቅ ምርት ነው።", "እሺ።", "የቡና ምርት በዚህ ዓመት ጨምሯል።", "አዎ።", "ገበሬዎች የቡና ምርት ይሸጣሉ።", "ሰላም።"];
    const k = keySentences(s);
    expect(k.length).toBeGreaterThan(0);
    expect(k.every((i) => [0, 2, 4].includes(i))).toBe(true);
  });
});

describe("words", () => {
  const w = [...say("አንድ ሁለት። ሦስት"), { text: "\n\n", start: 1.5, end: 1.5, join: true }, { text: "አራት", start: 2, end: 2.4 }];
  it("joins and splits", () => {
    expect(join(w)).toBe("አንድ ሁለት። ሦስት\n\nአራት");
    expect(segments(w).map((s) => [s.text, s.para])).toEqual([["አንድ ሁለት።", true], ["ሦስት", false], ["አራት", true]]);
  });
  it("keeps times when a sentence is corrected", () => {
    const old = say("ሀ ለ ሐ መ");
    expect(retime(old, "ሀ X ሐ መ").map((x) => x.start)).toEqual(old.map((x) => x.start));
    const r = retime(old, "ሀ ለ1 ለ2 ሐ መ");
    expect(r.map((x) => x.text)).toEqual(["ሀ", "ለ1", "ለ2", "ሐ", "መ"]);
    expect(r[0]).toEqual(old[0]); expect(r[4]).toEqual(old[3]);
    for (let i = 1; i < r.length; i++) expect(r[i].start).toBeGreaterThanOrEqual(r[i - 1].start);
    expect(retime(old, "ሀ ለ ሐ መ ሠ").length).toBe(5);
    expect(retime(old, " ")).toEqual([]);
  });
});

describe("subtitles", () => {
  it("makes short cues that never overlap", () => {
    const c = cues(say("ይህ ረጅም ንግግር ነው ብዙ ቃላት ያሉት እና በትንንሽ ክፍሎች መከፈል ያለበት። ከዚያ ሌላ ዓረፍተ ነገር ይመጣል እና ይቀጥላል።", 0.4), { lineChars: 20, lines: 2, maxSec: 6 });
    expect(c.length).toBeGreaterThan(2);
    c.forEach((q, i) => {
      expect(q.end).toBeGreaterThan(q.start);
      expect(q.text.split("\n").length).toBeLessThanOrEqual(2);
      if (i) expect(q.start).toBeGreaterThanOrEqual(c[i - 1].end);
    });
  });
  it("writes SRT", () => {
    expect(clock(3661.5)).toBe("01:01:01,500");
    expect(srt([{ start: 0, end: 1.25, text: "ሰላም" }])).toBe("1\n00:00:00,000 --> 00:00:01,250\nሰላም\n");
  });
});
it("writes CSV for Excel", () => {
  expect(csv([["ስም", 'a"b'], ["=1+1", "x,y"], ["-5", ""]])).toBe('\ufeffስም,"a""b"\r\n\'=1+1,"x,y"\r\n-5,\r\n');
});

describe("Notes", () => {
  it("keeps text from becoming tags", () => {
    expect(toHtml("a <img src=x onerror=1> **b**")).toBe("<p>a &lt;img src=x onerror=1&gt; <strong>b</strong></p>");
  });
  it("reads headings, lists, tasks and quotes", () => {
    expect(parse("# ሀ\n\n- a\n- b\n\n- [x] c\n- [ ] d\n\n> e\n\n1. f\n---\nlast").map((b) => b.t)).toEqual(["h", "ul", "task", "q", "ol", "hr", "p"]);
    expect(toHtml("- [x] c\n- [ ] d")).toBe('<ul class="tasks"><li class="done">c</li><li>d</li></ul>');
  });
  it("leaves out the signs in plain text and keeps bold for chats", () => {
    expect(toText("# ሀ\n\n**b** *i* ==m==")).toBe("ሀ\n\nb i m");
    expect(toText("**b** *i*", true)).toBe("*b* _i_");
    expect(toText("2 * 3 * 4")).toBe("2 * 3 * 4");
  });
  it("makes a page from a recording", () => {
    const segs = segments(say("ሰላም ነው። ዛሬ ስለ ውኃ እንነጋገራለን።"));
    const md = makeNote({ title: "ስብሰባ", when: "ዛሬ", segs, keys: [1], marks: [1.2], words: { marks: "M", keys: "K", text: "T" } });
    expect(md).toContain("# ስብሰባ"); expect(md).toContain("## M\n\n- **0:01** ዛሬ"); expect(md).toContain("## K"); expect(md).toMatch(/## T\n\nሰላም ነው። ዛሬ/);
  });
  it("spots a single corrected word and mends it elsewhere", () => {
    expect(oneFix("ወደ ሆሳና ሄድን።", "ወደ ሆሳዕና ሄድን።")).toEqual(["ሆሳና", "ሆሳዕና"]);
    expect(oneFix("a b c", "x y c")).toBeNull();
    expect(oneFix("a b c", "a b")).toBeNull();
    expect(swap("ሆሳና፣", ["ሆሳና", "ሆሳዕና"])).toBe("ሆሳዕና፣");
  });
  it("shows the part around a found word", () => { expect(around("a ".repeat(100) + "ዓመት " + "b ".repeat(100), "አመት")).toMatch(/^… .*ዓመት.* …$/); });
});
describe("Updates", () => {
  it("knows which version is newer", () => {
    expect(newer("0.10.0", "0.9.9")).toBe(true); expect(newer("0.2.0", "0.2.0")).toBe(false); expect(newer("0.1.9", "0.2.0")).toBe(false);
  });
});
describe("What is published", () => {
  it("has notes for this version in both languages", () => {
    expect(notes[0].version).toBe(pkg.version);
    for (const r of notes) expect(r.notes.am.length).toBe(r.notes.en.length);
  });
  it("lists language files as they are", () => {
    for (const p of catalog) {
      const f = readFileSync(new URL("../public/packs/" + p.file.split("/").pop(), import.meta.url));
      expect(f.length).toBe(p.bytes); expect(createHash("sha256").update(f).digest("hex")).toBe(p.sha256);
    }
  });
});
describe("Four languages", () => {
  it.each([["om", om], ["ti", ti]] as const)("%s has every text, with its blanks", (_, l: Record<string, string>) => {
    const src = readFileSync(new URL("../src/i18n.ts", import.meta.url), "utf8"), keys = [...src.slice(src.indexOf("const T"), src.indexOf("satisfies")).matchAll(/(\w+): \["(?:[^"\\]|\\.)*", "((?:[^"\\]|\\.)*)"\]/g)];
    expect(keys.length).toBeGreaterThan(200);
    for (const [, k, en] of keys) { expect(l[k], k).toBeTruthy(); expect((l[k].match(/\{\w\}/g) ?? []).sort(), k).toEqual((en.match(/\{\w\}/g) ?? []).sort()); }
    expect(Object.keys(l).filter((k) => !keys.some((x) => x[1] === k))).toEqual([]);
  });
});
describe("Translation", () => {
  it("cuts long texts after sentences and loses nothing", () => {
    const s = "ሰላም ለእናንተ ይሁን። ".repeat(60).trim(), p = cut(s, 450);
    expect(p.join(" ")).toBe(s); for (const x of p) { expect(new TextEncoder().encode(x).length).toBeLessThanOrEqual(450); expect(x).toMatch(/።$/); }
    expect(cut("word ".repeat(300).trim(), 100).join(" ")).toBe("word ".repeat(300).trim());
  });
  it("notices a changed original", () => { expect(mark({ words: say("a b") })).not.toBe(mark({ words: say("a c") })); });
});

describe("tasks and the week", () => {
  const list = [{ id: "a", note: "# Plan\n- [ ] Buy **teff**\n- [x] Call\ntext" }, { id: "b" }];
  it("gathers and ticks the right line", () => {
    const k = tasks(list);
    expect(k.map((x) => [x.s, x.done, x.line])).toEqual([["Buy teff", false, 1], ["Call", true, 2]]);
    expect(tick(list[0].note!, k[0], true)).toBe("# Plan\n- [x] Buy **teff**\n- [x] Call\ntext");
    expect(tick("# Plan\nnew line\n- [ ] Buy", k[0], true)).toBe("# Plan\nnew line\n- [ ] Buy");
    expect(addTask("- [ ] x", " ዳቦ ግዛ። ")).toBe("- [ ] ዳቦ ግዛ\n- [ ] x");
  });
  it("counts words by day", () => {
    const now = new Date(2026, 11, 30, 1), w = (n: number) => Array.from({ length: n }, () => ({ text: "a", start: 0, end: 0 }));
    expect(week([{ created: +new Date(2026, 11, 29, 23), words: w(3) }, { created: +now, words: w(2) }, { created: +new Date(2026, 11, 20), words: w(9) }], now)).toEqual([0, 0, 0, 0, 0, 3, 2]);
  });
  it("knows music from talk", () => {
    const w = (n: number) => Array.from({ length: n }, () => ({ text: "a", start: 0, end: 0 }));
    expect([sparse(w(10), 293), sparse(w(400), 293), sparse(w(1), 8)]).toEqual([true, false, false]);
  });
});

describe("results of a form", () => {
  const form = { id: "f", name: "", created: 0, fields: [{ id: "a", label: "Crop", type: "choice" as const, options: ["Teff", "Maize", "Wheat"] }, { id: "b", label: "Size", type: "number" as const }, { id: "c", label: "Name", type: "text" as const }, { id: "d", label: "Phone", type: "number" as const }] };
  const e = (values: Record<string, string>) => ({ id: "", form: "f", created: 0, values });
  it("counts choices and adds up numbers", () => {
    expect(summary(form, [e({ a: "Maize", b: "1.5", c: "x", d: "0911223344" }), e({ a: "Teff", b: "2" }), e({ a: "Maize", b: "" })])).toEqual([
      { id: "a", label: "Crop", kind: "choice", n: 3, of: [["Maize", 2], ["Teff", 1]] }, { id: "b", label: "Size", kind: "number", n: 2, average: 1.75, total: 3.5 }]);
    expect(summary(form, [])).toEqual([]);
  });
});
