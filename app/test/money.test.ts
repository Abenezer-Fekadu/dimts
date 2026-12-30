import { describe, expect, it } from "vitest";
import { balances, sentences, total, understand, type Deal } from "../src/text/money";

const line = (s: string, owes = {}) => { const d = understand(s, owes); return [d.kind, d.amount, d.what, d.qty, d.who].join("|"); };
describe("what was said becomes a line", () => {
  it.each([
    ["sold 3 kilos of coffee 900 birr", "in|900|Coffee|3 kilos|"],
    ["I sold three kilos of coffee for nine hundred birr.", "in|900|Coffee|3 kilos|"],
    ["Sold 3 kilos of coffee, 900 birr", "in|900|Coffee|3 kilos|"],
    ["sold 3 kilos of coffee at 300 birr each", "in|900|Coffee|3 kilos|"],
    ["sold 2 litres of oil 250 birr a litre", "in|500|Oil|2 litres|"],
    ["sold 12 eggs for 180", "in|180|Eggs|12|"],
    ["sold two and a half kilos of sugar for 250", "in|250|Sugar|2.5 kilos|"],
    ["Bought sugar for 500 birr", "out|500|Sugar||"],
    ["I bought ten kilos of onions for one thousand two hundred and fifty birr", "out|1250|Onions|10 kilos|"],
    ["spent 1,200 on transport", "out|1200|Transport||"],
    ["I paid 3000 birr for rent", "out|3000|Rent||"],
    ["Dawit owes me 200", "lend|200|||Dawit"],
    ["Dawit owes 200 birr for sugar", "lend|200|Sugar||Dawit"],
    ["Almaz Bekele took 2 kilos of sugar on credit 300 birr", "lend|300|Sugar|2 kilos|Almaz Bekele"],
    ["sold 5 kilos of teff to Almaz on credit for 600", "lend|600|Teff|5 kilos|Almaz"],
    ["I owe Kebede 1500 birr", "borrow|1500|||Kebede"],
    ["borrowed five hundred birr from Sara", "borrow|500|||Sara"],
    ["Dawit paid 100", "back|100|||Dawit"],
    ["Dawit paid me back 100 birr", "back|100|||Dawit"],
    ["coffee 900 birr", "in|900|Coffee||"],
    ["one fifty birr of tea", "in|150|Tea||"],
  ])("%s", (s, want) => expect(line(s)).toBe(want));
  it.each([
    ["ቡና ሦስት ኪሎ በዘጠኝ መቶ ብር ሸጥኩ", "in|900|ቡና|3 ኪሎ|"],
    ["ሦስት ኪሎ ቡና በ900 ብር ሸጥኩ።", "in|900|ቡና|3 ኪሎ|"],
    ["ሁለት ኪሎ ተኩል ስኳር በሁለት መቶ ሃምሳ ብር ሸጥኩ", "in|250|ስኳር|2.5 ኪሎ|"],
    ["ስኳር በአምስት መቶ ብር ገዛሁ", "out|500|ስኳር||"],
    ["ለትራንስፖርት 200 ብር ከፈልኩ", "out|200|ትራንስፖርት||"],
    ["የቤት ኪራይ ሦስት ሺህ ብር ከፈልኩ", "out|3000|የቤት ኪራይ||"],
    ["ዳዊት ሁለት መቶ ብር አለበት", "lend|200|||ዳዊት"],
    ["ዳዊት 200 ብር ዱቤ ወሰደ", "lend|200|||ዳዊት"],
    ["ዳዊት ሁለት ኪሎ ስኳር በዱቤ ወሰደ ሦስት መቶ ብር", "lend|300|ስኳር|2 ኪሎ|ዳዊት"],
    ["ለአልማዝ አምስት ኪሎ ጤፍ በዱቤ በ600 ብር ሸጥኩ", "lend|600|ጤፍ|5 ኪሎ|አልማዝ"],
    ["ከሳራ አምስት መቶ ብር ተበደርኩ", "borrow|500|||ሳራ"],
    ["ዳዊት መቶ ብር ከፈለ", "back|100|||ዳዊት"],
    ["አንድ ሺህ ሁለት መቶ ብር ሽያጭ", "in|1200|||"],
  ])("%s", (s, want) => expect(line(s)).toBe(want));
  it("knows who is in the notebook", () => {
    expect(line("I paid Kebede 500", { Kebede: -1500 })).toBe("repay|500|||Kebede");
    expect(line("got 100 from Dawit", { Dawit: 200 })).toBe("back|100|||Dawit");
    expect(line("ከዳዊት 100 ብር ተቀበልኩ", { ዳዊት: 200 })).toBe("back|100|||ዳዊት");
    expect(line("ለከበደ 500 ብር ከፈልኩ", { ከበደ: -900 })).toBe("repay|500|||ከበደ");
    expect(line("Davit owes me 50", { Dawit: 200 })).toBe("lend|50|||Dawit");
  });
  it("leaves out what was not said", () => {
    expect(understand("sold coffee").amount).toBe(null);
    expect(understand("sold 3 kilos of coffee").amount).toBe(null);
    expect(understand("hello there").sure).toBe(false);
    expect(understand("sold coffee for 90 yesterday")).toMatchObject({ yesterday: true, what: "Coffee" });
  });
});
describe("several at once", () => {
  it.each([
    ["Sold coffee for 900. Bought sugar for 300.", 2], ["sold coffee for 900, bought sugar for 300 and Dawit paid 100", 3], ["Sold 3 kilos of coffee, 900 birr.", 1], ["sold bread and butter for 90", 1],
    ["ቡና በ900 ብር ሸጥኩ ስኳር በ300 ብር ገዛሁ", 2], ["ዳዊት ሁለት ኪሎ ስኳር በዱቤ ወሰደ ሦስት መቶ ብር", 1], ["sold sugar for 1,200.50 birr", 1],
  ])("%s", (s, n) => expect(sentences(s)).toHaveLength(n));
});
it("adds up", () => {
  const d = (kind: Deal["kind"], amount: number, who = ""): Deal => ({ id: "", at: 1, kind, amount, who, what: "", qty: "" });
  const l = [d("in", 900), d("out", 300), d("lend", 200, "Dawit"), d("back", 50, "dawit"), d("borrow", 500, "Sara"), d("repay", 100, "Sara")];
  expect(total(l)).toEqual({ came: 950, went: 400, left: 550 });
  expect(balances(l).map((x) => [x.who, x.owes])).toEqual([["Sara", -400], ["Dawit", 150]]);
});
it("a number field in English", () => { expect(understand("nine hundred").amount).toBe(900); expect(understand("twenty five").amount).toBe(25); expect(understand("I do not know").amount).toBe(null); });
