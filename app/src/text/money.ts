/**
 * The money notebook: "sold 3 kilos of coffee, 900 birr", "Dawit owes me 200", "ቡና ሦስት ኪሎ በዘጠኝ መቶ ብር ሸጥኩ".
 * One sentence becomes one line of the notebook: what happened, how much, of what, and with whom.
 */
import { distance, fold, foldLetters as F } from "./amharic";

/** in: sold; out: bought or spent; lend: they owe me; back: they paid it; borrow: I owe them; repay: I paid it. */
export type MoneyKind = "in" | "out" | "lend" | "back" | "borrow" | "repay";
export const KINDS: MoneyKind[] = ["in", "out", "lend", "back", "borrow", "repay"];
export interface Said { kind: MoneyKind; /** The kind was said, not guessed. */ sure: boolean; amount: number | null; what: string; qty: string; who: string; yesterday?: boolean }
export interface Deal extends Omit<Said, "sure" | "yesterday"> { id: string; at: number; amount: number }

// ---- numbers, in words or digits, also with "for" and "from" stuck on in front as Amharic does
const UNIT = new Map<string, number>(), SCALE = new Map<string, number>();
const add = (m: Map<string, number>, s: string, n: number) => s.split("|").forEach((w) => m.set(F(w), n));
["አንድ|one|a|an", "ሁለት|two", "ሦስት|three", "አራት|four", "አምስት|five", "ስድስት|six", "ሰባት|seven", "ስምንት|eight", "ዘጠኝ|nine", "አስር|አሥር|አስራ|አሥራ|ten", "አስራ አንድ|eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"].forEach((s, i) => add(UNIT, s, i + 1));
["ሃያ|twenty", "ሰላሳ|ሠላሳ|thirty", "አርባ|forty|fourty", "ሃምሳ|አምሳ|fifty", "ስልሳ|ስድሳ|sixty", "ሰባ|seventy", "ሰማንያ|ሰማኒያ|eighty", "ዘጠና|ninety"].forEach((s, i) => add(UNIT, s, 20 + 10 * i));
[["መቶ|hundred", 100], ["ሺ|ሺህ|thousand|k", 1000], ["ሚሊዮን|ሚልዮን|million", 1e6]].forEach(([s, n]) => add(SCALE, s as string, n as number));
const HALF = new Set(["ተኩል", "half"].map(F)), HALVES = new Set(["ግማሽ", "half"].map(F)), PRE = /^[በለከ]/;

const words = (s: string) => new Set(s.split(" ").map(F));
const MEASURE = words("kilo kilos kg kgs kilogram kilograms gram grams litre liter litres liters dozen dozens piece pieces sack sacks bag bags box boxes carton cartons packet packets pack packs bottle bottles cup cups quintal quintals metre meter metres meters pair pairs crate crates ኪሎ ኪሎግራም ግራም ሊትር ደርዘን ፍሬ ከረጢት ጆንያ ካርቶን ሳጥን ፓኬት እሽግ ጠርሙስ ስኒ ኩንታል ሜትር ጥንድ ጣሳ ዘለላ እስር ሳንቲም");
const BIRR = words("birr br etb birrs ብር ብሮች ብርን");
const EACH = words("each apiece per ለእያንዳንዱ እያንዳንዱን እያንዳንዱ አንዱን አንዱ ባንድ ነጠላውን በኪሎ በሊትር በፍሬ በኩንታል ኪሎውን ሊትሩን ፍሬውን");
const FILLER = words("i we the a an of for at to from me my us and then also some with was were is it that this today yesterday now just only in on by money cash him her them his their total altogether worth back whole ዛሬ ትናንት ትላንት አሁን እና ደግሞ ከዚያ ጠቅላላ በጠቅላላ ገንዘብ እኔ ላይ ነው ነበር ብቻ አለ የሚሆን ዋጋ የሚያወጣ ሂሳብ በድምሩ");

