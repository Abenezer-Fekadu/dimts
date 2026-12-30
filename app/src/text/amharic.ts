/**
 * Amharic-aware text matching. The same word is commonly spelled with different letters that sound the same
 * (ሀ ሐ ኀ, ሰ ሠ, አ ዐ, ጸ ፀ): ጸሐይ / ፀሀይ. A plain search misses most of them, so both sides are folded first.
 */
const SAME: Record<number, number> = { 0x1210: 0x1200, 0x1280: 0x1200, 0x1220: 0x1230, 0x12d0: 0x12a0, 0x1340: 0x1338 };

function foldChar(c: string): string {
  let k = c.codePointAt(0)!;
  if (k < 0x1200 || k > 0x137f) return c;
  const row = SAME[k & ~7];
  // the eighth forms (ኋ, ሟ...) are their own sounds: only fold the seven vowels
  if (row && (k & 7) < 7) k = row + (k & 7);
  if (k === 0x1203) k = 0x1200; // ሃ = ሀ
  if (k === 0x12a3) k = 0x12a0; // ኣ = አ
  return String.fromCodePoint(k);
}

/** Letters that sound the same become one; everything else stays. */
export const foldLetters = (s: string) => [...s].map(foldChar).join("");
/** Folded letters, lower case, punctuation as spaces (Ethiopic ፡ ። ፣ ፤ ፥ ፦ ፧ ፨ included). Keeps the length. */
export function fold(s: string): string {
  return [...s].map((c) => (/[\p{L}\p{N}\p{M}]/u.test(c) ? foldChar(c).toLowerCase() : " ")).join("");
}
export const tokens = (s: string) => fold(s).split(/\s+/).filter(Boolean);

/** Every word of the query starts some word of the text (Amharic glues endings on: ቤት finds ቤቱ... by its start). */
export function matches(text: string, query: string): boolean {
  const q = tokens(query);
  if (!q.length) return false;
  const t = " " + tokens(text).join(" ");
  return q.every((w) => t.includes(w));
}

export function distance(a: string, b: string): number {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = t;
    }
  }
  return d[b.length];
}

/** The option that was said, or null if nothing is close enough. */
export function closest(said: string, options: string[]): string | null {
  const s = tokens(said).join("");
  if (!s) return null;
  let best: string | null = null, bestScore = 0.4;
  for (const o of options) {
    const t = tokens(o).join("");
    if (!t) continue;
    const score = s.includes(t) ? 0 : distance(s, t) / Math.max(s.length, t.length);
    if (score < bestScore) { best = o; bestScore = score; }
  }
  return best;
}

// ---- numbers

const UNITS: Record<string, number> = {
  ዜሮ: 0, አንድ: 1, ሁለት: 2, ሦስት: 3, አራት: 4, አምስት: 5, ስድስት: 6, ሰባት: 7, ስምንት: 8, ዘጠኝ: 9, አስር: 10, አሥራ: 10, ሃያ: 20, ሠላሳ: 30, አርባ: 40,
  ሀምሳ: 50, አምሳ: 50, ስልሳ: 60, ስድሳ: 60, ሰባ: 70, ሰማንያ: 80, ሰማኒያ: 80, ዘጠና: 90,
};
const SCALE: Record<string, number> = { መቶ: 100, ሺ: 1000, ሺህ: 1000, ሚሊዮን: 1e6, ቢሊዮን: 1e9 };
const foldKeys = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [fold(k), v]));
const UNIT = foldKeys(UNITS), SCALES = foldKeys(SCALE);

/** "ሁለት መቶ ሃያ አምስት" or "225" -> 225; null when there is no number in it. */
export function parseNumber(said: string): number | null {
  const digits = said.replace(/(\d)[,\s](?=\d{3}\b)/g, "$1").match(/-?\d+(\.\d+)?/);
  // "225", but also mixed "2 ሺህ": read on when a scale word follows
  let total = 0, group = 0, seen = false;
  for (let w of tokens(said.replace(/(\d)[,](?=\d{3}\b)/g, "$1"))) {
    if (/^\d+$/.test(w)) { group += +w; seen = true; continue; }
    if (!(w in UNIT) && !(w in SCALES) && w.length > 2 && w.startsWith("ከ")) w = w.slice(1); // "and" stuck on
    if (w in UNIT) { group += UNIT[w]; seen = true; }
    else if (w in SCALES) {
      const s = SCALES[w];
      if (s === 100) group = (group || 1) * 100;
      else { total += (group || 1) * s; group = 0; }
      seen = true;
    }
  }
  if (digits && digits[0].includes(".")) return +digits[0];
  return seen ? total + group : null;
}

// ---- key sentences

const STOP = new Set(tokens(
  "እና ነው ነበር ናቸው ነበሩ ግን ወይም ይህ ይህን ያ ያንን እኔ እኛ አንተ አንቺ እሱ እሷ እነሱ ላይ ውስጥ ወደ ከ በ ለ የ እንደ ስለ ጋር ብቻ ሁሉ ሁሉም አለ አለው አላቸው ነገር ደግሞ እንዲሁም " +
  "ማለት በጣም አሁን ከዚያ እዚህ እዚያ ምን ማን የት መቼ እንዴት ለምን አዎ አይደለም ሌላ አንድ በኋላ በፊት እስከ ሲሆን ሆኖ ሆነ ይሆናል the a an and or of to in is are was it that this for on with as i you we",
));

/** Words so common that they say nothing by themselves. */
export const common = (w: string) => STOP.has(tokens(w)[0] ?? "");
/** The sentences that say most, in their original order: chosen, not written, so nothing is made up. */
export function keySentences(sentences: string[], max = 5, every = 5): number[] {
  const words = sentences.map((s) => tokens(s).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.slice(0, 4)));
  const df = new Map<string, number>();
  for (const ws of words) for (const w of new Set(ws)) df.set(w, (df.get(w) || 0) + 1);
  const score = words.map((ws, i) => {
    if (ws.length < 4) return 0;
    const sum = [...new Set(ws)].reduce((a, w) => a + Math.log(df.get(w)!) + (/\d/.test(w) ? 0.7 : 0), 0);
    return sum / Math.sqrt(ws.length) + (i === 0 ? 0.3 : 0);
  });
  const n = Math.min(max, Math.max(1, Math.ceil(sentences.length / every)));
  return score.map((s, i) => [s, i]).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0]).slice(0, n).map(([, i]) => i).sort((a, b) => a - b);
}
