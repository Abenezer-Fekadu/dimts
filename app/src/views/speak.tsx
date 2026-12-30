import { useEffect, useRef, useState } from "preact/hooks";
import { join } from "../text/words";
import { short } from "../text/subtitles";
import { toHtml, toText } from "../text/markdown";
import { t, whenText } from "../i18n";
import { ethiopian, offer, set, setPrefs, state, toast, useApp } from "../state";
import { back, here, leave, rename, replace, sheet } from "../nav";
import { ask, choose, copyRich, Icon, LangButton, MicButton, Page, Seg, shareText, Status, useListen, Weave } from "../ui";
import { TranslateButton, TranslateSheet } from "./translate";
import { Editor, type EditorApi } from "../editor";
import { put, uid, type Item } from "../store/db";
import { asksToRemind, parseWhen } from "../text/when";
import { corrections } from "../text/learn";
import { add } from "./home";
import { AudioStore, titleOf, wordsOf } from "../jobs";
import type { Word } from "../engine/types";

const DRAFT = "dimts-draft";
/** The text that waits to be continued. */
export const draft = () => localStorage.getItem(DRAFT)?.trim() ?? "";
const setDraft = (s: string) => { if (s.trim()) localStorage.setItem(DRAFT, s); else localStorage.removeItem(DRAFT); };
async function toLibrary(md: string): Promise<string> {
  const id = uid(), words = wordsOf(toText(md));
  await put("items", { id, kind: "dictation", title: titleOf(words), created: Date.now(), dur: 0, lang: state.prefs.lang, words, note: md, done: true } satisfies Item);
  setDraft("");
  set({ library: state.library + 1 });
  return id;
}
/** The page was left with a text on it. It is safe already; what should become of it? */
function leftBehind() {
  setTimeout(async () => {
    if (!draft() || here().startsWith("dictate") || sheet()) return;
    const a = await choose({ text: t("keepText"), more: snip(draft()), yes: t("save"), no: t("later"), other: t("discard") });
    if (a === "yes") { await toLibrary(draft()); toast(t("savedLibrary")); } else if (a === "other") setDraft("");
    set({ library: state.library + 1 });
  }, 320);
}
export const snip = (md: string, n = 90) => { const s = toText(md).replace(/\s+/g, " ").trim(); return "“" + (s.length > n ? s.slice(0, n).replace(/\s\S*$/, "") + "…" : s) + "”"; };