// ---- what happened. The first that fits decides.
type Rule = [RegExp, MoneyKind | "paid" | "gave" | "got"];
const am = (s: string) => new RegExp(`(?<!\\p{L})(?:${F(s)})(?!\\p{L})`, "u"), en = (s: string) => new RegExp(`(?<!\\p{L})(?:${s})(?!\\p{L})`, "u");
const CREDIT = new RegExp(am("በዱቤ|ዱቤ|በብድር|ብድር|በእዳ|በዕዳ").source + "|" + en("on credit|credit|on loan|pay later|will pay").source, "u");
const RULES: Rule[] = [
  [am("አለብኝ|አለብን|ተበደርኩ|ተበደርን|ተበድሬ|ተበድረን|ተበድሬያለሁ|ተበድሬአለሁ|አበደረኝ|አበደረችኝ|አበደሩኝ|አበድሮኛል|አበድራኛለች"), "borrow"],
  [am("አለበት|አለባት|አለባቸው|ተበደረ|ተበደረች|ተበደሩ|ተበድሯል|ተበድራለች|ተበድረዋል|አበደርኩ|አበደርኩት|አበደርኳት|አበደርኳቸው|አበደርን|አበድሬዋለሁ|አበድሬያለሁ|ያልከፈለ|ያልከፈለች|አልከፈለም|አልከፈለችም|አልከፈሉም|ይከፍላል|ትከፍላለች|ይከፍላሉ"), "lend"],
  [en("i owe|we owe|i borrowed|we borrowed|borrowed|lent me|loaned me"), "borrow"],
  [en("owes?(?: me| us)?|owed me|owes|lent|loaned|i lend|has not paid|hasn t paid|did not pay|didn t pay|borrowed from me"), "lend"],
  [am("ከፈለ|ከፈለች|ከፈሉ|ከፈለኝ|ከፈለችኝ|ከፈሉኝ|ከፍሏል|ከፍላለች|ከፍለዋል|ከፍሎኛል|ከፍላኛለች|ከፍለውኛል|መለሰ|መለሰች|መለሱ|መለሰልኝ|መለሰችልኝ|መለሱልኝ|መልሷል|መልሳለች|መልሰዋል"), "back"],
  [am("ከፈልኩ|ከፈልኩት|ከፈልኳት|ከፈልን|ከፍያለሁ|ከፍለናል|ከፍዬ|መለስኩ|መለስኩለት|መለስን|መልሻለሁ"), "paid"],
  [am("ተቀበልኩ|ተቀበልን|ተቀብያለሁ|ተቀብዬ|አገኘሁ|አገኘን|ሰጠኝ|ሰጠችኝ|ሰጡኝ|ገቢ"), "got"],
  [am("ሸጥኩ|ሸጥን|ሸጥኩት|ሸጥኩለት|ሸጥኩላት|ሸጬ|ሸጬአለሁ|ሸጫለሁ|ሸጠናል|ሸጥሁ|ሸጥኹ|ተሸጠ|ተሸጧል|ተሸጡ|ሽያጭ|ሽጥኩ|ሸጥኩኝ|ሸጠ|ሸጠች"), "in"],
  [am("ገዛሁ|ገዛን|ገዝቻለሁ|ገዝቼ|ገዝተናል|ገዛሁኝ|ተገዛ|ተገዝቷል|ግዢ|ግዥ|ወጪ|አወጣሁ|አወጣን|አውጥቻለሁ|አጠፋሁ|ወጣ|ወጥቷል"), "out"],
  [am("ወሰደ|ወሰደች|ወሰዱ|ወስዷል|ወስዳለች|ወስደዋል|ሰጠሁ|ሰጠሁት|ሰጠኋት|ሰጠኋቸው|ሰጠን|ሰጥቻለሁ"), "gave"],
  [en("sold|sale of|sales?|sell|selling"), "in"],
  [en("i paid|we paid|i gave back|paid back to|i returned|repaid"), "paid"],
  [en("received|got|collected|i was paid|was given"), "got"],
  [en("bought|purchased|spent|expenses?|cost me|buy|buying"), "out"],
  [en("gave|took|give"), "gave"],
  [en("paid|pays|pay|returned|gave me"), "back"],
];
const PAST = am("ትናንት|ትላንት|ትናንትና|ትላንትና"), VERB = new RegExp(RULES.map(([r]) => r.source).join("|"), "gu");

