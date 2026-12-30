import { native } from "./engine/native";
import { CATALOG, refreshCatalog } from "./store/catalog";
import { idle, set, state } from "./state";

type Texts<V> = { en: V; am: V; om?: V; ti?: V };
/** What changed in each version, newest first. Kept in public/releases.json: the app shows it, and looks there for news. */
export interface Release { version: string; date: string; title: Texts<string>; notes: Texts<string[]> }
/** A newer version. `ready`: already on the device, only a restart away. */
export interface Update { version: string; notes: Release | null; ready: boolean; got?: number }

const BASE = import.meta.env.BASE_URL, SEEN = "dimts-seen", CHECKED = "dimts-checked";
let host: Promise<string> | undefined;
/** Where the app's files are on the internet. */
export const online = () => (host ??= native ? native.packHost() : Promise.resolve(BASE));

export const newer = (a: string, b: string) => {
  const [x, y] = [a, b].map((v) => v.split(".").map(Number));
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
};
export const releases = (): Promise<Release[]> => fetch(BASE + "releases.json").then((r) => r.json()).catch(() => []);

let reg: ServiceWorkerRegistration | undefined;
const waiting = () => !!reg?.waiting && !!navigator.serviceWorker.controller;
let restarting = false;

/** The new version takes over and the page opens again as it. */
export function restart() {
  restarting = true;
  reg?.waiting?.postMessage("go");
}
/** By itself, when nobody is in the middle of something. */
function quietly() { if (waiting() && state.prefs.autoUpdate && idle()) restart(); }

/** Returns false when there was no connection. */
export async function check(): Promise<boolean> {
  const h = await online();
  const list: Release[] | null = h ? await fetch(h + "releases.json?fresh=" + Date.now(), { cache: "no-store" }).then((r) => (r.ok ? r.json() : null), () => null) : null;
  if (list) {
    localStorage.setItem(CHECKED, String(Date.now()));
    const n = CATALOG.length;
    await refreshCatalog(h);
    if (CATALOG.length > n) set({});
  }
  const top = list?.[0], fresh = top && newer(top.version, __VERSION__) ? top : null;
  if (native) set({ update: fresh ? { version: fresh.version, notes: fresh, ready: false } : null });
  else {
    await reg?.update().catch(() => {});
    if (waiting()) set({ update: { version: fresh?.version ?? "", notes: fresh, ready: true } });
  }
  return !!list;
}
export const lastCheck = () => +(localStorage.getItem(CHECKED) || 0);

export async function install() {
  const u = state.update;
  if (!u) return;
  if (!native) { restart(); return; }
  set({ update: { ...u, got: 0 } });
  try { await native.update((at, all) => set({ update: { ...u, got: all > 0 ? at / all : 0 } })); }
  finally { set({ update: u }); }
}

/** The version whose notes were not shown yet, once after an update. */
export function justUpdated(): boolean {
  const seen = localStorage.getItem(SEEN);
  localStorage.setItem(SEEN, __VERSION__);
  // someone who used a version from before this was kept
  const old = seen ?? (localStorage.getItem("dimts-prefs") ? "0" : null);
  return old !== null && old !== __VERSION__;
}

export function startUpdates(engineFiles: string[]) {
  // the very first visit: nothing is new to someone who just came
  if (!localStorage.getItem(SEEN) && !localStorage.getItem("dimts-prefs")) localStorage.setItem(SEEN, __VERSION__);
  const every = () => { if (navigator.onLine && Date.now() - lastCheck() > 6 * 3.6e6) check(); };
  setTimeout(every, 4000);
  addEventListener("online", every);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") every(); else quietly(); });
  if (native || !("serviceWorker" in navigator) || !import.meta.env.PROD) return;
  const sw = navigator.serviceWorker;
  sw.addEventListener("controllerchange", () => { if (restarting) location.reload(); });
  sw.register(BASE + "sw.js", { updateViaCache: "none" }).then(async (r) => {
    reg = r;
    // on a reload the browser switches by itself, but this page still came from the version before
    const top = sw.controller && (await releases())[0]?.version;
    if (top && newer(top, __VERSION__) && idle() && sessionStorage.getItem("fresh") !== top) { sessionStorage.setItem("fresh", top); location.reload(); return; }
    // it was downloaded last time: start as the new version right away
    if (waiting() && state.prefs.autoUpdate) { restart(); return; }
    r.addEventListener("updatefound", () => r.installing?.addEventListener("statechange", () => { if (waiting()) check(); }));
    if (waiting()) check();
    await sw.ready;
    // through the service worker, which keeps them for offline use
    const keep = () => engineFiles.forEach((f) => fetch(BASE + f).catch(() => {}));
    if (sw.controller) keep(); else sw.addEventListener("controllerchange", keep, { once: true });
    // one quick reload on the first visit, so pages come with the headers that allow engine threads
    if (!crossOriginIsolated && !sessionStorage.getItem("isolated") && idle()) {
      sessionStorage.setItem("isolated", "1");
      location.reload();
    }
  });
}