/** Talk, fix, send: a page that writes itself while you speak. */
export function Dictate({ mode }: { /** "go": listen right away. "on": continue the text that waits. */ mode?: string }) {
  const [waits, setWaits] = useState(() => (mode === "on" ? "" : draft())), used = useRef(!waits);
  const [md, setMd] = useState(() => (mode === "on" ? draft() : "")), api = useRef<EditorApi | null>(null);
  const l = useListen({ onDone: (w, _, left) => { if (!left) { heard.current += " " + join(w); const was = md; api.current?.settle(join(w)); if (asksToRemind(join(w))) reminder(join(w), was); } else { if (w.length) keep([md, join(w).replace(/\n+/g, "\n\n")].filter(Boolean).join(" ")); leftBehind(); } } });
  /** What the engine wrote, to see later which words were corrected. */
  const heard = useRef(""), now = useRef(md);
  now.current = md;
  /** "Remind me..." in the middle of a dictation. When that was all, there is no text to keep. */
  const reminder = async (s: string, was: string) => {
    const w = parseWhen(s, new Date(), ethiopian());
    if (!w || !await ask({ text: t("remindAsk"), more: `“${w.s || s}” · ${whenText(w.at, w.repeat)}`, yes: t("remindMe") })) return;
    await add(s);
    if (!was.trim()) { api.current?.load(""); keep(""); }
  };
  useEffect(() => () => { if (heard.current) offer(corrections(heard.current, toText(now.current))); }, []);
  const busy = l.phase !== "idle", has = !busy && !!md.trim();
  const keep = (s: string) => { setMd(s); setDraft(s); };
  useEffect(() => {
    if (!l.going() || (l.phase !== "on" && l.phase !== "finishing")) return;
    const said = join(l.text.words), open = join(l.text.open);
    api.current?.live(said, open);
    // should the phone close the app now, this much is still there
    if (said || open) setDraft([md, said, open].filter(Boolean).join(" "));
  }, [l.text]);
  // once: coming back here later must not open the microphone by itself
  useEffect(() => { if (mode) rename("dictate"); if (mode === "go" && !waits) l.start(); }, []);
  useEffect(() => () => { if (used.current && !l.going()) leftBehind(); }, []);
  const begin = (s: string) => { used.current = true; setMd(s); setWaits(""); if (mode === "go") l.start(); };
  const save = async () => {
    const s = md;
    offer(corrections(heard.current, toText(s)));
    heard.current = "";
    api.current?.load("");
    const id = await toLibrary(s);
    toast(t("saved"));
    replace("item/" + id);
  };
  const clear = async () => { if (await ask({ text: t("sureClear"), yes: t("clear"), danger: true })) { api.current?.load(""); keep(""); } };
  if (waits) return (
    <Page title={t("dictate")} up="" tone="dictate" action={<LangButton />}>
      <div class="waits"><Weave n={26} /><h2>{t("leftOff")}</h2><p>{snip(waits, 220)}</p>
        <button type="button" class="main big" onClick={() => begin(waits)}><Icon n={mode === "go" ? "mic" : "pen"} s={20} />{t("goOn")}</button>
        <div class="row"><button type="button" onClick={async () => { await toLibrary(waits); toast(t("savedLibrary")); begin(""); }}><Icon n="plus" s={20} />{t("startNew")}</button>
          <button type="button" class="quiet away" onClick={() => { setDraft(""); set({ library: state.library + 1 }); begin(""); }}><Icon n="trash" s={20} />{t("discard")}</button></div>
        <small>{t("startNewSub")}</small></div>
    </Page>
  );
  return (
    <Page title={t("dictate")} up="" dock tone="dictate" action={<LangButton busy={busy} />}>
      <Editor value={md} onChange={keep} hint={t("dictateHint")} label={t("transcript")} busy={busy} api={api}><button type="button" disabled={!has} onClick={clear} title={t("clear")} aria-label={t("clear")}><Icon n="trash" s={21} /></button></Editor>
      <div class="dock">
        <div class="marks">{["።", "፣", "፤", "፦", "?", "!"].map((m) => <button key={m} type="button" disabled={busy} onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()} onClick={() => api.current?.insert(m)}>{m}</button>)}</div>
        <div class="talk">
          <button type="button" class="round" disabled={!has} onClick={() => copyRich(toText(md), toHtml(md))}><Icon n="copy" /><small>{t("copy")}</small></button>
          <button type="button" class="round" disabled={!has} onClick={() => shareText(toText(md, true))}><Icon n="share" /><small>{t("share")}</small></button>
          <MicButton l={l} />
          <TranslateButton class="round" disabled={!has} />
          <button type="button" class="round" disabled={!has} onClick={save}><Icon n="save" /><small>{t("save")}</small></button>
        </div>
        <Status l={l} idle={t("tapTalk")} />
      </div>
      <TranslateSheet md={md} from={state.prefs.lang} put={async (s) => { const both = md.trim() + "\n\n---\n\n" + s; await back(); api.current?.load(both); keep(both); }} />
    </Page>
  );
}

