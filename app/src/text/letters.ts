/** Letters as offices in Ethiopia expect them, from a few answers. In Amharic or English: the words of the letter, not of the app. */
export type LetterLang = "am" | "en";
type Two = Record<LetterLang, string>;
export type Me = { name?: string; phone?: string; city?: string };
export interface LetterField { id: string; type: "text" | "date" | "long"; name: Two; /** Kept for the next letter. */ me?: keyof Me; must?: boolean }
export interface Letter { id: string; icon: string; tone: "dictate" | "record" | "file" | "forms" | "captions"; name: Two; fields: LetterField[]; make: (v: Record<string, string>, l: LetterLang) => string }
const f = (id: string, am: string, en: string, o: Partial<LetterField> = {}): LetterField => ({ id, type: "text", name: { am, en }, ...o });
const NAME = f("name", "የእርስዎ ሙሉ ስም", "Your full name", { me: "name", must: true }), PHONE = f("phone", "ስልክ ቁጥርዎ", "Your phone number", { me: "phone" }), CITY = f("city", "ከተማ", "Town", { me: "city" });
const TO = f("to", "ለማን? (መሥሪያ ቤት ወይም ሰው)", "To whom? (office or person)", { must: true });

/** A date as it stands in a letter. */
export function letterDate(d: Date, l: LetterLang): string {
  if (l === "en") return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const p = new Intl.DateTimeFormat("am-ET-u-ca-ethiopic", { day: "numeric", month: "long", year: "numeric" }).formatToParts(d), get = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  return `${get("month")} ${get("day")} ቀን ${get("year")} ዓ.ም.`;
}
const dateOf = (s: string, l: LetterLang) => (s ? letterDate(new Date(s + "T12:00"), l) : "");
const end = (s: string, l: LetterLang) => { const x = s.trim().replace(/^./, (c) => c.toUpperCase()); return !x || /[.።!?]$/.test(x) ? x : x + (l === "am" ? "።" : "."); };
const lines = (...x: (string | false | undefined)[]) => x.filter(Boolean).join("\n\n");
const head = (v: Record<string, string>, l: LetterLang, about: Two) => l === "am"
  ? lines(`ቀን፦ ${letterDate(new Date(), l)}`, `**ለ${v.to}**${v.city ? "\n" + v.city : ""}`, `**ጉዳዩ፦ ${about.am}**`) : lines(letterDate(new Date(), l), `**To: ${v.to}**${v.city ? "\n" + v.city : ""}`, `**Subject: ${about.en}**`);
const foot = (v: Record<string, string>, l: LetterLang) => (l === "am" ? "ከሰላምታ ጋር\n" : "Yours faithfully,\n") + `**${v.name}**${v.phone ? `\n${l === "am" ? "ስልክ፦" : "Phone:"} ${v.phone}` : ""}`;

