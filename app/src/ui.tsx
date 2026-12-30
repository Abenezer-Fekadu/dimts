import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { explain, t } from "./i18n";
import { recognize, set, setPrefs, spoken, state, toast, useApp, type Question, learned } from "./state";
import { langName } from "./store/catalog";
import { back, leave, openSheet, sheet, useNav, useSheet, watch } from "./nav";
import { Live, type LiveState } from "./engine/engine";
import { native } from "./engine/native";
import { openMic, type Mic } from "./audio/mic";
import type { Word } from "./engine/types";
import { Packs } from "./views/packs";

const P: Record<string, string> = {
  mic: "M12 15a4 4 0 0 0 4-4V6a4 4 0 0 0-8 0v5a4 4 0 0 0 4 4Zm7-4a7 7 0 0 1-14 0M12 18v4",
  stop: "M7 7h10v10H7z", file: "M5 4h9l5 5v11H5zM14 4v5h5M9 17v-4M12 17v-6M15 17v-3", home: "M4 11 12 4l8 7v9h-5v-6H9v6H4z", list: "M5 4h4v16H5zM9 4h4v16H9zM14 5l4-1 3 15-4 1z",
  form: "M6 4h12v17H6zM9 3h6v3H9zM9 11h6M9 15h4", gear: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4", cap: "M3 5h18v14H3zM7 11h5M15 11h2M7 15h2M12 15h5",
  record: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm0 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z", back: "M15 5l-7 7 7 7", pen: "M4 20l1-4L16 5l3 3L8 19z",
  play: "M7 4l13 8-13 8z", pause: "M8 5v14M16 5v14", plus: "M12 5v14M5 12h14", x: "M6 6l12 12M18 6L6 18", search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm5 12 5 5",
  down: "M6 9l6 6 6-6", next: "M9 5l7 7-7 7", check: "M5 13l4 4L19 7", flag: "M6 21V4h11l-2 4 2 4H6", pin: "M9 4h6l-1 6 4 4H6l4-4zM12 14v7", more: "M12 5v.01M12 12v.01M12 19v.01",
  share: "M12 15V4M8 8l4-4 4 4M5 13v7h14v-7", copy: "M9 9h11v11H9zM5 15H4V4h11v1", get: "M12 4v11M8 11l4 4 4-4M5 20h14", trash: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13", save: "M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6",
  camera: "M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7", place: "M12 21c-5-6-7-8-7-11a7 7 0 0 1 14 0c0 3-2 5-7 11zM12 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4", cards: "M4 8h12v12H4zM8 8V4h12v12h-4", folder: "M3 6h6l2 3h10v11H3z", lock: "M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3M12 15v2", finger: "M6 9a7 7 0 0 1 12 0M5 13c0-5 3-6 7-6s7 2 7 7M8 19c1-2 1-4 1-6a3 3 0 0 1 6 0c0 3 0 5-1 7M12 13c0 4-1 6-2 8", bell: "M6 17V11a6 6 0 0 1 12 0v6l2 1H4zM10 21h4", hash: "M9 4 7 20M17 4l-2 16M4 9h16M4 15h16", leaf: "M5 19C5 9 11 5 20 4c0 10-5 15-12 14M5 20c2-5 5-8 9-10", heart: "M12 20C6 16 3 12.500 3 9a4.500 4.500 0 0 1 9-1 4.500 4.500 0 0 1 9 1c0 3.500-3 7-9 11z", people: "M9 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM3 20c0-4 2-6 6-6s6 2 6 6M16 5a3 3 0 0 1 0 6M17 14c3 0 4 2 4 6", bag: "M5 8h14l1 13H4zM9 10V7a3 3 0 0 1 6 0v3", chart: "M5 20v-7M12 20V5M19 20v-10",
  tools: "M7.500 3.500l4 4-4 4-4-4zM16.500 3.500l4 4-4 4-4-4zM7.500 12.500l4 4-4 4-4-4zM16.500 12.500l4 4-4 4-4-4z", voices: "M8 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6M3 20c0-4 2-6 5-6s5 2 5 6M15 5h6v5h-3l-2 2v-2h-1z",
  wave: "M4 10v4M8 7v10M12 4v16M16 8v8M20 10v4",
  globe: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18", star: "M12 4l2.4 5.2 5.6.6-4.2 3.8 1.2 5.6-5-2.9-5 2.9 1.2-5.6L4 9.8l5.6-.6z",
  head: "M6 5v14M18 5v14M6 12h12", ul: "M9 6h11M9 12h11M9 18h11M4 6v.01M4 12v.01M4 18v.01", task: "M4 5h5v5H4zM4 14h5v5H4zM13 7h7M13 17h7M5.5 7.5l1 1 2-2.5", quote: "M5 7h5v5c0 3-2 5-4 5M14 7h5v5c0 3-2 5-4 5",
  mark: "M5 19h14M8 15l7-10 3 2-7 10H8z", undo: "M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-4", words: "M4 6h10M4 11h7M4 16h5M15 20l2-8 2 8M16 17h2.500", moon: "M19 14A8 8 0 0 1 10 5a8 8 0 1 0 9 9Z", back10: "M4 5v5h5M4.500 10A8 8 0 1 1 4 14", on10: "M20 5v5h-5M19.500 10A8 8 0 1 0 20 14",
  translate: "M3 6h10M8 3v3M11 6c-1 4-4 7-7 9M5 10c2 3 4 4 6 5M12 21l4-10 4 10M13.500 17.500h5", nonet: "M4 4l16 16M12 19v.01M8.500 15.500a5 5 0 0 1 5-1.300M5 12a10 10 0 0 1 4-2.500M2 8.500a15 15 0 0 1 4-2.500M11 5a15 15 0 0 1 11 3.500M15 10a10 10 0 0 1 4 2",
  keyboard: "M3 6h18v12H3zM7 10v.01M11 10v.01M15 10v.01M8 14h8", swap: "M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4", box: "M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9", spark: "M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z",
};
export const Icon = ({ n, s = 24, fill }: { n: string; s?: number; fill?: boolean }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill={fill ? "currentColor" : "none"} stroke="currentColor" stroke-width={n === "more" ? 3 : 1.8} stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d={P[n]} /></svg>
);

