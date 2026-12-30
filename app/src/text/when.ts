/**
 * "Remind me tomorrow at 3 to call Almaz", "ነገ ጠዋት በሦስት ሰዓት ለአልማዝ እንድደውል አስታውሰኝ": when, and what.
 * Amharic hours are counted from sunrise (three in the morning is 9:00), and dates are those of the Ethiopian calendar.
 */
import { foldLetters as F, fold } from "./amharic";

export type Repeat = "" | "daily" | "weekly";
export interface When { at: number; repeat: Repeat; /** What is left: the thing to do. */ s: string; /** "Remind me" was said. */ asked: boolean }
type Part = "morning" | "afternoon" | "evening" | "night";

// ---- the Ethiopian calendar: twelve months of 30 days, and the 5 or 6 days of Pagume
const EPOCH = 1724221; // Julian day of 1 Meskerem 1
const jdn = (d: Date) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5) + 2440588;
export function toEthiopian(d: Date): [year: number, month: number, day: number] {
  const n = jdn(d) - EPOCH, four = Math.floor(n / 1461), r = n % 1461, y = r > 1095 ? 3 : Math.min(2, Math.floor(r / 365)), k = r - y * 365 - (y > 2 ? 1 : 0); // the third of four has 366 days
  return [four * 4 + y + 1, Math.floor(k / 30) + 1, (k % 30) + 1];
}
export function fromEthiopian(y: number, m: number, d: number): Date {
  const u = new Date((EPOCH + 365 * (y - 1) + Math.floor(y / 4) + 30 * (m - 1) + d - 1 - 2440588) * 864e5);
  return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate());
}

// ---- words
const AM1 = ["አንድ", "ሁለት", "ሦስት", "አራት", "አምስት", "ስድስት", "ሰባት", "ስምንት", "ዘጠኝ"], EN1 = "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const NUM = new Map<string, number>();
const num = (s: string, n: number) => NUM.set(F(s), n);
AM1.forEach((w, i) => { num(w, i + 1); num("አስራ " + w, 11 + i); num("አስራ" + w, 11 + i); });
num("አስር", 10);
[["ሃያ"], ["ሰላሳ"], ["አርባ"], ["ሃምሳ", "አምሳ"]].forEach((l, k) => l.forEach((w) => { num(w, 20 + 10 * k); AM1.forEach((u, i) => num(w + " " + u, 21 + 10 * k + i)); }));
EN1.forEach((w, i) => num(w, i + 1));
["twenty", "thirty", "forty", "fifty"].forEach((w, k) => { num(w, 20 + 10 * k); EN1.slice(0, 9).forEach((u, i) => num(w + " " + u, 21 + 10 * k + i)); });
const N = `(\\d{1,2}|${[...NUM.keys()].sort((a, b) => b.length - a.length).join("|")})`;
const value = (s: string) => (/^\d/.test(s) ? +s : NUM.get(s) ?? NaN);

const DAYS = [["እሁድ", "sunday"], ["ሰኞ", "monday"], ["ማክሰኞ", "tuesday"], ["ረቡዕ|ሮብ", "wednesday"], ["ሐሙስ", "thursday"], ["አርብ", "friday"], ["ቅዳሜ", "saturday"]].map(([a, e]) => F(a) + "|" + e);
const DAY = DAYS.join("|"), dayOf = (s: string) => DAYS.findIndex((d) => d.split("|").includes(s));
const ET = ["መስከረም|meskerem", "ጥቅምት|tikimt|tikemt", "ህዳር|ኅዳር|hidar", "ታህሳስ|ታኅሣሥ|tahsas", "ጥር|tir", "የካቲት|yekatit", "መጋቢት|megabit", "ሚያዝያ|ሚያዚያ|miyazya|miazia", "ግንቦት|ginbot", "ሰኔ|sene", "ሐምሌ|hamle", "ነሐሴ|nehase", "ጳጉሜ|ጳጉሜን|ጷግሜ|pagume"].map(F);
const EN = "january|february|march|april|may|june|july|august|september|october|november|december".split("|");
const LATER = F("በ(?:ኋ|ኃ|ሁዋ|ሗ)ላ"), HOUR = F("ሰዓት");
const re = (s: string) => new RegExp(`(?<![\\p{L}\\p{N}:])(?:${s})(?![\\p{L}\\p{N}:])`, "u");

