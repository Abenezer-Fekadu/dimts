import { useEffect, useState } from "preact/hooks";

/**
 * Moving around. Every step is an entry of the browser's own history, so the phone's Back button, the browser's arrows
 * and the arrow in the app all do the same thing:
 *  - a page opened from another goes back to that page, at the place it was scrolled to;
 *  - the main sections sit directly above Home, so Back from any of them is Home, and Back from Home leaves the app;
 *  - sheets and questions are entries too: Back closes them first.
 */
interface Entry { /** Place in this app's own history. */ i: number; /** Entry of the page a sheet lies on. */ base: number; sheet?: string }
const read = () => location.hash.replace(/^#\/?/, "");
const entry = (): Entry => (typeof history.state?.i === "number" ? history.state : { i: 0, base: 0 });
const scrolls = new Map<number, number>();
const listeners = new Set<() => void>();

let now = { path: read(), ...entry() };
let quiet = false, landed: (() => void) | undefined;

function show(e: Entry, y: number | null, forward: boolean) {
  const path = read(), moved = path !== now.path;
  now = { path, ...e };
  if (quiet) return;
  if (moved) document.documentElement.dataset.dir = forward ? "on" : "back";
  listeners.forEach((f) => f());
  if (moved) settle(y ?? 0);
}
/** Lists come from the database a moment later: keep trying until the page is tall enough. */
function settle(y: number) {
  const until = performance.now() + 700, path = now.path;
  const go = () => {
    if (now.path !== path) return;
    scrollTo(0, y);
    if (y && Math.abs(scrollY - y) > 2 && performance.now() < until) requestAnimationFrame(go);
  };
  requestAnimationFrame(go);
}

export function startNav() {
  history.scrollRestoration = "manual";
  if (typeof history.state?.i !== "number") history.replaceState({ i: 0, base: 0 }, "");
  now = { path: read(), ...entry() };
  addEventListener("popstate", () => {
    const from = now.i;
    if (!now.sheet) scrolls.set(from, scrollY);
    // an address typed by hand has no place of its own yet
    if (typeof history.state?.i !== "number") history.replaceState({ i: from + 1, base: from + 1 }, "");
    const e = entry();
    show(e, scrolls.get(e.i) ?? 0, e.i > from);
    const f = landed;
    landed = undefined;
    f?.();
  });
  // plain links go through push(), so all of them get a place in the order
  addEventListener("click", (ev: MouseEvent) => {
    const a = (ev.target as Element).closest?.("a[href^='#/']");
    if (!a || ev.defaultPrevented || ev.button || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    ev.preventDefault();
    push(a.getAttribute("href")!.slice(2));
  });
}

export function push(path: string) {
  if (path === now.path && !now.sheet) return;
  scrolls.set(now.base, scrollY);
  // from a sheet: the page takes the sheet's place, so Back does not open it again
  const e = now.sheet ? { i: now.i, base: now.i } : { i: now.i + 1, base: now.i + 1 };
  history[now.sheet ? "replaceState" : "pushState"](e, "", "#/" + path);
  show(e, 0, true);
}
/** Go on without leaving this page behind: Back skips it. */
export function replace(path: string) {
  const e = { i: now.i, base: now.i };
  history.replaceState(e, "", "#/" + path);
  show(e, 0, true);
}
/** The same page under another address, unnoticed. */
export function rename(path: string) { history.replaceState(history.state, "", "#/" + path); now = { ...now, path }; }
export function back(n = 1): Promise<void> {
  if (n <= 0 || now.i - n < 0) return Promise.resolve();
  return new Promise((r) => { landed = r; history.go(-n); });
}
/** The arrow: to where the person came from, or up to `parent` when the app was opened right here. */
export async function leave(parent = "") {
  if (now.base > 0) return back(now.i - now.base + 1);
  await back(now.i);
  replace(parent);
}
let left = 0;
/** The phone's Back button: one step back, and out of the first screen only when pressed twice. False: close the app. */
export function phoneBack(warn: () => void): boolean {
  if (now.i > 0) { back(); return true; }
  if (now.path) { replace(""); return true; }
  if (Date.now() - left < 2500) return false;
  left = Date.now();
  warn();
  return true;
}
/** One of the main sections. Pressed again, it goes to its top. */
export async function tab(path: string) {
  if (path === now.path) { scrollTo({ top: 0, behavior: "smooth" }); return; }
  scrolls.set(now.i, scrollY);
  quiet = now.i > 0;
  try { await back(now.i); } finally { quiet = false; }
  if (!path) { if (now.path) replace(""); listeners.forEach((f) => f()); settle(scrolls.get(0) ?? 0); return; }
  if (now.path) { history.replaceState({ i: 0, base: 0 }, "", "#/"); now = { path: "", i: 0, base: 0 }; }
  push(path);
}

export function openSheet(name: string) {
  if (now.sheet === name) return;
  const e = { i: now.i + 1, base: now.base, sheet: name };
  history.pushState(e, "");
  show(e, null, true);
}
export const sheet = () => now.sheet;
export const here = () => now.path;

export function useNav() {
  const [, draw] = useState(0);
  useEffect(() => { const f = () => draw((n) => n + 1); listeners.add(f); return () => { listeners.delete(f); }; }, []);
  return now;
}
export function useRoute(): string[] { return useNav().path.split("/").map(decodeURIComponent); }
export function useSheet(name: string) {
  const open = useNav().sheet === name;
  return { open, show: () => openSheet(name), hide: () => (now.sheet === name ? back() : Promise.resolve()) };
}
export const watch = (f: () => void) => { listeners.add(f); };
