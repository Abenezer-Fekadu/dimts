import { useEffect, useState } from "preact/hooks";
import { native } from "./engine/native";
import { CATALOG, packOf } from "./store/catalog";

import { apply, learn, type Fix } from "./text/learn";
import type { Word } from "./engine/types";

export interface Prefs {
  ui: "en" | "am" | "om" | "ti"; /** Translated into lately. */ into: string[]; lang: string; words: string; power: "auto" | "on" | "off";
  theme: "auto" | "light" | "dark"; text: number; capSize: number; capColor: "night" | "sun" | "paper";
  autoUpdate: boolean; rate: number; /** Heard one way, meant another: learned from corrections. */ fixes: Fix[]; /** Ethiopian calendar and hours. Not chosen: with the Amharic and Tigrinya app. */ et?: boolean; folders: string[]; /** Salt and hash of the PIN for private texts. */ pin?: string; /** The money notebook opens with it too. */ moneyLock?: boolean; /** For letters: who writes them. */ me: import("./text/letters").Me;
}
export interface Job { sec: number; dur: number; /** Listening again, to the singing. */ song?: boolean }
export interface Question { text: string; more?: string; yes: string; danger?: boolean; /** In place of "Cancel". */ no?: string; /** A third way, that throws something away. */ other?: string }

const KEY = "dimts-prefs";
const defaults: Prefs = {
  ui: "en", into: ["en", "am"], lang: "en", words: "", power: "auto", theme: "auto", text: 1, capSize: 40, capColor: "night", autoUpdate: true, rate: 1, fixes: [], folders: [], me: {},
};
let saved: Partial<Prefs> = {};
try { saved = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { /* start fresh */ }

/** What several screens share. Change it with set(), read it anywhere, redraw with useApp(). */
export const state = {
  prefs: { ...defaults, ...saved } as Prefs,
  packs: null as string[] | null,
  jobs: {} as Record<string, Job>,
  toast: "",
  question: null as Question | null,
  /** The microphone is open. */
  listening: false,
  /** There is internet, as far as we know. */
  net: typeof navigator === "undefined" || navigator.onLine !== false,
  /** Grows whenever the library changes. */
  library: 0,
  /** The PIN was given: private texts are shown. */ open: false,
  /** Corrections just made, to be remembered or not. */ learn: [] as Fix[],
  update: null as import("./update").Update | null,
};
const listeners = new Set<() => void>();
export function set(p: Partial<typeof state>) { Object.assign(state, p); listeners.forEach((f) => f()); }
export function setPrefs(p: Partial<Prefs>) {
  set({ prefs: { ...state.prefs, ...p } });
  localStorage.setItem(KEY, JSON.stringify(state.prefs));
  look();
  tellKeyboard(!!p.lang);
}
export function useApp() {
  const [, redraw] = useState(0);
  useEffect(() => { const f = () => redraw((n) => n + 1); listeners.add(f); return () => { listeners.delete(f); }; }, []);
  return state;
}
let timer = 0;
export function toast(s: string) {
  clearTimeout(timer);
  set({ toast: s });
  timer = window.setTimeout(() => set({ toast: "" }), Math.max(2500, s.length * 70));
}

/** Theme and text size. */
export function look() {
  const { theme, text, ui } = state.prefs, d = document.documentElement;
  if (theme === "auto") delete d.dataset.theme; else d.dataset.theme = theme;
  d.style.setProperty("--zoom", String(text));
  d.lang = ui;
}

export const ethiopian = () => state.prefs.et ?? (state.prefs.ui === "am" || state.prefs.ui === "ti");
/** Words as they were heard, with what was learned from corrections. */
export const learned = (w: Word[]) => apply(w, state.prefs.fixes);
/** Offers to remember corrections that are new. */
export const offer = (f: Fix[]) => { const l = f.filter(([a, b]) => !state.prefs.fixes.some((x) => x[0] === a && x[1] === b)).slice(0, 3); if (l.length) set({ learn: l }); };
export function remember(f: Fix) {
  const words = state.prefs.words.split("\n").map((s) => s.trim()).filter((s) => s && s !== f[0] && s !== f[1]);
  setPrefs({ fixes: learn(state.prefs.fixes, f), words: [f[1], ...words].join("\n") });
}
export const myWords = () => state.prefs.words.split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 32);
export function lowPower(): boolean {
  if (state.prefs.power !== "auto") return state.prefs.power === "on";
  const n = navigator as Navigator & { deviceMemory?: number };
  return (n.hardwareConcurrency || 2) <= 4 || (n.deviceMemory ?? 8) <= 3;
}
/** Spoken languages on this device. */
export const spoken = () => CATALOG.filter((p) => state.packs?.includes(p.id)).flatMap((p) => p.langs.map((l) => ({ ...l, pack: p.id })));
export const recognize = (extra: string[] = [], lang = state.prefs.lang) => ({ lang, words: [...extra, ...myWords()].slice(0, 32), lowPower: lowPower() });

/** After a language came or went: never stay on one that is not here. */
export function setPacks(packs: string[]) {
  set({ packs });
  const has = spoken();
  if (has.length && !has.some((l) => l.code === state.prefs.lang)) setPrefs({ lang: has[0].code }); else tellKeyboard(false);
}
function tellKeyboard(lang: boolean) {
  if (!native || !state.packs) return;
  native.prefs({ fixes: JSON.stringify(Object.fromEntries(state.prefs.fixes)), words: myWords().join("\n"), langs: JSON.stringify(spoken()), ...(lang ? { lang: state.prefs.lang, pack: packOf(state.prefs.lang)?.id ?? "am" } : {}) });
}
/** Nothing is going on that a restart of the app would disturb. */
export const idle = () => !state.listening && !Object.keys(state.jobs).length && !document.activeElement?.matches("input,textarea,[contenteditable]");