interface Tok { s: string; f: string; used?: boolean }
interface Num { at: number; to: number; n: number; unit: string; birr: boolean; for: boolean }
function numbers(t: Tok[]): Num[] {
  const out: Num[] = [];
  for (let i = 0; i < t.length;) {
    let total = 0, group = 0, k = i, seen = false, last = 0, pre = false;
    for (; k < t.length; k++) {
      let w = t[k].f, d = /^\d+(\.\d+)?$/.test(w);
      if (!d && !UNIT.has(w) && !SCALE.has(w) && PRE.test(w)) {
        const cut = w.slice(1);
        if (UNIT.has(cut) || SCALE.has(cut) || /^\d+(\.\d+)?$/.test(cut)) { if (seen && !/^ከ/.test(w)) break; pre ||= !seen; w = cut; d = /^\d/.test(w); }
      }
      if (seen && w === "and" && t[k + 1] && (UNIT.has(t[k + 1].f) || HALF.has(t[k + 1].f)) && t[k + 1].f !== "a") continue;
      if (seen && w === "and" && t[k + 1]?.f === "a" && HALF.has(t[k + 2]?.f ?? "")) { k++; continue; }
      if (d) { if (seen) break; group = +w; seen = true; last = Infinity; }
      else if (HALF.has(w) && seen) { group += 0.5; k++; break; }
      else if (HALVES.has(w) && !seen) { group = 0.5; seen = true; k++; break; }
      else if (UNIT.has(w)) {
        const n = UNIT.get(w)!;
        if (/^an?$/.test(w) && (seen || !(SCALE.has(t[k + 1]?.f ?? "") || MEASURE.has(t[k + 1]?.f ?? "")))) break;
        // "twenty five" goes on, "three, nine" are two numbers, and "one fifty" is 150
        if (seen && !(last === Infinity ? false : last >= 100 || (last >= 10 && last % 10 === 0 && n < 10))) { if (last < 10 && n >= 20 && /[a-z]/.test(w)) { group = group * 100 + n; last = n; continue; } break; }
        group += n; seen = true; last = n;
      } else if (SCALE.has(w)) {
        const n = SCALE.get(w)!;
        if (n === 100) group = Math.floor(group / 100) * 100 + (group % 100 || 1) * 100; else { total += (group || 1) * n; group = 0; }
        seen = true; last = n;
      } else break;
    }
    if (!seen) { i++; continue; }
    // "and" at the very end belongs to what follows
    while (k > i + 1 && t[k - 1].f === "and") k--;
    let n = total + group, to = k, unit = "", birr = false;
    if (t[to] && BIRR.has(t[to].f)) { birr = true; to++; if (HALF.has(t[to]?.f ?? "")) { n += 0.5; to++; } }
    else if (t[to] && MEASURE.has(t[to].f)) { unit = t[to].s; to++; if (HALF.has(t[to]?.f ?? "")) { n += 0.5; to++; } else if (t[to]?.f === "and" && HALF.has(t[to + 1]?.f ?? "")) { n += 0.5; to += 2; } }
    if (!birr && i && (BIRR.has(t[i - 1].f) || t[i - 1].f === "for" || t[i - 1].f === "at")) pre = true;
    out.push({ at: i, to, n, unit, birr, for: pre });
    i = to;
  }
  return out;
}
const number = (n: number) => String(Math.round(n * 100) / 100);
const bare = (s: string) => s.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
/** The name as it is written in the notebook already, also when it was heard slightly differently. */
export function known(name: string, people: string[]): string {
  const f = fold(name).trim(), near = people.find((p) => fold(p).trim() === f) ?? people.find((p) => { const g = fold(p).trim(); return Math.min(f.length, g.length) > 3 && f[0] === g[0] && distance(f, g) <= 1; });
  return near ?? name;
}
const cap = (s: string) => s.replace(/^[a-z]/, (c) => c.toUpperCase());