/** Someone asks to be reminded. */
const ASKS = F("(?:እባክህ |እባክሽ |እባክዎ )?(?:አስታውሰኝ|አስታውሺኝ|አስታውሱኝ|አስታዉሰኝ|አስታውስኝ|አስታውሽኝ|እንዳልረሳ|አስታዋሽ)") + "|(?:please )?(?:remind me|don t let me forget|set a reminder|reminder)", ASK = re(ASKS);
export const asksToRemind = (s: string) => ASK.test(fold(s));

/** `clock`: hours said in English without "am" or "pm" are Ethiopian ones too. */
export function parseWhen(text: string, now = new Date(), clock = false): When | null {
  const raw = [...text];
  let f = [...fold(text)].map((c, i) => (/[:፡]/.test(raw[i]) && /\d/.test(raw[i - 1] ?? "") && /\d/.test(raw[i + 1] ?? "") ? ":" : c)).join("");
  if (f.length !== raw.length) return null;
  /** Finds it, and takes it out of the text. */
  const eat = (s: string): RegExpMatchArray | null => {
    const m = f.match(re(s));
    if (!m) return null;
    const at = m.index!, to = at + m[0].length;
    f = f.slice(0, at) + "\u0001".repeat(m[0].length) + f.slice(to);
    for (let i = at; i < to; i++) raw[i] = "\u0001";
    return m;
  };
  const asked = !!eat(ASKS);
  let repeat: Repeat = "", m: RegExpMatchArray | null, found = false, part: Part | undefined, week = -1;
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  /** Which day was said: none, today, or a certain other one. */
  let said: "" | "today" | "day" | "date" | "week" = "", dated: ((later: number) => Date) | undefined;

  if (eat(F("በየቀኑ|በየእለቱ|በየዕለቱ") + "|every ?day|each day|daily")) { repeat = "daily"; found = true; }
  else if ((m = eat(`(?:${F("በየ")}|every |each )(${DAY})(?:${F("ው|ዉ|ኑ|ዱ|ቡ|ሱ")})?s?`)) || (m = eat(`(?:on )?(${DAY.split("|").filter((d) => /[a-z]/.test(d)).join("|")})s`))) { repeat = "weekly"; week = dayOf(m[1]); found = true; }
  else if ((m = eat(F("በየ(ሰኞው|ማክሰኞው|ረቡዑ|ሐሙሱ|አርቡ|ቅዳሜው|እሁዱ)")))) { repeat = "weekly"; week = [1, 2, 3, 4, 5, 6, 0][F("ሰኞው ማክሰኞው ረቡዑ ሐሙሱ አርቡ ቅዳሜው እሁዱ").split(" ").indexOf(m[1])]; found = true; }
  else if (eat(F("በየሳምንቱ") + "|every week|weekly")) { repeat = "weekly"; found = true; }
  else if ((m = f.match(re(F("በየ(ጠዋቱ|ማታው|ምሽቱ)"))))) { part = m[1] === F("ጠዋቱ") ? "morning" : "evening"; eat(F("በየ(?:ጠዋቱ|ማታው|ምሽቱ)")); repeat = "daily"; found = true; }
  else if (/(?<!\p{L})every (morning|afternoon|evening|night)/u.test(f)) { eat("every"); repeat = "daily"; found = true; }

  // after so long
  const unit = (s: string) => (new RegExp(F("ደቂቃ") + "|min").test(s) ? 1 : new RegExp(HOUR + "|hour").test(s) ? 60 : new RegExp(F("ሳምንት") + "|week").test(s) ? 10080 : 1440);
  let mins = 0;
  if ((m = eat(F(`ከ ?(${N}|ግማሽ|ሩብ) (ደቂቃ|ሰዓት|ቀን|ሳምንት)(?:ዎች|ት|ታት|ኖች)?( ተኩል)? `) + LATER))) { const n = m[1] === F("ግማሽ") ? 0.5 : m[1] === F("ሩብ") ? 0.25 : value(m[1]); mins = (n + (m[4] ? 0.5 : 0)) * unit(m[3]); }
  else if ((m = eat(`(?:in|after) (?:half an hour|(${N}|an?) (minute|min|hour|day|week)s?( and a half)?)`))) mins = m[1] ? ((/^an?$/.test(m[1]) ? 1 : value(m[1])) + (m[4] ? 0.5 : 0)) * unit(m[3]) : 30;
  if (mins) {
    found = true;
    if (mins < 1440) return done(now.getTime() + Math.round(mins) * 60000);
    day.setDate(day.getDate() + Math.round(mins / 1440)); said = "day";
  }

  // which day
  const month = (list: string[], s: string) => list.findIndex((x) => x.split("|").includes(s));
  if (!said && ((m = eat(`(?:${F("በ|ለ")})?(${ET.join("|")}) ${N}(?: ${F("ቀን")})?`)) || ((m = eat(`${N}(?:th|st|nd|rd)? (?:of )?(${ET.join("|")})`)) && (m = [m[0], m[2], m[1]] as unknown as RegExpMatchArray)))) {
    const k = month(ET, m[1]), n = value(m[2]);
    if (n >= 1 && n <= 30) { dated = (later) => fromEthiopian(toEthiopian(now)[0] + later, k + 1, n); said = "date"; }
  } else if (!said && ((m = eat(`(?:on |by )?(${EN.join("|")}) ${N}(?:th|st|nd|rd)?`)) || ((m = eat(`(?:on |by )?(?:the )?${N}(?:th|st|nd|rd)? (?:of )?(${EN.join("|")})`)) && (m = [m[0], m[2], m[1]] as unknown as RegExpMatchArray)))) {
    const k = EN.indexOf(m[1]), n = value(m[2]);
    if (n >= 1 && n <= 31) { dated = (later) => new Date(now.getFullYear() + later, k, n); said = "date"; }
  } else if (!said && eat(F("ከነገ (?:ወዲያ|በስቲያ|ወድያ)|ከነገወዲያ") + "|(?:the )?day after tomorrow")) { day.setDate(day.getDate() + 2); said = "day"; }
  else if (!said && eat(F("(?:ለ|በ)?ነገ") + "|tomorrow")) { day.setDate(day.getDate() + 1); said = "day"; }
  else if (!said && eat(F("(?:ለ|በ)?ዛሬ") + "|today")) said = "today";
  else if (!said && (m = eat(`(?:${F("በሚቀጥለው |የሚቀጥለው |በመጪው |የፊታችን ")}|(?:on |by )?(?:next |this )?)?(?:${F("በ|ለ")})?(${DAY})(?:${F("ን|ም|ለት|እለት")})?`))) { week = dayOf(m[1]); said = "week"; }
  else if (!said && eat(F("(?:በ|የ|ለ)?ሚቀጥለው ሳምንት|በሚመጣው ሳምንት") + "|next week")) { day.setDate(day.getDate() + 7); said = "day"; }
  if (week >= 0) { day.setDate(day.getDate() + ((week - day.getDay() + 7) % 7)); said = "week"; }
  if (dated) { const d = dated(0); if (+d < +day) said = "date"; day.setTime(+(+d < +day ? dated(1) : d)); }
  if (said) found = true;

  // the hour
  let h = -1, min = 0, ethiopian = false, half = "";
  const pre = F("(?:በ|ከ|ለ)? ?");
  if ((m = eat(`${F("ለ ?")}${N}(?: ${HOUR})? (?:${F("ሩብ")}|${N}(?: ${F("ደቂቃ")})?) ${F("ጉዳይ")}(?: ${F("ሲሆን|ላይ")})?`))) { h = value(m[1]); min = -(m[2] ? value(m[2]) : 15); ethiopian = true; }
  else if ((m = eat(`${pre}${N}(?::(\\d\\d))? ?${HOUR}(?: (${F("ተኩል")})| ${F("ከ ?")}(${F("ሩብ")}|${N})(?: ${F("ደቂቃ")})?(?! ?${LATER}))?(?: ${F("ላይ|ሲሆን")})?`))) {
    h = value(m[1]); min = m[2] ? +m[2] : m[3] ? 30 : m[4] ? (m[4] === F("ሩብ") ? 15 : value(m[4])) : 0; ethiopian = true;
  } else if ((m = eat(`(?:at |by )?(half|quarter|${N}(?: minutes?)?) (past|to) ${N}(?: ?([ap]) ?m)?`))) {
    const k = m[1] === "half" ? 30 : m[1] === "quarter" ? 15 : value(m[2]);
    h = value(m[4]); min = m[3] === "past" ? k : -k; half = (m[5] ?? ""); ethiopian = clock && !half;
  } else if ((m = eat(`(?:at |by |${F("በ|ከ")})?${N}:(\\d\\d)(?: ?([ap]) ?m)?`)) || (m = eat(`(?:at |by )?${N}()? ?([ap]) ?m`)) || (m = eat(`(?:at |by )?${N} o ?clock`)) || (m = eat(`(?:at|by) ${N}(?: (\\d\\d|thirty|fifteen|forty five|twenty|ten))?`))) {
    h = value(m[1]); min = m[2] ? value(m[2]) : 0; half = (m[3] ?? ""); ethiopian = !half && (clock || /[\u1200-\u137f]/.test(m[0]));
  } else if (eat(F("(?:በ)?እኩለ ቀን(?: ላይ)?") + "|(?:at )?noon")) h = 12;
  else if (eat(F("(?:በ)?እኩለ ሌሊት(?: ላይ)?") + "|(?:at )?midnight")) { h = 0; half = "a"; if (said !== "date") day.setDate(day.getDate() + 1); }
  const exact = h >= 0 && h <= 24;
  if (h > 24) h = -1;

  if (eat(F("(?:በ|ከ|ለ)?(?:ጠዋት|ጧት|ጥዋት|ጠዋቱ|ጧቱ|ጥዋቱ|ማለዳ|ማለዳው|ረፋድ|ረፋዱ)(?: ላይ)?") + "|(?:in the |this )?morning")) part = "morning";
  else if (eat(F("ከሰዓት ") + LATER + F("|ከሰዓት|ከቀኑ|ከ ቀኑ|ቀን ላይ") + "|(?:in the |this )?afternoon")) part = "afternoon";
  else if (eat(F("(?:በ|ከ|ለ)?(?:ማታ|ምሽት|ምሽቱ|ማታው|ምሽቱን)(?: ላይ)?") + "|(?:in the |this )?evening")) part = "evening";
  else if (eat(F("(?:በ|ከ|ለ)?(?:ሌሊት|ሌሊቱ|ለሊት|ለሊቱ)(?: ላይ)?") + "|(?:at |in the )?night|tonight")) { part = part ?? (/tonight/.test(text.toLowerCase()) ? "evening" : "night"); if (!said) said = part === "evening" ? "today" : ""; }
  if (part || exact) found = true;
  if (!found) return null;

  // to the 24 hours of the phone
  let free = false; // neither morning nor evening was said: the other half of the day will do as well
  if (!exact) h = part ? { morning: 8, afternoon: 14, evening: 19, night: 21 }[part] : said === "today" ? Math.max(18, now.getHours() + 1) : 9;
  else if (h > 12 || h === 0 || (h === 12 && !m)) { /* already so */ }
  else if (half) h = (h % 12) + (half === "p" ? 12 : 0);
  else if (ethiopian) {
    if (part === "morning") h = h <= 6 ? h + 6 : h - 6;
    else if (part === "afternoon") h = h >= 6 ? h + 6 : h + 12;
    else if (part === "evening") h = h <= 6 ? h + 18 : h === 12 ? 18 : h + 6;
    else if (part === "night") h = h >= 6 ? h - 6 : h + 18;
    else { free = true; h += 6; }
  } else if (part) h = part === "morning" ? h % 12 : part === "night" && (h < 5 || h === 12) ? (h % 12) + 24 : (h % 12) + 12;
  else { free = true; if (h < 7) h += 12; }

  const at = (d = 0, plus = 0) => new Date(day.getFullYear(), day.getMonth(), day.getDate() + d, h + plus, min).getTime();
  let when = at();
  if (when <= now.getTime()) {
    if (free && !repeat && at(0, 12) > now.getTime() && said !== "date") when = at(0, 12);
    else when = at(week >= 0 ? 7 : 1);
    for (let k = 2; when <= now.getTime() && k < 400; k++) when = at(k);
  }
  return done(when);

  function done(at: number): When {
    const s = raw.join("").replace(/\u0001+/g, " ").replace(/\s+/g, " ").replace(/\s+([።፣፤.,?!])/g, "$1").replace(/^[\s,፣.።፤-]+|[\s,፣.።፤-]+$/g, "")
      .replace(/^(?:to|that|about|and|for)\s+/i, "").replace(/\s+(?:on|at|by|in|to|the)$/i, "").trim();
    return { at: Math.floor(at / 60000) * 60000, repeat, s: s.replace(/^./, (c) => c.toUpperCase()), asked };
  }
}

