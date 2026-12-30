import { foldLetters as F, fold, keySentences } from "./amharic";
import { letterDate, type LetterLang } from "./letters";

const any = (s: string) => new RegExp(F(s), "u");
const DECIDED = any("ወስነናል|ተወስኗል|ተወሰነ|ወሰንን|ተስማምተናል|ተስማማን|ጸድቋል|አጽድቀናል|\\b(?:we|was|were|is|has been|have) (?:have |has |all )?(?:decided|agreed|approved)\\b|\\bdecision\\b");
const TODO = any("አለበት|አለባት|አለባቸው|አለብን|አለብህ|አለብሽ|አለብኝ|ሃላፊነት|ኃላፊነት|ያዘጋጃል|ታዘጋጃለች|ያዘጋጃሉ|ይልካል|ትልካለች|\\b(?:will|must|has to|have to|needs to|should|responsible for|is going to)\\b");
/** What was decided and what is to be done, in the words it was said with. A person looks it over before it is kept. */
export function findings(sentences: string[]): { topics: string[]; decided: string[]; todo: string[] } {
  const f = sentences.map(fold), decided = sentences.filter((_, i) => DECIDED.test(f[i])), todo = sentences.filter((_, i) => TODO.test(f[i]) && !DECIDED.test(f[i]));
  return { topics: keySentences(sentences, 5).map((k) => sentences[k]).filter((s) => !decided.includes(s) && !todo.includes(s)), decided: decided.slice(0, 12), todo: todo.slice(0, 12) };
}

export interface Minutes { title: string; day: string; place: string; present: string; topics: string; decided: string; todo: string; next: string }
export function minutes(v: Minutes, l: LetterLang): string {
  const am = l === "am", rows = (s: string, by: RegExp = /\n/) => s.split(by).map((x) => x.trim()).filter(Boolean), date = (s: string) => letterDate(new Date(s + "T12:00"), l);
  const part = (name: string, list: string[], lead = "- ") => (list.length ? [`## ${name}`, list.map((x) => lead + x).join("\n")] : []);
  return [`# ${am ? "ቃለ ጉባኤ" : "Minutes"}${v.title ? (am ? "፦ " : ": ") + v.title : ""}`, `**${am ? "ቀን፦" : "Date:"}** ${date(v.day)}${v.place ? `\n**${am ? "ቦታ፦" : "Place:"}** ${v.place}` : ""}`,
    ...part(am ? "የተገኙ" : "Present", rows(v.present, /[\n,፣]/)), ...part(am ? "የተወያየንባቸው" : "Talked about", rows(v.topics)), ...part(am ? "ውሳኔዎች" : "Decided", rows(v.decided)),
    ...part(am ? "ማን ምን ይሠራል" : "Who does what", rows(v.todo), "- [ ] "), ...(v.next ? [`## ${am ? "ቀጣይ ስብሰባ" : "Next meeting"}`, date(v.next)] : [])].join("\n\n");
}