/** `owes`: what each known person owes me; less than nothing is what I owe them. */
export function understand(text: string, owes: Record<string, number> = {}): Said {
  const people = Object.keys(owes);
  // "900ብር" and "3kg" are two words, "1,200" is one number
  const clean = text.replace(/(\d)[,\u2009](?=\d{3}(?!\d))/g, "$1").replace(/(\d)(?=\p{L})/gu, "$1 ").replace(/(?<=\p{Script=Ethiopic}{2})(?=\d)/gu, " ").replace(/['’]/g, " ");
  const t: Tok[] = (clean.match(/\d+\.\d+|[\p{L}\p{M}\p{N}]+/gu) ?? []).map((s) => ({ s, f: /^\d/.test(s) ? s : fold(s) }));
  const all = " " + t.map((x) => x.f).join(" ") + " ", credit = CREDIT.test(all);
  const nums = numbers(t);
  // where each word stands in `all`, to mark the ones that said what happened
  let o = 1; const at = t.map((x) => { const k = o; o += x.f.length + 1; return k; });
  const mark = (r: RegExp) => { const m = all.match(r); if (m && m[0]) t.forEach((x, k) => { if (at[k] >= m.index! && at[k] < m.index! + m[0].length) x.used = true; }); return m; };
  let rule: Rule[1] | undefined, where = -1;
  for (const [r, k] of RULES) { const m = mark(r); if (m) { rule = k; where = t.findIndex((_, i) => at[i] >= m.index!); break; } }
  if (credit) { mark(CREDIT); }
  const yesterday = PAST.test(all) || /(?<!\p{L})yesterday(?!\p{L})/u.test(all);

  // which number is the money
  let amount: number | null = null, qty = ""; const money = nums.find((n) => n.birr) ?? [...nums].reverse().find((n) => n.for && !n.unit) ?? [...nums].reverse().find((n) => !n.unit);
  const count = nums.find((n) => n !== money && n.unit) ?? nums.find((n) => n !== money && !n.birr);
  const each = t.findIndex((x, k) => EACH.has(x.f) && !nums.some((n) => k >= n.at && k < n.to));
  if (money) {
    amount = money.n;
    // "300 birr a kilo", "300 each"
    const a = t[money.to]?.f === "a" && MEASURE.has(t[money.to + 1]?.f ?? "");
    if (count && (each >= 0 || a)) { amount *= count.n; if (each >= 0) { t[each].used = true; if (t[each].f === "per" && MEASURE.has(t[each + 1]?.f ?? "")) t[each + 1].used = true; } if (a) t[money.to].used = t[money.to + 1].used = true; }
    amount = Math.round(amount * 100) / 100;
  }
  if (count) qty = number(count.n) + (count.unit ? " " + count.unit : "");
  for (const n of nums) if (n === money || n === count) for (let k = n.at; k < n.to; k++) t[k].used = true;
  t.forEach((x) => { if (BIRR.has(x.f)) x.used = true; });

  // who: after "to" and "from", before the word that says it, or a name that is in the notebook already
  let who = "";
  const free = (k: number) => t[k] && !t[k].used && !FILLER.has(t[k].f) && !nums.some((n) => k >= n.at && k < n.to);
  const run = (k: number, step = 1): number[] => { const r: number[] = []; for (; free(k) && r.length < 3; k += step) r.push(k); return step < 0 ? r.reverse() : r; };
  const take = (ks: number[], strip = false) => { who = ks.map((k, i) => (strip && !i ? t[k].s.slice(1) : t[k].s)).join(" "); ks.forEach((k) => (t[k].used = true)); };
  const dative = t.findIndex((x, k) => free(k) && /^[ለከ]/.test(x.f) && x.f.length > 2), person = people.filter((p) => (" " + all).includes(" " + fold(p).trim() + " "))[0];
  const stuck = dative < 0 ? "" : known(t[dative].s.slice(1), people), ge = /[\u1200-\u137f]/.test(all);
  if (person) { who = person; const f = fold(person).trim().split(" "); t.forEach((x) => { if (f.includes(x.f)) x.used = true; }); }
  else if (stuck && people.includes(stuck)) { who = stuck; t[dative].used = true; }
  let kind: MoneyKind;
  const debt = who ? owes[who] ?? 0 : 0;
  switch (rule) {
    case "lend": case "borrow": case "back": kind = rule; break;
    case "gave": kind = "lend"; break;
    case "paid": kind = who && debt < 0 ? "repay" : /(?<!\p{L})back(?!\p{L})/u.test(all) || all.includes(F("መለስ")) ? "repay" : "out"; break;
    case "got": kind = who && debt > 0 ? "back" : "in"; break;
    case "in": kind = credit ? "lend" : "in"; break;
    case "out": kind = credit ? "borrow" : "out"; break;
    default: kind = credit ? "lend" : who && debt > 0 ? "back" : "in";
  }
  if (!who) {
    const after = (r: string) => { const k = t.findIndex((x, i) => x.f === r && free(i + 1)); return k < 0 ? [] : run(k + 1); };
    if (kind === "lend" || kind === "back" || kind === "borrow" || kind === "repay") {
      if (ge) {
        if (dative >= 0) take([dative], true);
        else { const k = t.findIndex((_, i) => free(i)); if (k >= 0) { const r = run(k); take(nums.length && r[r.length - 1] < nums[0].at ? r.slice(0, 2) : r.slice(0, 1)); } }
      } else {
        const to = after("to").length ? after("to") : after("from"), verb = where >= 0 ? where : t.length;
        // "I owe Dawit", "gave Dawit 200" | "Dawit owes me", "Dawit took"
        const next = t.findIndex((x, i) => i > verb && !x.used), before = run(verb - 1, -1);
        if (to.length) take(to); else if (kind !== "borrow" && before.length) take(before.slice(0, 3)); else if (next >= 0 && free(next)) take(run(next).slice(0, 2)); else if (before.length) take(before);
      }
    } else if (!ge && kind === "in" && after("to").length) take(after("to"));
    else if (!ge && kind === "out" && after("from").length) take(after("from"));
    else if (ge && dative >= 0 && ((kind === "in" && t[dative].f[0] === "ለ") || (rule !== "paid" && kind === "out" && t[dative].f[0] === "ከ") || (rule === "got" && t[dative].f[0] === "ከ"))) take([dative], true);
  }
  // paying "for transport": the thing, without its "for"
  const rest = t.map((x, k) => ({ ...x, k })).filter((x) => !x.used && !FILLER.has(x.f));
  const what = rest.map((x) => (kind === "out" && x.k === dative && /^ለ/.test(x.f) ? x.s.slice(1) : x.s)).join(" ");
  return { kind, sure: !!rule || credit, amount, what: cap(bare(what)), qty, who: cap(known(bare(who), people)), ...(yesterday ? { yesterday } : {}) };
}

/** Several things said in one go: "sold coffee for 900, bought sugar for 300 and Dawit paid 100". */
export function sentences(text: string): string[] {
  const has = (s: string) => { const f = fold(s).replace(/\s+/g, " "); VERB.lastIndex = 0; return /\d/.test(s) || f.split(" ").some((w) => (UNIT.has(w) && !/^an?$/.test(w)) || SCALE.has(w) || UNIT.has(w.slice(1))) ? VERB.test(" " + f + " ") : false; };
  const out: string[] = [];
  const bits = text.split(/(?<!\d)[.,](?=\s|$)|(?<=\d)[.,](?=\s|$)|[።፣፤;\n!?]+|\s(?:and then|and|then|እና|ከዚያ)\s/u).map((s) => s.trim()).filter(Boolean);
  // a piece that says nothing whole by itself belongs to the one before it
  for (const b of bits) if (out.length && !(has(b) && has(out[out.length - 1]))) out[out.length - 1] += " " + b; else out.push(b);
  // Amharic puts the verb last: a new sentence begins behind it
  return out.flatMap((s) => {
    if (!/[\u1200-\u137f]/.test(s)) return [s];
    const w = s.split(/\s+/), r: string[] = []; let cur: string[] = [];
    w.forEach((x) => { cur.push(x); VERB.lastIndex = 0; if (VERB.test(" " + fold(x) + " ") && has(cur.join(" "))) { r.push(cur.join(" ")); cur = []; } });
    if (cur.length) { if (r.length && !has(cur.join(" "))) r[r.length - 1] += " " + cur.join(" "); else r.push(cur.join(" ")); }
    return r;
  });
}

// ---- adding up
export const sign: Record<MoneyKind, number> = { in: 1, back: 1, out: -1, repay: -1, lend: 0, borrow: 0 };
const DEBT: Record<MoneyKind, number> = { lend: 1, back: -1, borrow: -1, repay: 1, in: 0, out: 0 };
/** What came in and went out. Goods on credit count when they are paid. */
export function total(list: Deal[]) {
  let came = 0, went = 0;
  for (const d of list) if (sign[d.kind] > 0) came += d.amount; else if (sign[d.kind] < 0) went += d.amount;
  return { came, went, left: came - went };
}
export const debt = (list: Deal[]) => Math.round(list.reduce((a, d) => a + DEBT[d.kind] * d.amount, 0) * 100) / 100;
/** Everyone, with what is open between us: more than nothing is owed to me. */
export function balances(list: Deal[]): { who: string; owes: number; last: number }[] {
  const m = new Map<string, { who: string; list: Deal[] }>();
  for (const d of list) if (d.who) { const k = fold(d.who).trim(), x = m.get(k) ?? { who: d.who, list: [] }; x.list.push(d); m.set(k, x); }
  return [...m.values()].map((x) => ({ who: x.who, owes: debt(x.list), last: Math.max(...x.list.map((d) => d.at)) })).sort((a, b) => Math.abs(b.owes) - Math.abs(a.owes) || b.last - a.last);
}
export const sameWho = (a: string, b: string) => fold(a).trim() === fold(b).trim();
