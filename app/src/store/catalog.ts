import builtIn from "../../public/packs/catalog.json";

/**
 * The languages the app can use. Adding one needs no new version of the app: build its pack (tools/pack.py), put it in
 * public/packs/ and list it in public/packs/catalog.json. Installed apps look at that file when they are online, and the
 * download, the language button, passing it on as a file and everything else follow from the list.
 */
export interface PackInfo {
  id: string;
  version: number;
  name: string;
  langs: { code: string; name: string }[];
  file: string;
  bytes: number;
  sha256: string;
  /** How people greet each other in it. */
  hello?: string;
  sub?: { en: string; am?: string; om?: string; ti?: string };
}
const KEY = "dimts-catalog";
const ok = (p: PackInfo) => /^[a-z][a-z0-9-]*$/.test(p.id) && /^packs\/[\w.-]+$/.test(p.file) && /^[0-9a-f]{64}$/.test(p.sha256) && p.bytes > 0 && p.langs?.length > 0;

export const CATALOG: PackInfo[] = [...builtIn];
function merge(list: PackInfo[]) {
  for (const p of list) {
    if (!ok(p)) continue;
    const k = CATALOG.findIndex((c) => c.id === p.id);
    if (k < 0) CATALOG.push(p);
    else if (p.version > CATALOG[k].version) CATALOG[k] = p;
  }
}
try { merge(JSON.parse(localStorage.getItem(KEY) || "[]")); } catch { /* no list kept yet, or not in a page */ }

/** Look for new languages. True if there are any. */
export async function refreshCatalog(host: string): Promise<boolean> {
  const list = await fetch(host + "packs/catalog.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : []), () => []);
  if (!Array.isArray(list)) return false;
  const before = CATALOG.length;
  merge(list);
  localStorage.setItem(KEY, JSON.stringify(CATALOG));
  return CATALOG.length > before;
}
export const packInfo = (id: string) => CATALOG.find((p) => p.id === id);
export const packOf = (lang: string) => CATALOG.find((p) => p.langs.some((l) => l.code === lang));
export const langName = (code: string) => packOf(code)?.langs.find((l) => l.code === code)?.name ?? code;
