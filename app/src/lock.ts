import { native } from "./engine/native";
import { set, setPrefs, state } from "./state";
import { openSheet, sheet, watch } from "./nav";
import type { Item } from "./store/db";

/** Private texts are opened with a PIN of four digits, or a fingerprint in the Android app. It keeps out who picks up the phone; it is no encryption. */
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
async function hash(pin: string, salt: string): Promise<string> {
  const e = new TextEncoder(), key = await crypto.subtle.importKey("raw", e.encode(pin), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: e.encode(salt), iterations: 150000 }, key, 256));
}
export async function setPin(pin: string) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)).buffer);
  setPrefs({ pin: salt + ":" + (await hash(pin, salt)) });
}
const TRIES = "dimts-tries";
const tries = (): [number, number] => { try { const [n, at] = JSON.parse(localStorage.getItem(TRIES) ?? "[0,0]"); return [+n || 0, +at || 0]; } catch { return [0, 0]; } };
/** Seconds to wait after many wrong tries: 30, then twice as long each time. */
export const wait = () => { const [n, at] = tries(); return n < 5 ? 0 : Math.max(0, Math.ceil((at + 30000 * 2 ** Math.min(8, n - 5) - Date.now()) / 1000)); };
export async function rightPin(pin: string): Promise<boolean> {
  if (wait()) return false;
  const [salt, want] = (state.prefs.pin ?? "").split(":"), ok = !!want && (await hash(pin, salt)) === want;
  if (ok) localStorage.removeItem(TRIES); else localStorage.setItem(TRIES, JSON.stringify([tries()[0] + 1, Date.now()]));
  return ok;
}

let answer: ((ok: boolean) => void) | undefined;
watch(() => { if (sheet() !== "pin") { answer?.(state.open); answer = undefined; } });
/** Asks for the PIN, or for a new one when there is none yet. True: private texts are open now. */
export function unlock(): Promise<boolean> {
  if (state.open && state.prefs.pin) return Promise.resolve(true);
  openSheet("pin");
  return new Promise((r) => { answer = r; });
}
export const lock = () => set({ open: false, library: state.library + 1 });
/** What may be shown now. */
export const shown = (i: Pick<Item, "locked">) => !i.locked || state.open;

let hidden = 0;
export function startLock() {
  // left for a minute: closed again
  document.addEventListener("visibilitychange", () => { if (document.hidden) hidden = Date.now(); else if (state.open && Date.now() - hidden > 60000) lock(); });
}
export const finger = () => (native ? native.canFinger().catch(() => false) : Promise.resolve(false));
