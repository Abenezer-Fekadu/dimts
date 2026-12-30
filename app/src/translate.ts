import { set, state } from "./state";
import { fromDom, toHtml } from "./text/markdown";
import { isBreak, retime, type Segment } from "./text/words";
import type { Item } from "./store/db";
import type { Word } from "./engine/types";

/** Languages a text can be put into, those of the Horn first. */
export const INTO: [string, string][] = [["en", "English"], ["am", "አማርኛ"], ["om", "Afaan Oromoo"], ["ti", "ትግርኛ"], ["so", "Soomaali"], ["ar", "العربية"], ["sw", "Kiswahili"], ["fr", "Français"], ["it", "Italiano"], ["de", "Deutsch"],
  ["es", "Español"], ["pt", "Português"], ["tr", "Türkçe"], ["ru", "Русский"], ["hi", "हिन्दी"], ["zh-CN", "中文"], ["ko", "한국어"]];
export const intoName = (code: string) => INTO.find(([c]) => c === code)?.[1] ?? code;
export const SERVICE = "Google Translate";

/*
 * Two free services, neither with an account or a key. The first is the one behind Google's own small tools: good at
 * Amharic, Tigrinya and Oromo, but without a promise that it stays. The second is a public service with a daily limit.
 * Another one is a function of the same shape.
 */
type Service = (html: string[], from: string, to: string, stop: AbortSignal) => Promise<string[]>;
const google: Service = async (html, from, to, signal) => {
  const body = new URLSearchParams(html.map((s) => ["q", s]));
  const r = await fetch(`https://translate.googleapis.com/translate_a/t?client=gtx&format=html&sl=${from}&tl=${to}`, { method: "POST", body, signal, credentials: "omit", referrerPolicy: "no-referrer" });
  if (!r.ok) throw new Error("service");
  return ((await r.json()) as (string | string[])[]).map((x) => (Array.isArray(x) ? x[0] : x));
};
const plain = (html: string) => new DOMParser().parseFromString(html, "text/html").body.textContent ?? "";
const safe = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const memory: Service = async (html, from, to, signal) => {
  const out: string[] = [];
  for (const h of html) {
    let done = "";
    for (const q of cut(plain(h), 450)) { // it takes 500 bytes at a time
      const r = await fetch("https://api.mymemory.translated.net/get?" + new URLSearchParams({ q, langpair: `${from}|${to}` }), { signal, credentials: "omit", referrerPolicy: "no-referrer" });
      const a = r.ok ? await r.json() : null;
      if (!a || +a.responseStatus !== 200 || a.quotaFinished) throw new Error("service");
      done += (done && " ") + plain(a.responseData.translatedText);
    }
    out.push(safe(done));
  }
  return out;
};
const SERVICES = [google, memory];

const bytes = (s: string) => new TextEncoder().encode(s).length;
/** Pieces of at most so many bytes, cut after a sentence where there is one, else between words. */
export function cut(s: string, max: number): string[] {
  const out: string[] = [];
  let now = "";
  const add = (x: string) => { if (now && bytes(now + x) > max) { out.push(now.trim()); now = ""; } now += x; };
  for (const x of s.match(/[^።.!?؟\n]+[።.!?؟\n]*\s*|[።.!?؟\n]+\s*/g) ?? []) if (bytes(x) <= max) add(x); else for (const w of x.match(/\S+\s*/g) ?? []) add(w);
  if (now.trim()) out.push(now.trim());
  return out;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** One try after another: a weak connection drops a request now and then. */
async function send(html: string[], from: string, to: string): Promise<string[]> {
  let broken = "service";
  for (const s of SERVICES) for (let n = 0; n < (s === google ? 3 : 1); n++) {
    if (!navigator.onLine) throw new Error("offline");
    if (n) await wait(500 * 3 ** (n - 1));
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 20000);
    try {
      const r = await s(html, from, to, stop.signal);
      if (r.length === html.length && r.every((x) => typeof x === "string")) { set({ net: true }); return r; }
    } catch (e) { broken = (e as Error).message === "service" ? "service" : "offline"; }
    finally { clearTimeout(timer); }
  }
  // no answer from anyone: there may be Wi-Fi, but no internet behind it
  if (broken === "offline") { set({ net: false }); again(); }
  throw new Error(broken);
}