export type Tone = "dictate" | "record" | "file" | "captions" | "forms";
export function Page({ title, sub, up, action, dock, tone, wide, children }: {
  title: ComponentChildren; sub?: ComponentChildren; /** Where the arrow leads when the app was opened right on this page. */ up?: string; dock?: boolean; tone?: Tone; wide?: boolean; action?: ComponentChildren; children: ComponentChildren;
}) {
  return (
    <div class={"page" + (dock ? " docked" : "") + (wide ? " wide" : "")} data-tone={tone}>
      <header class={up === undefined ? "top" : "top sub"}>
        {up !== undefined && <button type="button" class="icon" onClick={() => leave(up)} aria-label={t("back")}><Icon n="back" /></button>}
        <div class="titles"><h1>{title}</h1>{sub && <p>{sub}</p>}</div>
        {action}
      </header>
      <main>{children}</main>
    </div>
  );
}

/** Slides up from below on a phone, sits in the middle on a computer. Back, Escape and a tap outside close it. */
export function Sheet({ name, title, children }: { name: string; title?: string; children: ComponentChildren }) {
  const s = useSheet(name), d = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (s.open && d.current && !d.current.open) d.current.showModal(); }, [s.open]);
  if (!s.open) return null;
  return (
    <dialog ref={d} class="sheet" aria-label={title} onCancel={(e) => { e.preventDefault(); s.hide(); }} onClick={(e) => { if (e.target === d.current) s.hide(); }}>
      <div class="in">
        <div class="grip" />
        {title && <div class="bar"><h2>{title}</h2><button type="button" class="icon" onClick={s.hide} aria-label={t("close")}><Icon n="x" /></button></div>}
        {children}
      </div>
    </dialog>
  );
}
/** A line of a menu. The menu closes first, then it happens. */
export const Act = ({ icon, onClick, danger, children, sub }: { icon: string; onClick: () => unknown; danger?: boolean; children: ComponentChildren; sub?: string }) => (
  <button type="button" class={"act" + (danger ? " danger" : "")} onClick={async () => { await back(); onClick(); }}><Icon n={icon} /><span>{children}{sub && <small>{sub}</small>}</span></button>
);

type Answer = "yes" | "no" | "other";
let answer: ((a: Answer) => void) | undefined;
watch(() => { if (sheet() !== "ask") { answer?.("no"); answer = undefined; } });
export const ask = (q: Question): Promise<boolean> => choose(q).then((a) => a === "yes");
export function choose(q: Question): Promise<Answer> {
  set({ question: q });
  openSheet("ask");
  return new Promise((r) => { answer = r; });
}
export function Ask() {
  const { question: q } = useApp();
  if (!q) return null;
  const say = async (a: Answer) => { const f = answer; answer = undefined; await back(); f?.(a); };
  return (
    <Sheet name="ask">
      <h2>{q.text}</h2>{q.more && <p class="meta">{q.more}</p>}
      <div class="row end">{q.other && <button type="button" class="quiet away" onClick={() => say("other")}>{q.other}</button>}<button type="button" onClick={() => back()}>{q.no ?? t("cancel")}</button><button type="button" class={q.danger ? "main red" : "main"} onClick={() => say("yes")}>{q.yes}</button></div>
    </Sheet>
  );
}

