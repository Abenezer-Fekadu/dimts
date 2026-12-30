import type { Word } from "../engine/types";

export type Kind = "dictation" | "recording" | "import";
export interface Item {
  id: string;
  kind: Kind;
  title: string;
  created: number;
  /** Seconds of audio (0: none kept). */
  dur: number;
  lang: string;
  words: Word[];
  /** False while the text does not cover all the audio yet (app closed, battery died): it can be run again. */
  done: boolean;
  /** The page made from it, in Markdown (src/text/markdown.ts). A dictation has only this. */
  note?: string;
  pinned?: boolean;
  /** Study cards by their sentence (src/text/study.ts). */ known?: Record<string, import("../text/study").Known>;
  folder?: string;
  /** Names of the people who speak, by the number on their words. Empty: not named yet. */ names?: string[];
  /** Private: shown only after the PIN (src/lock.ts). */ locked?: boolean;
  /** Heard as music: chosen by the person, or found by itself. */ song?: boolean;
  /** Moments marked while recording, in seconds. */
  marks?: number[];
  /** In other languages, by code (src/translate.ts). */
  tr?: Record<string, import("../translate").Translated>;
}
export interface Field { id: string; label: string; type: "text" | "number" | "choice" | "date" | "photo" | "place"; options?: string[]; hints?: string }
export interface Form { id: string; name: string; /** The ready-made form it began as. */ from?: string; created: number; fields: Field[] }
export interface Entry { id: string; form: string; created: number; /** When it was changed last. */ edited?: number; /** Who filled it in, when it came from another phone. */ by?: string; values: Record<string, string> }

type Stores = "items" | "audio" | "forms" | "entries" | "packs" | "packParts";

let opening: Promise<IDBDatabase> | undefined;
function open(): Promise<IDBDatabase> {
  return (opening ??= new Promise((resolve, reject) => {
    const r = indexedDB.open("dimts", 1);
    r.onupgradeneeded = () => {
      const db = r.result;
      db.createObjectStore("items", { keyPath: "id" });
      db.createObjectStore("audio"); // [item, n] -> ADPCM bytes
      db.createObjectStore("forms", { keyPath: "id" });
      db.createObjectStore("entries", { keyPath: "id" });
      db.createObjectStore("packs", { keyPath: "id" });
      db.createObjectStore("packParts"); // [pack, n] -> bytes
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => { opening = undefined; reject(r.error); };
  }));
}
async function run<T>(store: Stores, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const tx = (await open()).transaction(store, mode), req = f(tx.objectStore(store));
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = tx.onabort = () => reject(tx.error?.name === "QuotaExceededError" ? new Error("full") : tx.error);
  });
}
const range = (id: string) => IDBKeyRange.bound([id, 0], [id, Infinity]);

export const get = <T>(s: Stores, k: IDBValidKey) => run<T | undefined>(s, "readonly", (o) => o.get(k));
export const all = <T>(s: Stores) => run<T[]>(s, "readonly", (o) => o.getAll());
export const put = (s: Stores, v: unknown, k?: IDBValidKey) => run(s, "readwrite", (o) => o.put(v, k));
export const del = (s: Stores, k: IDBValidKey) => run(s, "readwrite", (o) => o.delete(k));
export const part = <T>(s: "audio" | "packParts", id: string, n: number) => get<T>(s, [id, n]);
export const parts = <T>(s: "audio" | "packParts", id: string) => run<T[]>(s, "readonly", (o) => o.getAll(range(id)));
export const delParts = (s: "audio" | "packParts", id: string) => run(s, "readwrite", (o) => o.delete(range(id)));

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const items = async () => (await all<Item>("items")).sort((a, b) => b.created - a.created);
export async function removeItem(id: string) { await del("items", id); await delParts("audio", id); }

/** Ask the system not to clear our data when space runs low. */
/** Bytes this app takes up on the device. */
export const used = async () => (await navigator.storage?.estimate?.())?.usage ?? 0;
export const persist = () => navigator.storage?.persist?.().catch(() => false);
