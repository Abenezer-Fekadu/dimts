import { describe, expect, it } from "vitest";
import type { Word } from "../src/engine/types";
import { cluster, label, looks, people } from "../src/voices/group";
import { dialogue, retime, segments } from "../src/text/words";
import { cues } from "../src/text/subtitles";

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5;
/** Someone's voice, a little different every time. */
const voice = (who: number, wild = 0.5) => { const v = Float32Array.from({ length: 32 }, (_, i) => (i === who ? 3 : 0) + rnd() * wild), n = Math.hypot(...v); return v.map((x) => x / n); };
const say = (text: string, start: number, each = 0.4, gap = 0): Word[] => text.split(" ").map((t, i) => ({ text: t, start: start + i * (each + gap), end: start + i * (each + gap) + each }));

describe("telling voices apart", () => {
  const turns = [0, 0, 0, 1, 1, 2, 2, 2, 0, 0, 1, 1, 1], e = turns.map((w) => voice(w)), at = turns.map((_, i): [number, number] => [i, i + 1]);
  it("finds how many there are", () => expect(people(at, e).map((v) => v.who)).toEqual(turns));
  it("keeps to a number", () => { expect(new Set(people(at, e, 2).map((v) => v.who)).size).toBe(2); expect(new Set(cluster(e, 5)).size).toBe(5); });
  it("an odd noise is no person when a number is given", () => {
    const w = [...turns.map((x) => Math.min(x, 1)), ...turns.map((x) => Math.min(x, 1)), 9], v = people(w.map((_, i) => [i, i + 1]), w.map((x) => voice(x)), 2).map((x) => x.who);
    expect(v.slice(0, -1)).toEqual(w.slice(0, -1));
  });
  it("one person stays one", () => expect(new Set(people(at, turns.map(() => voice(3))).map((v) => v.who)).size).toBe(1));
  it("nothing said", () => { expect(people([], [])).toEqual([]); expect(cluster([voice(1)])).toHaveLength(1); });
  it("an hour of talk", () => {
    const who = Array.from({ length: 4500 }, (_, i) => Math.floor(i / 9) % 4), t = performance.now(), r = people(who.map((_, i) => [i * 0.8, i * 0.8 + 1.6]), who.map((w) => voice(w)));
    expect(r.map((v) => v.who)).toEqual(who);
    expect(performance.now() - t).toBeLessThan(8000);
  });
});
describe("on the words", () => {
  it("looks where speech is", () => {
    const l = looks([...say("a b c d e f g h", 1), ...say("yes", 10)], 20);
    expect(l[0]).toEqual([1, 2.6]);
    expect(l.at(-1)![0]).toBeCloseTo(9.8);
    for (const [a, b] of l) expect(b - a).toBeLessThan(1.71);
  });
  it("a change goes to the end of the sentence", () => {
    const w = say("I did not know you were there. Neither did I my friend.", 0), v = [{ from: 0, to: 1.6, who: 0 }, { from: 0.4, to: 2, who: 0 }, { from: 1.8, to: 3.4, who: 1 }, { from: 2.6, to: 4.2, who: 1 }];
    expect(label(w, v).map((x) => x.who)).toEqual([0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1]);
  });
  const w = [...say("Hello there my friend.", 0).map((x) => ({ ...x, who: 0 })), ...say("Good morning to you", 2).map((x) => ({ ...x, who: 1 }))];
  it("a new person is a new sentence, and keeps it when corrected", () => {
    const s = segments(w);
    expect(s.map((x) => x.who)).toEqual([0, 1]);
    expect(retime(w.slice(4), "Good evening").every((x) => x.who === 1)).toBe(true);
    expect(dialogue(s, (n) => "AB"[n]).map((x) => x.text)).toEqual(["A: Hello there my friend.", "B: Good morning to you"]);
    expect(dialogue(segments(say("Hello there.", 0)), String)[0].text).toBe("Hello there.");
  });
  it("subtitles say who", () => { expect(cues(w, { lineChars: 32, lines: 2, maxSec: 6, name: (n) => "AB"[n] }).map((c) => c.text)).toEqual(["A: Hello there my friend.", "B: Good morning to you"]); expect(cues(w)).toHaveLength(2); });
});