export const LETTERS: Letter[] = [
  { id: "job", icon: "bag", tone: "dictate", name: { am: "የሥራ ማመልከቻ", en: "Job application" },
    fields: [NAME, TO, f("job", "የሥራ መደብ", "Position", { must: true }), f("about", "ትምህርትዎና ልምድዎ", "Your education and experience", { type: "long" }), PHONE, CITY],
    make: (v, l) => lines(head(v, l, { am: "የሥራ ማመልከቻ ስለማቅረብ", en: `Application for the position of ${v.job}` }),
      l === "am" ? `ከላይ በርዕሱ እንደተገለጸው በመሥሪያ ቤትዎ ባለው የሥራ መደብ (${v.job}) ተቀጥሬ ለመሥራት ማመልከቻዬን በአክብሮት አቀርባለሁ።` : `I respectfully apply for the position of ${v.job} in your organisation.`, end(v.about ?? "", l),
      l === "am" ? "አስፈላጊ ማስረጃዎችን ከዚህ ማመልከቻ ጋር አያይዤ ያቀረብኩ ሲሆን፣ ዕድሉ እንዲሰጠኝ በትህትና እጠይቃለሁ።" : "The supporting documents are attached. I would be grateful for the opportunity to be considered.", foot(v, l)) },
  { id: "leave", icon: "home", tone: "file", name: { am: "የፈቃድ ጥያቄ", en: "Leave request" },
    fields: [NAME, TO, f("from", "ከ", "From", { type: "date", must: true }), f("till", "እስከ", "Until", { type: "date" }), f("why", "ምክንያቱ", "Reason", { type: "long" }), PHONE],
    make: (v, l) => lines(head({ ...v, city: "" }, l, { am: "የፈቃድ ጥያቄ ስለማቅረብ", en: "Request for leave" }),
      l === "am" ? `${v.till ? `ከ${dateOf(v.from, l)} እስከ ${dateOf(v.till, l)} ድረስ` : `በ${dateOf(v.from, l)}`} ፈቃድ እንዲሰጠኝ በአክብሮት እጠይቃለሁ።` : `I respectfully ask for leave ${v.till ? `from ${dateOf(v.from, l)} until ${dateOf(v.till, l)}` : `on ${dateOf(v.from, l)}`}.`,
      v.why && (l === "am" ? "ምክንያቱም፦ " : "Reason: ") + end(v.why, l), l === "am" ? "ስለሚደረግልኝ ትብብር በቅድሚያ አመሰግናለሁ።" : "Thank you in advance for your understanding.", foot(v, l)) },
  { id: "complaint", icon: "flag", tone: "record", name: { am: "አቤቱታ", en: "Complaint" },
    fields: [NAME, TO, f("about", "ስለ ምን?", "About what?", { must: true }), f("what", "ምን ሆነ?", "What happened?", { type: "long", must: true }), f("want", "ምን እንዲደረግ ይፈልጋሉ?", "What should be done?", { type: "long" }), PHONE, CITY],
    make: (v, l) => lines(head(v, l, { am: `${v.about} በሚመለከት አቤቱታ ስለማቅረብ`, en: `Complaint about ${v.about}` }), l === "am" ? "ከላይ በተጠቀሰው ጉዳይ ላይ አቤቱታዬን እንደሚከተለው በአክብሮት አቀርባለሁ።" : "I respectfully submit the following complaint.", end(v.what, l), end(v.want ?? "", l),
      l === "am" ? "ጉዳዩ ታይቶ አስፈላጊው መፍትሔ እንዲሰጠኝ በትህትና እጠይቃለሁ።" : "I kindly ask you to look into the matter and to find a solution.", foot(v, l)) },
  { id: "support", icon: "file", tone: "captions", name: { am: "የድጋፍ ደብዳቤ ጥያቄ", en: "Request for a support letter" },
    fields: [NAME, TO, f("for", "ደብዳቤው ለማን ይጻፍ?", "To whom should it be written?"), f("why", "ለምን ያስፈልጋል?", "What is it needed for?", { type: "long", must: true }), PHONE, CITY],
    make: (v, l) => lines(head(v, l, { am: "የድጋፍ ደብዳቤ እንዲጻፍልኝ ስለመጠየቅ", en: "Request for a letter of support" }),
      l === "am" ? `${v.for ? `ለ${v.for} ` : ""}የድጋፍ ደብዳቤ እንዲጻፍልኝ በአክብሮት እጠይቃለሁ።` : `I respectfully ask for a letter of support${v.for ? ` addressed to ${v.for}` : ""}.`, (l === "am" ? "የሚያስፈልገውም፦ " : "It is needed for the following: ") + end(v.why, l),
      l === "am" ? "ስለሚደረግልኝ ትብብር በቅድሚያ አመሰግናለሁ።" : "Thank you in advance for your help.", foot(v, l)) },
  { id: "invite", icon: "heart", tone: "forms", name: { am: "ጥሪ", en: "Invitation" },
    fields: [f("to", "ለማን?", "For whom?"), f("event", "የምን ዝግጅት?", "What is the occasion?", { must: true }), f("day", "ቀን", "Day", { type: "date", must: true }), f("hour", "ሰዓት", "Hour"), f("place", "ቦታ", "Place", { must: true }), { ...NAME, name: { am: "ጋባዡ", en: "Who invites" } }, PHONE],
    make: (v, l) => lines(`# ${l === "am" ? "የጥሪ ደብዳቤ" : "Invitation"}`, v.to && (l === "am" ? `ለ${v.to}` : `Dear ${v.to},`), l === "am" ? `በ${v.event} ላይ እንዲገኙልን በታላቅ አክብሮት ጋብዘንዎታል።` : `You are warmly invited to ${v.event}.`,
      `- **${l === "am" ? "ቀን" : "Day"}:** ${dateOf(v.day, l)}${v.hour ? `\n- **${l === "am" ? "ሰዓት" : "Hour"}:** ${v.hour}` : ""}\n- **${l === "am" ? "ቦታ" : "Place"}:** ${v.place}`, l === "am" ? "መገኘትዎ ደስታችንን ሙሉ ያደርገዋል!" : "Your presence will complete our joy!", `**${v.name}**${v.phone ? `\n${v.phone}` : ""}`) },
];
