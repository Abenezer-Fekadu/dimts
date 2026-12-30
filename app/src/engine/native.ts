/**
 * The Android app gives the page the same engine as native code (3-6 times faster than WebAssembly on a phone, and no
 * demands on the age of the WebView). See android/app/src/main/java/.../EngineBridge.kt.
 */
import type { Backend } from "./types";

interface Bridge {
  call(id: number, method: string, arg: string, pcm: string): void;
  /** Heights of the phone's bars above and below: "24,16". */ bars?(): string;
  /** Dark clock and icons, or white ones. */ barIcons?(dark: boolean): void;
}
declare global {
  interface Window { DimtsNative?: Bridge; dimtsReply?: (id: number, ok: boolean, json: string) => void; dimtsUpdate?: (at: number, all: number) => void; dimtsBars?: (s: string) => void; /** The phone's Back button. False: close the app. */ dimtsBack?: () => boolean }
}

const bridge = typeof window === "undefined" ? undefined : window.DimtsNative;
const waiting = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
let next = 1;

if (bridge) {
  window.dimtsReply = (id, ok, json) => {
    const w = waiting.get(id);
    waiting.delete(id);
    if (ok) w?.resolve(JSON.parse(json));
    else w?.reject(new Error(json));
  };
  // the page is as large as the screen: what must stay clear of the clock and the buttons below uses these
  window.dimtsBars = (s) => { const [t, b] = s.split(","), d = document.documentElement.style; d.setProperty("--high", t + "px"); d.setProperty("--low", b + "px"); };
  if (bridge.bars) window.dimtsBars(bridge.bars());
}
function call<T>(method: string, arg: unknown = null, data = ""): Promise<T> {
  return new Promise((resolve, reject) => {
    const id = next++;
    waiting.set(id, { resolve, reject });
    bridge!.call(id, method, JSON.stringify(arg), data);
  });
}
function base64(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(s);
}
/** 16-bit samples: half the size of floats, and all the microphone gives anyway. */
function pcm16(x: Float32Array): string {
  const v = new Int16Array(x.length);
  for (let i = 0; i < x.length; i++) v[i] = Math.max(-32768, Math.min(32767, Math.round(x[i] * 32767)));
  return base64(new Uint8Array(v.buffer));
}

let icons: boolean | undefined;
export const native = bridge && {
  barIcons(dark: boolean) { if (dark !== icons) bridge.barIcons?.((icons = dark)); },
  packs: () => call<string[]>("packs"),
  /** Where packs are downloaded from: the app's own pages are not on the internet. */
  packHost: () => call<string>("packHost"),
  sharePack: (id: string) => call<void>("sharePack", { id }),
  shareText: (text: string) => call<void>("shareText", { text }),
  async shareFile(f: File) {
    const PART = 1 << 19, type = f.type.split(";")[0] || "application/octet-stream";
    for (let at = 0; at === 0 || at < f.size; at += PART) {
      await call<void>("shareFile", { name: f.name, type, first: at === 0, last: at + PART >= f.size }, base64(new Uint8Array(await f.slice(at, at + PART).arrayBuffer())));
    }
  },
  /** Downloads the newest version and asks the phone to install it. */
  update(onBytes: (at: number, all: number) => void) {
    window.dimtsUpdate = onBytes;
    return call<void>("update");
  },
  /** The voice keyboard: not allowed yet, allowed, or in use. */
  keyboard: () => call<"off" | "on" | "chosen">("keyboard"),
  keyboardSetup: () => call<void>("keyboardSetup"),
  /** The keyboard listens for the same language and words. */
  /** All reminders there are: the phone rings at their time, whether the app is open or not. */
  remind: (o: { list: { id: string; text: string; at: number; repeat: string }[]; labels: Record<string, string> }) => call<void>("remind", o),
  /** Ids of those marked as done on the notification, once. */
  remindDone: () => call<string[]>("remindDone"),
  remindAllow: () => call<boolean>("remindAllow"),
  canFinger: () => call<boolean>("canFinger"),
  /** Asks for the fingerprint or face. */ finger: (title: string, no: string) => call<boolean>("finger", { title, no }),
  /** Asks for whatever opens the phone itself. */ owner: (title: string) => call<boolean>("owner", { title }),
  prefs: (p: { fixes: string; words: string; langs: string; lang?: string; pack?: string }) => call<void>("prefs", p),
  removePack: (id: string) => call<void>("removePack", { id }),
  async addPack(id: string, b: Blob) {
    const PART = 1 << 19;
    for (let at = 0; at < b.size; at += PART) {
      await call("packWrite", { id, at }, base64(new Uint8Array(await b.slice(at, at + PART).arrayBuffer())));
    }
    await call("packInstall", { id });
  },
};

export const nativeBackend: Backend | undefined = bridge && {
  kind: "native",
  load: (id) => call("load", { id }),
  liveStart: (o) => call("liveStart", o),
  livePush: (x) => call("livePush", null, pcm16(x)),
  liveStop: () => call("liveStop"),
  fileStart: (o) => call("fileStart", o),
  filePush: (x) => call("filePush", null, pcm16(x)),
  fileEnd: () => call("fileEnd"),
  fileCancel: () => call("fileCancel"),
};