/** The language being spoken: shown wherever the app listens, and changed there. */
export function LangButton({ busy }: { busy?: boolean }) {
  const { prefs } = useApp();
  return <button type="button" class="lang" disabled={busy} onClick={() => openSheet("lang")} aria-label={t("speech") + ": " + langName(prefs.lang)}><Icon n="globe" s={18} />{langName(prefs.lang)}<Icon n="down" s={16} /></button>;
}
export function LangSheet() {
  const { prefs } = useApp(), has = spoken(), n = useNav();
  if (n.sheet !== "lang") return null;
  return (
    <Sheet name="lang" title={t("speech")}>
      <p class="meta">{t("speechSub")}</p>
      <div class="choose" role="radiogroup">{has.map((l) => (
        <button type="button" role="radio" key={l.code} aria-checked={prefs.lang === l.code} onClick={() => { setPrefs({ lang: l.code }); back(); }}>
          <span class="disc">{[...l.name][0]}</span><strong>{l.name}</strong>{prefs.lang === l.code && <Icon n="check" />}</button>))}</div>
      <Packs only="missing" />
    </Sheet>
  );
}

/** One of a few. */
export function Seg<V extends string | number>({ value, set: choose, of, label }: { value: V; set: (v: V) => void; of: readonly (readonly [V, ComponentChildren])[]; label: string }) {
  return <div class="segs" role="group" aria-label={label}>{of.map(([v, name]) => <button type="button" key={v} aria-pressed={v === value} onClick={() => choose(v)}>{name}</button>)}</div>;
}
export const Switch = ({ on, set: turn, label }: { on: boolean; set: (v: boolean) => void; label: string }) =>
  <button type="button" role="switch" class="switch" aria-checked={on} aria-label={label} onClick={() => turn(!on)}><i /></button>;

export const Empty = ({ art, title, text, children }: { art: Tone; title: string; text: string; children?: ComponentChildren }) => (
  <div class="empty" data-tone={art}><Weave n={13} still /><h2>{title}</h2><p>{text}</p>{children}</div>
);

// ---- the woven waveform: diamonds of a netela border that rise with the voice

const STEPS = 5;
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Something like the loudness of a sentence, for when nobody is speaking. */
export const murmur = (k: number, at: number) => {
  const x = k * 0.55 + at * 0.9;
  return Math.max(0, (Math.sin(x) + Math.sin(x * 2.3 + 1) * 0.7 + Math.sin(x * 0.37 + at * 0.2) * 0.9) / 2.2) * (0.55 + 0.45 * Math.sin(at * 0.35 + k * 0.06));
};
export function Weave({ n = 24, level, on, still }: { n?: number; /** 0..1 from the microphone. */ level?: number; on?: boolean; still?: boolean }) {
  const box = useRef<HTMLDivElement>(null), now = useRef(0);
  now.current = level ?? 0;
  useEffect(() => {
    const bars = [...box.current!.children] as HTMLElement[], past = Array<number>(n).fill(0);
    let at = 3;
    const draw = () => {
      if (on) { past.pop(); past.unshift(now.current); }
      // the voice starts in the middle and runs to both sides
      bars.forEach((b, k) => {
        const v = on ? past[Math.min(n - 1, Math.abs(k - (n - 1) / 2) | 0)] : murmur(k, at);
        b.style.setProperty("--n", String(1 + 2 * Math.round(Math.min(1, v * (on ? 1.6 : 1)) * (STEPS - 1) / 2)));
      });
      at += 0.12;
    };
    draw();
    if (still || (calm() && !on)) return;
    const timer = setInterval(() => { if (document.visibilityState === "visible") draw(); }, 110);
    return () => clearInterval(timer);
  }, [n, on, still]);
  return <div class="weave" ref={box} aria-hidden="true">{Array.from({ length: n }, (_, k) => <i key={k} />)}</div>;
}

