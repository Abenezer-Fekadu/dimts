import { useEffect, useRef, useState } from "preact/hooks";
import { join } from "../text/words";
import { short } from "../text/subtitles";
import { toHtml, toText } from "../text/markdown";
import { t } from "../i18n";
import { set, setPrefs, state, toast, useApp } from "../state";
import { back, leave, rename, replace } from "../nav";
import { ask, copyRich, Icon, LangButton, MicButton, Page, Seg, shareText, Status, useListen, Weave } from "../ui";
import { TranslateButton, TranslateSheet } from "./translate";
import { Editor, type EditorApi } from "../editor";
import { put, uid, type Item } from "../store/db";
import { AudioStore, titleOf, wordsOf } from "../jobs";
import type { Word } from "../engine/types";

const DRAFT = "dimts-draft";
/** Talk, fix, send: a page that writes itself while you speak. */
export function Dictate({ go }: { /** Listen right away. */ go?: boolean }) {
  const [md, setMd] = useState(() => localStorage.getItem(DRAFT) || ""), api = useRef<EditorApi | null>(null);
  const l = useListen({ onDone: (w, _, left) => { if (!left) api.current?.settle(join(w)); else if (w.length) keep([md, join(w).replace(/\n+/g, "\n\n")].filter(Boolean).join(" ")); } });
  const busy = l.phase !== "idle", has = !busy && !!md.trim();
  const keep = (s: string) => { setMd(s); localStorage.setItem(DRAFT, s); };
  useEffect(() => { if (l.going() && (l.phase === "on" || l.phase === "finishing")) api.current?.live(join(l.text.words), join(l.text.open)); }, [l.text]);
  // once: coming back here later must not open the microphone by itself
  useEffect(() => { if (go) { rename("dictate"); l.start(); } }, []);
  const save = async () => {
    const id = uid(), words = wordsOf(toText(md));
    await put("items", { id, kind: "dictation", title: titleOf(words), created: Date.now(), dur: 0, lang: state.prefs.lang, words, note: md, done: true } satisfies Item);
    set({ library: state.library + 1 });
    api.current?.load("");
    toast(t("saved"));
    replace("item/" + id);
  };
  const clear = async () => { if (await ask({ text: t("sureClear"), yes: t("clear"), danger: true })) { api.current?.load(""); keep(""); } };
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