// ---- in the text of a task: "⏰ 2026-12-31 09:00 daily"
export const BELL = /\s*⏰\s?(\d{4}-\d\d-\d\d \d\d:\d\d)(?: (daily|weekly))?/;
const two = (n: number) => String(n).padStart(2, "0");
export const stamp = (at: number, repeat: Repeat = "") => { const d = new Date(at); return `⏰ ${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}${repeat ? " " + repeat : ""}`; };
export const readStamp = (s: string) => { const [d, t] = s.split(" "), [y, m, k] = d.split("-").map(Number), [h, n] = t.split(":").map(Number); return new Date(y, m - 1, k, h, n).getTime(); };
export function bellOf(s: string): { at: number; repeat: Repeat } | null {
  const m = s.match(BELL), at = m ? readStamp(m[1]) : NaN;
  return m && at > 0 ? { at, repeat: (m[2] ?? "") as Repeat } : null;
}
/** The next time of something that repeats. */
export function following(at: number, repeat: Repeat, now = Date.now()): number {
  const d = new Date(at);
  if (repeat) do d.setDate(d.getDate() + (repeat === "daily" ? 1 : 7)); while (d.getTime() <= now);
  return d.getTime();
}

const esc = (s: string) => s.replace(/[\\;,]/g, "\\$&").replace(/\n/g, "\\n");
/** For the calendar of a phone or computer, which rings even when this app is closed. */
export function ics(s: string, at: number, repeat: Repeat): string {
  const f = (n: number) => new Date(n).toISOString().replace(/[-:]|\.\d+/g, "");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Dimts//EN", "BEGIN:VEVENT", `UID:${at}-${s.length}@dimts`, `DTSTAMP:${f(Date.now())}`, `DTSTART:${f(at)}`, `DTEND:${f(at + 15 * 60000)}`, ...(repeat ? [`RRULE:FREQ=${repeat.toUpperCase()}`] : []),
    `SUMMARY:${esc(s)}`, "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(s)}`, "TRIGGER:PT0S", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n") + "\r\n";
}