export async function shareText(text: string, title = "") {
  if (native) return native.shareText(text);
  if (navigator.share) {
    try { await navigator.share({ text, title: title || undefined }); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
  }
  await copyText(text);
}
export async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); } catch {
    const a = document.createElement("textarea");
    a.value = text;
    document.body.append(a);
    a.select();
    document.execCommand("copy");
    a.remove();
  }
  toast(t("copied"));
}
/** Keeps headings and lists when pasted into Word, Docs or mail; plain text everywhere else. */
export async function copyRich(text: string, html: string) {
  try {
    await navigator.clipboard.write([new ClipboardItem({ "text/plain": new Blob([text], { type: "text/plain" }), "text/html": new Blob([html], { type: "text/html" }) })]);
    toast(t("copied"));
  } catch { await copyText(text); }
}
/** Hand a file to the user: the share sheet on phones, a download elsewhere. */
export async function giveFile(file: File) {
  if (native) return native.shareFile(file);
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export const textFile = (name: string, text: string, type = "text/plain") => new File([text], name.replace(/[\\/:*?"<>|\n]/g, " "), { type });

export function FileButton({ accept, onFiles, class: c, children }: { accept?: string; onFiles: (f: File[]) => void; class?: string; children: ComponentChildren }) {
  const change = (e: { currentTarget: HTMLInputElement }) => {
    const f = [...(e.currentTarget.files ?? [])];
    e.currentTarget.value = "";
    if (f.length) onFiles(f);
  };
  return <label class={c}><input type="file" accept={accept} multiple class="hide" onChange={change} />{children}</label>;
}

/** Microphone + live recognition, for every screen that listens. `left` is true when the person went elsewhere meanwhile. */
export function useListen(o: { onDone: (w: Word[], sec: number, left: boolean) => void; extra?: () => string[]; onSound?: (x: Float32Array) => void }) {
  const [phase, setPhase] = useState<"idle" | "loading" | "on" | "finishing">("idle"), [paused, setPaused] = useState(false);
  const [text, setText] = useState<LiveState>({ words: [], open: [], lag: 0 });
  const [level, setLevel] = useState(0), [sec, setSec] = useState(0);
  const r = useRef<{ mic?: Mic; live?: Live; n: number; gone: boolean; paused: boolean }>({ n: 0, gone: false, paused: false });

  const start = async () => {
    if (phase !== "idle") return;
    if (state.listening) { toast(t("eBusy")); return; }
    const c = r.current;
    c.n = 0; c.paused = false; c.live = undefined;
    setPhase("loading"); setPaused(false); setSec(0); setText({ words: [], open: [], lag: 0 });
    set({ listening: true });
    try {
      const live = (c.live = new Live(recognize(o.extra?.()), (s) => setText({ ...s, words: learned(s.words), open: learned(s.open) })));
      // the microphone opens at once: what is said while the engine loads is heard too
      c.mic = await openMic((x) => {
        if (c.paused) return;
        live.push(x);
        o.onSound?.(x);
        c.n += x.length;
        setSec(Math.floor(c.n / 16000));
      }, setLevel);
      if (c.gone) { latest.current(); return; }
      setPhase("on");
      await live.ready();
    } catch (e) {
      c.mic?.stop(); c.mic = undefined;
      c.live?.stop().catch(() => {}); c.live = undefined;
      set({ listening: false }); setPhase("idle"); toast(explain(e));
    }
  };
  const stop = async () => {
    const c = r.current;
    if (!c.mic || !c.live) return;
    c.mic.stop();
    c.mic = undefined;
    setLevel(0); setPhase("finishing");
    let words: Word[] = [];
    try { words = learned(await c.live.stop()); } catch (e) { toast(explain(e)); }
    c.live = undefined;
    set({ listening: false });
    setPhase("idle");
    o.onDone(words, c.n / 16000, c.gone);
  };
  const pause = () => { r.current.paused = !paused; setPaused(!paused); };
  const latest = useRef(stop);
  latest.current = stop;
  useEffect(() => () => { r.current.gone = true; latest.current(); }, []);
  return { phase, text, /** False as soon as onDone has the words: the last text may be drawn only after that. */ going: () => !!r.current.live, level: paused ? 0 : level, sec, paused, pause, start, stop, toggle: () => (phase === "idle" ? start() : stop()) };
}

export type Listen = Omit<ReturnType<typeof useListen>, "toggle"> & { toggle: () => void };

export function MicButton({ l, small }: { l: Listen; small?: boolean }) {
  const on = l.phase === "on" || l.phase === "loading";
  return (
    <button type="button" class={"mic" + (on ? " on" : "") + (small ? " small" : "")} style={{ "--level": l.level }} disabled={l.phase === "finishing"}
      onClick={l.toggle} aria-label={t(on ? "stop" : "start")} aria-pressed={on}><Icon n={on ? "stop" : "mic"} s={small ? 22 : 36} fill={on} /></button>
  );
}
export function Status({ l, idle }: { l: Listen; idle: string }) {
  const s = l.phase === "idle" ? idle : l.phase === "finishing" ? t("finishing") : l.phase === "loading" ? t("loading") : l.paused ? t("paused")
    : l.text.lag > 4 ? t("behind", { n: Math.round(l.text.lag) }) : t("listening");
  return <p class={"status" + (l.phase === "on" && !l.paused ? " live" : "")} role="status">{s}</p>;
}