/** Sound and text of a lecture, meeting or sermon, both saved as they come. */
export function Record() {
  const job = useRef<{ item: Item; audio: AudioStore; saved: number; chain: Promise<unknown> } | null>(null);
  const flow = useRef<HTMLDivElement>(null), [marks, setMarks] = useState<number[]>([]);
  const l = useListen({
    onSound: (x) => {
      const j = job.current ??= (() => {
        const id = uid();
        return { item: { id, kind: "recording", title: "", created: Date.now(), dur: 0, lang: state.prefs.lang, words: [], done: false, marks: [] } as Item, audio: new AudioStore(id), saved: -8, chain: Promise.resolve() };
      })();
      j.item.dur += x.length / 16000;
      j.chain = j.chain.then(() => j.audio.push(x)).catch(() => toast(t("eFull")));
      if (j.item.dur - j.saved > 8) { j.saved = j.item.dur; const now = { ...j.item, words: latest.current }; j.chain = j.chain.then(() => put("items", now)).catch(() => {}); }
    },
    onDone: async (words, _, left) => {
      const j = job.current;
      job.current = null;
      if (!j) return;
      await j.chain;
      await j.audio.finish();
      // no words although a while was recorded may be a failure: leave it to be run again
      await put("items", { ...j.item, words, done: words.length > 0 || j.item.dur < 5, title: titleOf(words) });
      set({ library: state.library + 1 });
      // Back from the finished recording goes to where the recording was started from
      if (left) toast(t("savedLibrary")); else replace("item/" + j.item.id);
    },
  });
  const latest = useRef<Word[]>([]), busy = l.phase !== "idle";
  latest.current = l.text.words;
  useEffect(() => { const f = flow.current; if (f) f.scrollTop = f.scrollHeight; }, [l.text]);
  const mark = () => { const i = job.current?.item; if (i) { i.marks = [...i.marks!, Math.max(0, i.dur - 2)]; setMarks(i.marks); toast(t("marked", { t: short(i.dur) })); } };
  return (
    <Page title={t("record")} up="" dock tone="record" action={<LangButton busy={busy} />}>
      <div class="stage"><p class="time">{short(l.sec)}</p><Weave n={29} level={l.level} on={busy} /><Status l={l} idle={t("recordReady")} /></div>
      <div class="flow" ref={flow} aria-live="off">
        {!busy && <ul class="tips"><li><Icon n="flag" />{t("tipMark")}</li><li><Icon n="play" />{t("tipTap")}</li><li><Icon n="box" />{t("recordHint")}</li></ul>}
        {l.text.words.length > 0 && join(l.text.words) + " "}<span class="open">{join(l.text.open)}</span>
      </div>
      <div class="dock"><div class="talk">
        <button type="button" class="round" disabled={l.phase !== "on"} onClick={mark}><Icon n="flag" /><small>{t("mark")}{marks.length > 0 && busy && ` ${marks.length}`}</small></button>
        <MicButton l={l} />
        <button type="button" class="round" disabled={l.phase !== "on"} aria-pressed={l.paused} onClick={l.pause}><Icon n={l.paused ? "play" : "pause"} /><small>{t(l.paused ? "resume" : "pause")}</small></button>
      </div><p class="status">{t("keepOpen")}</p></div>
    </Page>
  );
}

/** A screen to read a conversation from. */
export function Captions() {
  const { prefs } = useApp(), big = useRef<HTMLDivElement>(null);
  const [before, setBefore] = useState<Word[]>([]), all = useRef(before);
  const l = useListen({ onDone: (w) => { all.current = [...all.current, ...w, { text: "\n", start: 0, end: 0 }].slice(-600); setBefore(all.current); } });
  const words = l.phase === "idle" ? before : [...before, ...l.text.words].slice(-400);
  useEffect(() => { const b = big.current; if (b) b.scrollTop = b.scrollHeight; }, [l.text, before, prefs.capSize]);
  const save = async () => {
    const id = uid(), text = join(before);
    await put("items", { id, kind: "dictation", title: titleOf(before), created: Date.now(), dur: 0, lang: prefs.lang, words: before, note: text.replace(/\n+/g, "\n\n"), done: true } satisfies Item);
    set({ library: state.library + 1 });
    replace("item/" + id);
  };
  return (
    <div class="captions" data-color={prefs.capColor}>
      <div class="bar"><button type="button" class="icon" onClick={() => leave("")} aria-label={t("back")}><Icon n="back" /></button><h1>{t("captions")}</h1><LangButton busy={l.phase !== "idle"} /></div>
      <div class="big" ref={big} style={{ fontSize: prefs.capSize + "px" }} role="log" aria-live="polite">
        {!words.length && l.phase === "idle" && <p>{t("captionsHint")}</p>}
        {words.length > 0 && join(words).replace(/[^\n]$/, "$& ")}<span class="open">{l.phase === "idle" ? "" : join(l.text.open)}</span>
      </div>
      <div class="bar tune">
        <label><small>ሀ</small><input type="range" min="24" max="96" value={prefs.capSize} aria-label={t("size")} onInput={(e) => setPrefs({ capSize: +e.currentTarget.value })} /><b>ሀ</b></label>
        <Seg label={t("colors")} value={prefs.capColor} set={(capColor) => setPrefs({ capColor })} of={(["night", "sun", "paper"] as const).map((c) => [c, <span class={"dot " + c} role="img" aria-label={t(c)}>ሀ</span>] as const)} />
      </div>
      <div class="bar bottom"><Status l={l} idle={t("tapTalk")} /><MicButton l={l} /><button type="button" disabled={!before.length || l.phase !== "idle"} onClick={save}><Icon n="save" s={20} />{t("save")}</button></div>
    </div>
  );
}