const known = new Map<string, string>();
/** Bits of HTML (text with bold and such) into another language, in the same order. */
export async function translateHtml(html: string[], from: string, to: string, progress: (part: number) => void = () => {}): Promise<string[]> {
  const key = (s: string) => from + ">" + to + ">" + s;
  // long ones in pieces, unless a tag would be cut through
  const parts = html.map((h) => (/<|&/.test(h) || bytes(h) < 3000 ? [h] : cut(h, 3000)));
  const todo = [...new Set(parts.flat())].filter((h) => /\p{L}/u.test(h) && !known.has(key(h))), loads: string[][] = [];
  let size = 0;
  for (const h of todo) { const b = bytes(h); if (!loads.length || size + b > 6000 || loads[loads.length - 1].length >= 50) { loads.push([]); size = 0; } loads[loads.length - 1].push(h); size += b; }
  let next = 0, done = 0;
  const worker = async () => { while (next < loads.length) { const l = loads[next++], r = await send(l, from, to); l.forEach((h, k) => known.set(key(h), r[k])); progress(++done / loads.length); } };
  await Promise.all([worker(), worker()]);
  return parts.map((p) => p.map((h) => known.get(key(h)) ?? h).join(" "));
}
/** A note into another language, its headings, lists and bold words where they were. */
export async function translateNote(md: string, from: string, to: string, progress?: (part: number) => void): Promise<string> {
  // a document that is never shown: nothing in it runs or loads
  const d = new DOMParser().parseFromString(toHtml(md), "text/html"), bits = [...d.body.querySelectorAll("h1,h2,h3,p,li,blockquote")];
  const r = await translateHtml(bits.map((b) => b.innerHTML), from, to, progress);
  bits.forEach((b, k) => { b.innerHTML = r[k]; });
  return fromDom(d.body);
}

export interface Translated { words: Word[]; note?: string; title?: string; /** What it was made from, to notice changes. */ of: string }
export const mark = (i: Pick<Item, "words" | "note">) => {
  let h = 5381;
  for (const c of i.words.map((w) => w.text).join(" ") + "\u0000" + (i.note ?? "")) h = ((h * 33) ^ c.codePointAt(0)!) >>> 0;
  return h.toString(36);
};
/** Sentence by sentence, so each keeps its time: sound, subtitles and marks go on working in the other language. */
export async function translateItem(i: Item, segs: Segment[], to: string, progress: (part: number) => void): Promise<Translated> {
  const head = i.title ? [safe(i.title)] : [], r = i.dur ? (await translateHtml([...head, ...segs.map((s) => safe(s.text))], i.lang, to, (p) => progress(i.note ? p * 0.6 : p))).map(plain) : (await translateHtml(head, i.lang, to)).map(plain);
  const title = head.length ? r.shift() : undefined, words: Word[] = [];
  if (i.dur) {
    let at = 0;
    segs.forEach((s, k) => {
      const all = i.words.slice(s.from, s.to), first = all.findIndex((w) => !isBreak(w));
      words.push(...i.words.slice(at, s.from), ...all.slice(0, Math.max(0, first)), ...retime(all.filter((w) => !isBreak(w)), r[k]), ...all.slice(Math.max(0, first)).filter(isBreak));
      at = s.to;
    });
    words.push(...i.words.slice(at).filter(isBreak));
  }
  const note = i.note ? await translateNote(i.note, i.lang, to, (p) => progress(i.dur ? 0.6 + p * 0.4 : p)) : undefined;
  return { words, note, title, of: mark(i) };
}

// ---- is there internet?

let timer = 0;
/** After a failure: look now and then whether it is back, as long as someone is looking. */
function again() {
  clearTimeout(timer);
  timer = window.setTimeout(async () => {
    if (state.net) return;
    if (!navigator.onLine || document.visibilityState !== "visible") { again(); return; }
    try { await google(["a"], "en", "fr", AbortSignal.timeout?.(8000) ?? new AbortController().signal); set({ net: true }); } catch { again(); }
  }, 10000);
}
export function startNet() {
  const look = () => set({ net: navigator.onLine });
  look();
  addEventListener("online", look);
  addEventListener("offline", look);
}
