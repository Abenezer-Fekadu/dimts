import { describe, expect, it } from "vitest";
import { asksToRemind, bellOf, following, fromEthiopian, ics, parseWhen, stamp, toEthiopian } from "../src/text/when";
import { apply, corrections, learn } from "../src/text/learn";

// a Wednesday, 10:20 in the morning: 21 Tahsas 2019
const now = new Date(2026, 11, 30, 10, 20), at = (s: string, clock = false) => { const w = parseWhen(s, now, clock); return w && [stamp(w.at, w.repeat).slice(2), w.s]; };
describe("Ethiopian calendar", () => {
  it("both ways", () => {
    expect(toEthiopian(now)).toEqual([2019, 4, 21]);
    expect(toEthiopian(new Date(2023, 8, 12))).toEqual([2016, 1, 1]);
    expect(toEthiopian(new Date(2023, 8, 11))).toEqual([2015, 13, 6]);
    for (let k = 0; k < 3000; k += 7) { const d = new Date(2020, 0, 1 + k); expect(+fromEthiopian(...toEthiopian(d))).toBe(+d); }
  });
});
describe("when", () => {
  it.each([
    ["Remind me tomorrow at 3 to call Almaz", "2026-12-31 15:00", "Call Almaz"],
    ["remind me to call Almaz tomorrow at 9:30 am.", "2026-12-31 09:30", "Call Almaz"],
    ["Remind me in 20 minutes to check the coffee", "2026-12-30 10:40", "Check the coffee"],
    ["in an hour and a half", "2026-12-30 11:50", ""],
    ["Pay the rent on Friday at half past two", "2027-01-01 14:30", "Pay the rent"],
    ["Meeting at quarter to eleven", "2026-12-30 10:45", "Meeting"],
    ["Take the medicine every day at 8 pm", "2026-12-30 20:00 daily", "Take the medicine"],
    ["Church every Sunday morning at 7", "2027-01-03 07:00 weekly", "Church"],
    ["Send the report on January 5th", "2027-01-05 09:00", "Send the report"],
    ["Call mother tonight", "2026-12-30 19:00", "Call mother"],
    ["Call the bank at 9", "2026-12-30 21:00", "Call the bank"],
    ["Wednesday at 9 am go to the market", "2027-01-06 09:00", "Go to the market"],
  ])("%s", (s, t, what) => { expect(at(s)).toEqual([t, what]); });
  it.each([
    ["ነገ ጠዋት በሦስት ሰዓት ለአልማዝ እንድደውል አስታውሰኝ።", "2026-12-31 09:00", "ለአልማዝ እንድደውል"],
    ["ነገ ከጠዋቱ 3:30 ሰዓት ስብሰባ", "2026-12-31 09:30", "ስብሰባ"],
    ["ነገ ከሰዓት በኋላ በዘጠኝ ሰዓት ተኩል ባንክ መሄድ", "2026-12-31 15:30", "ባንክ መሄድ"],
    ["ዛሬ ማታ ሁለት ሰዓት ላይ መድኃኒት መውሰድ", "2026-12-30 20:00", "መድኃኒት መውሰድ"],
    ["ከአንድ ሰዓት በኋላ ቡናውን እንዳይ አስታውሰኝ", "2026-12-30 11:20", "ቡናውን እንዳይ"],
    ["ከሃያ አምስት ደቂቃ በኋላ", "2026-12-30 10:45", ""],
    ["በአስራ አንድ ሰዓት ልጆቹን ማምጣት", "2026-12-30 17:00", "ልጆቹን ማምጣት"],
    ["በሦስት ሰዓት መነሳት", "2026-12-30 21:00", "መነሳት"],
    ["ለአራት ሰዓት ሩብ ጉዳይ ነገ ጠዋት ስብሰባ", "2026-12-31 09:45", "ስብሰባ"],
    ["ሰኞ ጠዋት ሁለት ሰዓት ከሩብ ትምህርት ቤት", "2027-01-04 08:15", "ትምህርት ቤት"],
    ["ከነገ ወዲያ ኪራይ መክፈል", "2027-01-01 09:00", "ኪራይ መክፈል"],
    ["በየቀኑ ከምሽቱ 2 ሰዓት መድኃኒት", "2026-12-30 20:00 daily", "መድኃኒት"],
    ["በየሰኞው ጠዋት 2 ሰዓት ስብሰባ", "2027-01-04 08:00 weekly", "ስብሰባ"],
    ["ጥር 11 ጥምቀት", "2027-01-19 09:00", "ጥምቀት"],
    ["በመስከረም አንድ ጠዋት 2 ሰዓት", "2027-09-12 08:00", ""],
    ["ነገ ሌሊት 11 ሰዓት መንገድ", "2026-12-31 05:00", "መንገድ"],
  ])("%s", (s, t, what) => { expect(at(s)).toEqual([t, what]); });
  it("counts English hours the Ethiopian way when that is chosen", () => { expect(at("tomorrow at 3 call Almaz", true)).toEqual(["2026-12-31 09:00", "Call Almaz"]); expect(at("tomorrow at 3 pm call", true)![0]).toBe("2026-12-31 15:00"); });
  it("leaves other things alone", () => { for (const s of ["ቡና መግዛት", "Buy 3 kilos of coffee", "ነገሩን መጨረስ", "Send the report to the office", "ለ3 ሰው ምግብ", "ብዙ ሰዓት ይፈጃል"]) expect(at(s)).toBeNull(); });
  it("knows when a reminder is asked for", () => { expect(asksToRemind("እባክህ ነገ አስታውሰኝ")).toBe(true); expect(asksToRemind("Please remind me")).toBe(true); expect(asksToRemind("I remember")).toBe(false); });
  it("is written into the task and read again", () => {
    const n = +new Date(2027, 0, 4, 8, 5);
    expect(bellOf("x " + stamp(n, "weekly"))).toEqual({ at: n, repeat: "weekly" });
    expect(stamp(following(n, "daily", +new Date(2027, 0, 6, 9)))).toBe("⏰ 2027-01-07 08:05");
    expect(ics("a, b", n, "daily")).toMatch(/SUMMARY:a\\, b[\s\S]*RRULE:FREQ=DAILY|RRULE:FREQ=DAILY[\s\S]*SUMMARY:a\\, b/);
  });
});
describe("learning from corrections", () => {
  it("finds the words heard wrongly", () => {
    expect(corrections("ነገ ከአለማዝ ጋር ወደ ሆሳእና እሄዳለሁ።", "ነገ ከአልማዝ ጋር ወደ ሆሳዕና እሄዳለሁ።")).toEqual([["ከአለማዝ", "ከአልማዝ"], ["ሆሳእና", "ሆሳዕና"]]);
    expect(corrections("The irigation project in Hosana starts", "The irrigation project in Hosaena starts soon")).toEqual([["irigation", "irrigation"], ["Hosana", "Hosaena"]]);
  });
  it("not what was only written anew", () => {
    expect(corrections("We meet tomorrow", "We meet on Friday afternoon")).toEqual([]);
    expect(corrections("we go home", "we went to school")).toEqual([]);
    expect(corrections("same text.", "same text!")).toEqual([]);
  });
  it("and uses them", () => {
    const w = (text: string) => ({ text, start: 0, end: 1 });
    expect(apply([w("ከአለማዝ፣"), w("ጋር")], [["ከአለማዝ", "ከአልማዝ"]]).map((x) => x.text)).toEqual(["ከአልማዝ፣", "ጋር"]);
    expect(learn([["a", "b"], ["c", "d"]], ["b", "a"])).toEqual([["b", "a"], ["c", "d"]]);
  });
});
