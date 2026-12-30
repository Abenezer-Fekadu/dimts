import { Fragment } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { items, get, parts, put, removeItem, type Item } from "../store/db";
import { cancelJob, dropAudio, importFile, rewrite } from "../jobs";
import { Act, ask, copyRich, Empty, FileButton, giveFile, Icon, Page, Seg, shareText, Sheet, textFile, type Tone } from "../ui";
import { day, explain, group, t } from "../i18n";
import { offer, set, setPrefs, spoken, state, toast, useApp } from "../state";
import { back, leave, openSheet, push, sheet, useSheet } from "../nav";
import { langName } from "../store/catalog";
import { keySentences, matches } from "../text/amharic";
import { cues, DEFAULTS, short, srt, transcript, vtt, type CueOptions } from "../text/subtitles";
import { dialogue, isBreak, join, retime, segments, type Segment } from "../text/words";
import { bells, toHtml, toPage, toText } from "../text/markdown";
import { around, makeNote, oneFix, swap } from "../text/note";
import { Editor, type EditorApi } from "../editor";
import { INTO, intoName, mark, translateItem } from "../translate";
import { Into, Note, Offline, TranslateButton } from "./translate";
import { wordsOf } from "../jobs";
import { shown } from "../lock";
import { FolderBar, folders, FolderSheet, moveTo } from "./folders";
import { takeForms } from "./forms";
import { pieces } from "../text/study";
import { Locked, setLocked } from "./private";
import { toPdf } from "../text/pdf";
import { corrections } from "../text/learn";
import { askWho, fromItem, nameOf, persons, WhoSheet } from "./voices";
import { levels, wav } from "../audio/adpcm";

export const ACCEPT = "audio/*,video/*,.ogg,.oga,.opus,.m4a,.mp3,.wav,.webm,.mkv,.mov,.mp4,.aac,.flac";
export async function open(files: File[]) {
  const forms = files.filter((f) => /\.dimtsform$/i.test(f.name));
  if (forms.length) { const f = await takeForms(forms); if (f) push("form/" + f); files = files.filter((x) => !forms.includes(x)); }
  let id = "";
  for (const f of files) try { id = await importFile(f); } catch (e) { toast(explain(e)); }
  if (id) { set({ library: state.library + 1 }); push(files.length > 1 ? "library" : "item/" + id); }
}

// kept between visits, so the list is there at once and Back lands where it was
let last: Item[] | null = null;
export function useItems() {
  const { library } = useApp(), [list, setList] = useState<Item[] | null>(last);
  useEffect(() => { let on = true; items().then((l) => { last = l; if (on) setList(l); }); return () => { on = false; }; }, [library]);
  return list;
}
const KIND = { dictation: "kDictation", recording: "kRecording", import: "kImport" } as const;
const TONE: Record<Item["kind"], Tone> = { dictation: "dictate", recording: "record", import: "file" }, ICON = { dictation: "words", recording: "mic", import: "file" };
const pct = (j: { sec: number; dur: number }) => Math.min(99, Math.round((100 * j.sec) / (j.dur || 1)));

export function Row({ i, to, found, q, picked, pick }: { i: Item; /** Another page than its own. */ to?: string; found?: { start: number; text: string }; q?: string; /** While choosing several: is this one of them? */ picked?: boolean; pick?: () => void }) {
  const job = useApp().jobs[i.id];
  const secret = !shown(i);
  const text = secret ? "" : found ? (q ? around(found.text, q) : found.text) : join(i.words.slice(0, 40)).replace(/\s+/g, " ");
  return (
    <a class={"item" + (picked ? " picked" : "")} data-tone={TONE[i.kind]} href={to ? "#/" + to : "#/item/" + i.id + (found && i.dur ? "/" + found.start : "")} role={picked === undefined ? undefined : "checkbox"} aria-checked={picked}
      onClick={(e) => { if (picked !== undefined) { e.preventDefault(); pick?.(); } }} onContextMenu={(e) => { if (pick) { e.preventDefault(); if (!picked) pick(); } }}>
      <span class="disc"><Icon n={picked ? "check" : secret ? "lock" : ICON[i.kind]} s={22} /></span>
      <span class="what">
        <strong>{i.pinned && <Icon n="pin" s={15} fill />}{secret ? t("private") : i.title || t(KIND[i.kind])}</strong>
        {text && <span class="snip">{found && i.dur > 0 && <b>{short(found.start)}</b>}{text}</span>}
        <small>{day(i.created)}{i.dur > 0 && " · " + short(i.dur)}{!job && !i.done && " · " + t("unfinished")}</small>
        {job && <span class="bead" style={{ "--part": pct(job) + "%" }}><i /></span>}
      </span>
    </a>
  );
}

type Show = "all" | Item["kind"] | "pinned" | "private";
let kept: { q: string; show: Show; folder: string } = { q: "", show: "all", folder: "" };
export function Library() {
  const list = useItems(), [q, setQ] = useState(kept.q), [show, setShow] = useState<Show>(kept.show), [folder, setFolder] = useState(kept.folder), { open: seen } = useApp();
  kept = { q, show, folder };
  const names = folders(list ?? []);
  // choosing several to delete: with "Select", or by holding one down. Back ends it
  const picking = useSheet("pick"), [ids, setIds] = useState<string[]>([]);
  useEffect(() => { if (!picking.open && !["ask", "folder", "pin"].includes(sheet() ?? "")) setIds([]); }, [picking.open]);
  const toggle = (id: string) => { if (!picking.open) picking.show(); setIds((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id])); };
  const choice = (id: string) => ({ pick: () => toggle(id), picked: picking.open ? ids.includes(id) : undefined });
  const chosen = useRef<Item[]>([]);
  if (ids.length) chosen.current = (list ?? []).filter((i) => ids.includes(i.id));
  const hide = async () => { const l = chosen.current; await setLocked(l, !l.every((i) => i.locked), (i) => put("items", i)); if (sheet() === "pick") await back(); };
  const remove = async () => {
    if (!await ask({ text: t("sureMany", { n: ids.length }), more: t("sureManySub"), yes: t("delete"), danger: true })) return;
    for (const id of ids) { cancelJob(id); await removeItem(id); }
    await back();
    set({ library: state.library + 1 });
    toast(t("deletedN", { n: ids.length }));
  };
  const some = useMemo(() => list?.filter((i) => (!folder || i.folder === folder) && (show === "all" || (show === "pinned" ? i.pinned : show === "private" ? i.locked : i.kind === show))) ?? null, [list, show, folder]);
  const segs = useMemo(() => new Map(list?.map((i) => [i.id, segments(i.words)])), [list]);
  const hits = useMemo((): { i: Item; found?: Segment }[] | null => {
    if (!some || !q.trim()) return null;
    return some.filter(shown).flatMap((i): { i: Item; found?: Segment }[] => {
      const s = (segs.get(i.id) ?? []).filter((x) => matches(x.text, q)).slice(0, 5);
      return s.length ? s.map((found) => ({ i, found })) : [i.title, toText(i.note ?? ""), ...Object.values(i.tr ?? {}).map((x) => join(x.words) + " " + toText(x.note ?? ""))].some((x) => matches(x, q)) ? [{ i }] : [];
    }).slice(0, 100);
  }, [some, segs, q, seen]);
  const days = useMemo(() => {
    const out: [string, Item[]][] = [], pins = some?.filter((i) => i.pinned) ?? [];
    if (pins.length) out.push([t("pinned"), pins]);
    for (const i of some ?? []) { if (i.pinned) continue; const g = group(i.created), l = out[out.length - 1]; if (l?.[0] === g) l[1].push(i); else out.push([g, [i]]); }
    return out;
  }, [some, state.prefs.ui]);
  return (
    <Page title={t("library")} wide action={<FileButton class="btn main" accept={ACCEPT} onFiles={open}><Icon n="plus" s={20} />{t("import")}</FileButton>}>
      {!!list?.length && <>
        <label class="search"><Icon n="search" s={20} /><input type="search" value={q} placeholder={t("search")} aria-label={t("search")} onInput={(e) => setQ(e.currentTarget.value)} /></label>
        <div class="bar filter"><Seg label={t("library")} value={show} set={setShow} of={[["all", t("all")], ["recording", t("fRecordings")], ["import", t("fFiles")], ["dictation", t("fNotes")], ["pinned", t("pinned")], ...(list.some((i) => i.locked) ? [["private", t("privates")] as const] : [])]} />{!picking.open && <button type="button" class="small" onClick={picking.show}><Icon n="task" s={18} />{t("select")}</button>}</div>
        {!picking.open && <FolderBar all={names} at={folder} go={setFolder} />}
      </>}
      {hits ? (hits.length ? <div class="list">{hits.map((h) => <Row key={h.i.id + (h.found?.start ?? "")} {...h} q={q} {...choice(h.i.id)} />)}</div> : <Empty art="file" title={t("nothingFound")} text={t("nothingFoundSub")} />)
        : days.length ? days.map(([name, l]) => <section key={name}><h2>{name}</h2><div class="list">{l.map((i) => <Row key={i.id} i={i} {...choice(i.id)} />)}</div></section>)
          : list && (list.length ? <Empty art="file" title={t("nothingHere")} text={t("nothingHereSub")} />
            : <Empty art="record" title={t("emptyTitle")} text={t("emptyLibrary")}><div class="row"><a class="btn main" href="#/record">{t("record")}</a><a class="btn" href="#/dictate">{t("dictate")}</a></div></Empty>)}
      {picking.open && <div class="pickbar" role="toolbar" aria-label={t("select")}>
        <button type="button" class="icon" onClick={picking.hide} aria-label={t("cancel")}><Icon n="x" /></button><strong aria-label={t("selected", { n: ids.length })}>{ids.length}</strong>
        <button type="button" class="small" onClick={() => { const l = [...new Set(hits ? hits.map((h) => h.i.id) : (some ?? []).map((i) => i.id))]; setIds(l.every((x) => ids.includes(x)) ? [] : l); }}>{t("all")}</button>
        <button type="button" class="icon" disabled={!ids.length} onClick={() => openSheet("folder")} aria-label={t("folderMove")}><Icon n="folder" /></button>
        <button type="button" class="icon" disabled={!ids.length} onClick={hide} aria-label={t("privateMake")}><Icon n="lock" /></button>
        <button type="button" class="icon main red" disabled={!ids.length} onClick={remove} aria-label={t("delete")}><Icon n="trash" /></button></div>}
      <FolderSheet all={names} pick={async (f) => { await moveTo(chosen.current, f); toast(t("saved")); if (sheet() === "pick") await back(); }} />
    </Page>
  );
}

const BARS = 36;
/** One slim line: play, the sound woven as a border of diamonds to move along in, the time. */
function Player({ url, loud, item, audio, now, setNow, tick, free }: { /** While it plays. */ tick: (n: number) => void; /** The person moved to another place. */ free: () => void; url: string; loud: number[]; item: Item; audio: { current: HTMLAudioElement | null }; now: number; setNow: (n: number) => void }) {
  const { prefs } = useApp(), [playing, setPlaying] = useState(false);
  const seek = (s: number) => { free(); const a = audio.current!; a.currentTime = Math.max(0, Math.min(item.dur, s)); setNow(a.currentTime); };
  useEffect(() => { if (audio.current) audio.current.playbackRate = prefs.rate; }, [prefs.rate, url]);
  const RATES = [1, 1.25, 1.5, 2, 0.75], at = Math.max(0, now);
  return (
    <div class="player">
      <audio ref={audio} src={url} preload="metadata" onTimeUpdate={(e) => tick(e.currentTarget.currentTime)} onPlay={(e) => { e.currentTarget.playbackRate = prefs.rate; setPlaying(true); }} onPause={() => setPlaying(false)} />
      <button type="button" class="playing" onClick={() => { const a = audio.current!; if (a.paused) a.play().catch(() => {}); else a.pause(); }} aria-label={t(playing ? "pause" : "play")}><Icon n={playing ? "pause" : "play"} s={22} fill={!playing} /></button>
      <button type="button" class="icon skip" onClick={() => seek(at - 10)} aria-label={t("back10")}><Icon n="back10" s={20} /></button>
      <div class="map" role="slider" tabIndex={0} aria-label={t("position")} aria-valuemin={0} aria-valuemax={Math.round(item.dur)} aria-valuenow={Math.round(at)} aria-valuetext={short(at)}
        onKeyDown={(e) => { const d = { ArrowLeft: -5, ArrowRight: 5 }[e.key]; if (d) { e.preventDefault(); seek(at + d); } }}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={(e) => { if (e.buttons) { const r = e.currentTarget.getBoundingClientRect(); seek(((e.clientX - r.left) / r.width) * item.dur); } }}
        onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); seek(((e.clientX - r.left) / r.width) * item.dur); }}>
        <div class="weave">{loud.map((v, k) => <i key={k} class={(k + 0.5) / BARS <= at / item.dur ? "past" : ""} style={{ "--n": 1 + 2 * Math.round(v * 2) }} />)}</div>
        {item.marks?.map((m) => <span key={m} class="flag" style={{ left: (100 * m) / item.dur + "%" }}><Icon n="flag" s={12} fill /></span>)}
      </div>
      <button type="button" class="icon skip" onClick={() => seek(at + 10)} aria-label={t("on10")}><Icon n="on10" s={20} /></button>
      <button type="button" class="rate" onClick={() => setPrefs({ rate: RATES[(RATES.indexOf(prefs.rate) + 1) % RATES.length] })} aria-label={t("speed")}><b>{prefs.rate}×</b><small>{short(playing || at > 0.5 ? at : item.dur)}</small></button>
    </div>
  );
}

const SIZES: Record<"tall" | "wide", CueOptions> = { tall: { lineChars: 18, lines: 2, maxSec: 3.5 }, wide: { ...DEFAULTS, lineChars: 38 } };
/** Typing is kept here: the page is drawn again many times a second while the recording plays. */
function Title({ now, hint, save }: { now: string; hint: string; save: (v: string) => void }) {
  const [v, setV] = useState(now);
  useEffect(() => setV(now), [now]);
  return <input class="title" value={v} placeholder={hint} aria-label={t("title")} onInput={(e) => setV(e.currentTarget.value)} onChange={() => v !== now && save(v)} />;
}

function Subtitles({ item, name: who, now, play, out }: { item: Item; name: (who: number) => string; now: number; play: (s: number) => void; out: (ext: string, text: string, type?: string) => void }) {
  const [size, setSize] = useState<"tall" | "wide">("tall"), list = useMemo(() => cues(item.words, { ...SIZES[size], name: who }), [item.words, item.names, size]);
  const cur = list.find((c) => now >= c.start && now < c.end) ?? list.find((c) => c.start >= now) ?? list[0];
  if (!list.length) return <p class="meta">{t("noSpeech")}</p>;
  return (
    <div class="subs">
      <div class="screens"><div class={"screen " + size}><p>{cur?.text}</p></div>
        <div class="side"><Seg label={t("subtitles")} value={size} set={setSize} of={[["tall", "TikTok · Reels"], ["wide", "YouTube"]]} /><p class="meta">{t("subsSub")}</p>
          <div class="row"><button type="button" class="main" onClick={() => out(".srt", srt(list), "application/x-subrip")}><Icon n="get" s={20} />.srt</button><button type="button" onClick={() => out(".vtt", vtt(list), "text/vtt")}><Icon n="get" s={20} />.vtt</button></div></div></div>
      <ol class="cues">{list.map((c) => <li key={c.start} class={c === cur && now >= 0 ? "now" : ""}><button type="button" onClick={() => play(c.start)}><b>{short(c.start)}</b><span>{c.text}</span></button></li>)}</ol>
    </div>
  );
}

type View = "text" | "note" | "subs";
export function ItemView({ id, at }: { id: string; at?: string }) {
  const { jobs, library } = useApp(), job = jobs[id];
  const [kept, setItem] = useState<Item | null>(() => last?.find((i) => i.id === id) ?? null), [to, setTo] = useState(""), [busy, setBusy] = useState(-1);
  // in another language it is the same recording with other words
  const tr = to ? kept?.tr?.[to] : undefined, item = useMemo(() => (kept && tr ? { ...kept, words: tr.words, note: tr.note, title: tr.title || kept.title } : kept), [kept, tr]);
  const [url, setUrl] = useState(""), [loud, setLoud] = useState<number[]>([]);
  const [asked, setAsked] = useState<[number, number] | null>(null), [now, setNow] = useState(-1), [only, setOnly] = useState(false), [editing, setEditing] = useState(-1), [view, setView] = useState<View>("text");
  const audio = useRef<HTMLAudioElement | null>(null), api = useRef<EditorApi | null>(null), menu = useSheet("menu"), out = useSheet("share"), fresh = useRef(kept);
  fresh.current = kept;
  useEffect(() => { let on = true; get<Item>("items", id).then((i) => { if (on) { if (i) setItem(i); else leave("library"); } }); return () => { on = false; }; }, [id, library]);
  useEffect(() => {
    if (!item?.dur || job) return;
    let u = "", on = true;
    parts<Uint8Array>("audio", id).then((p) => { if (on && p.length) { setLoud(levels(p, BARS)); setUrl((u = URL.createObjectURL(wav(p)))); } });
    return () => { on = false; setUrl(""); URL.revokeObjectURL(u); };
  }, [id, item?.dur, !!job]);
  const segs = useMemo(() => (item ? segments(item.words) : []), [item?.words]);
  const keys = useMemo(() => (segs.length >= 8 ? keySentences(segs.map((s) => s.text)) : []), [segs]);
  const show = (k: number) => document.getElementById("s" + k)?.scrollIntoView({ block: "center", behavior: "smooth" });
  useEffect(() => { if (at && segs.length) { const k = segs.findIndex((s) => s.start >= +at - 0.01); setNow(+at + 0.01); setTimeout(() => show(k), 60); } }, [at, segs.length > 0]);
  if (!item || !kept) return null;
  if (!shown(kept)) return <Locked />;

  /** Of the words, the notes and the title, those in the language on the screen change. */
  const change = (p: Partial<Item>) => save(tr ? { tr: { ...fresh.current!.tr, [to]: { ...fresh.current!.tr![to], ...p } } } : p);
  const save = (p: Partial<Item>) => { const n = { ...fresh.current!, ...p }; setItem((fresh.current = n)); put("items", n).then(() => set({ library: state.library + 1 })); };
  const play = (s: number) => { setOnly(false); const a = audio.current; if (a) { a.currentTime = Math.max(0, s - 0.15); a.play().catch(() => {}); setNow(a.currentTime); } };
  const edit = async (k: number, text: string) => {
    setEditing(-1);
    const s = segs[k];
    if (text.trim() === s.text) return;
    const old = item.words.slice(s.from, s.to).filter((w) => !isBreak(w));
    const words = [...item.words.slice(0, s.from), ...retime(old, text), ...item.words.slice(s.to)], fix = oneFix(s.text, text);
    change({ words });
    const more = fix ? words.filter((w) => swap(w.text, fix) !== w.text).length : 0;
    if (fix && more && await ask({ text: t("fixAll", { n: more }), more: `${fix[0]} → ${fix[1]}`, yes: t("fixAllYes") })) change({ words: words.map((w) => ({ ...w, text: swap(w.text, fix) })) });
    offer(corrections(s.text, text));
  };
  const parted = item.marks?.length ? pieces(item.marks, item.dur) : [];
  /** Playing only the marked moments: from the end of one to the start of the next. */
  const tick = (s: number) => {
    setNow(s);
    if (!only) return;
    if (parted.some(([a, z]) => s >= a - 0.5 && s < z)) return;
    const next = parted.find(([a]) => a > s);
    if (next && s > parted[0][0]) audio.current!.currentTime = next[0]; else { audio.current!.pause(); setOnly(false); }
  };
  const playMarks = () => { const a = audio.current; if (!a) return; if (only) { a.pause(); setOnly(false); return; } setOnly(true); a.currentTime = parted[0][0]; setNow(parted[0][0]); a.play().catch(() => {}); };
  const name = item.title || t(KIND[item.kind]), sound = item.dur > 0, who = (p: number) => nameOf(kept, p), several = persons(item).length > 1;
  // told apart: every way out of the app has the names
  const told = several ? dialogue(segs, who) : segs, plain = several ? transcript(told, false) : join(item.words);
  const make = () => makeNote({ title: name, when: day(item.created) + (sound ? " · " + short(item.dur) : ""), segs: told, keys, marks: item.marks, words: { marks: t("marks"), keys: t("keyPoints"), text: t("transcript") } });
  const md = item.note ?? (sound ? make() : plain.replace(/\n+/g, "\n\n"));
  /** What "share" and "copy" mean depends on what is on the screen. */
  const page = view === "note" || !sound;
  const file = (ext: string, text: string, type?: string) => giveFile(textFile(name + (tr ? "." + to : "") + ext, text, type));
  const remove = async () => {
    if (!await ask({ text: t("sureDelete"), more: t("sureDeleteSub"), yes: t("delete"), danger: true })) return;
    cancelJob(id); await leave("library"); await removeItem(id); await dropAudio(id); set({ library: state.library + 1 });
  };
  const redo = (lang: string, song = kept.song) => { setNow(-1); setTo(""); rewrite({ ...kept, lang, song, tr: undefined, names: undefined }); };
  const translate = async (code: string) => {
    if (busy >= 0) return;
    setBusy(0);
    try {
      const got = await translateItem(kept, segments(kept.words), code, setBusy);
      if (!await get<Item>("items", id)) return; // deleted meanwhile
      save({ tr: { ...fresh.current!.tr, [code]: got } });
      setNow(-1); setTo(code);
    } catch (e) { toast(explain(e)); }
    setBusy(-1);
  };
  const langs = INTO.map(([c]) => c).filter((c) => kept.tr?.[c]);
  const drop = () => { const { [to]: _, ...rest } = kept.tr!; setTo(""); save({ tr: rest }); };
  const again = async () => { if (await ask({ text: t("noteAgain"), more: t("noteAgainSub"), yes: t("noteAgainYes") })) api.current?.load(make()); };
  const note = (s: string) => { if (s !== fresh.current?.note) change(sound ? { note: s } : { note: s, words: wordsOf(toText(s)) }); };

  return (
    <Page title={<Title now={item.title} hint={t(KIND[item.kind])} save={(title) => change({ title })} />}
      sub={<>{day(item.created)}{sound && ` · ${short(item.dur)} · ${tr ? intoName(to) : langName(item.lang)}`}</>} up="library" tone={TONE[item.kind]}
      action={<><button type="button" class="icon" onClick={out.show} aria-label={t("share")} disabled={!plain && !item.note}><Icon n="share" /></button><button type="button" class="icon" onClick={menu.show} aria-label={t("more")}><Icon n="more" /></button></>}>
      {job ? <div class="notice"><p>{t(job.song ? "listenSong" : "working")} · {pct(job)}%</p><div class="bead" style={{ "--part": pct(job) + "%" }}><i /></div></div>
        : !item.done && <div class="notice"><p>{t("unfinished")}</p><button type="button" class="main" onClick={() => redo(item.lang)}>{t("again")}</button></div>}
      <div class="views">
        {sound && <Seg label={t("view")} value={view} set={setView} of={[["text", t("transcript")], ["note", t("note")], ["subs", t("subtitles")]]} />}
        {item.done && !job && plain && <TranslateButton class="small main" disabled={busy >= 0}>{t(busy >= 0 ? "translating" : "translate")}</TranslateButton>}
      </div>
      {item.done && !job && plain && (langs.length > 0 || busy >= 0 || !state.net) && <div class="tongues">
        {langs.length > 0 && <Seg label={t("translation")} value={tr ? to : ""} set={(c) => { setNow(-1); setTo(c); }} of={[["", t("original")], ...langs.map((c) => [c, intoName(c)] as const)]} />}
        {busy >= 0 && <div class="bead" role="progressbar" style={{ "--part": Math.max(5, busy * 100) + "%" }}><i /></div>}
        {tr && tr.of !== mark(kept) && <p class="nonet">{t("trStale")}<button type="button" class="small" disabled={!state.net || busy >= 0} onClick={() => translate(to)}>{t("trAgain")}</button></p>}
        <Offline />
      </div>}
      {item.done && !job && sound && !item.song && segs.length > 1 && view === "text" && <div class="nexts" role="group" aria-label={t("nextStep")}>
        <button type="button" onClick={() => { fromItem(id); push("who/" + id); }}><Icon n="voices" s={20} />{t("whoSaid")}</button>
        <button type="button" onClick={() => push("minutes/" + id)}><Icon n="people" s={20} />{t("minutes")}</button>
        <button type="button" onClick={() => push("study/" + id)}><Icon n="cards" s={20} />{t("study")}</button></div>}
      {page ? (job && sound ? null : <>
        <Editor key={id + view + to + (tr?.of ?? "")} value={md} onChange={note} hint={t("noteHint")} label={t("note")} api={api}>
          {sound && <button type="button" onClick={again} title={t("noteAgainYes")} aria-label={t("noteAgainYes")}><Icon n="spark" s={21} /></button>}</Editor></>)
        : view === "subs" ? <Subtitles item={item} name={who} now={now} play={play} out={file} />
          : <div class="read">
            {(keys.length > 0 || !!item.marks?.length) && <aside>
              {!!item.marks?.length && <div class="points marks"><h2>{t("marks")}</h2>{url && <button type="button" class="small" aria-pressed={only} onClick={playMarks}><Icon n={only ? "pause" : "play"} s={17} />{t(only ? "marksStop" : "marksPlay")}</button>}<ul>{item.marks.map((m) => { const k = segs.reduce((b, s, j) => (s.start <= m + 0.5 ? j : b), 0); return segs[k] && <li key={m}><button type="button" onClick={() => { play(segs[k].start); show(k); }}><b>{short(m)}</b>{segs[k].text}</button></li>; })}</ul></div>}
              {keys.length > 0 && <div class="points"><h2>{t("keyPoints")}</h2><ul>{keys.map((k) => <li key={k}><button type="button" onClick={() => { play(segs[k].start); show(k); }}>{segs[k].text}</button></li>)}</ul><p class="meta">{t("keyNote")}</p></div>}
            </aside>}
            <div class="text">
              {item.done && !segs.length ? <Empty art="record" title={t("noSpeech")} text={t("noSpeechSub")} /> : url && <p class="meta">{item.song && t("songNote") + " "}{t("tapToHear")}</p>}
              {segs.map((s, k) => editing === k
                ? <form class="seg edit" key={k} onSubmit={(e) => { e.preventDefault(); edit(k, (e.currentTarget.elements[0] as HTMLTextAreaElement).value); }}><textarea autoFocus rows={3} defaultValue={s.text} aria-label={t("edit")} />
                  <div class="row"><button type="submit" class="main">{t("done")}</button><button type="button" onClick={() => setEditing(-1)}>{t("cancel")}</button></div></form>
                : <Fragment key={k}>{several && s.who !== undefined && segs[k - 1]?.who !== s.who && <button type="button" class="turn" data-who={s.who % 6} disabled={!!tr} onClick={() => { setAsked([s.from, s.to]); askWho(); }}><i />{who(s.who)}</button>}<div id={"s" + k} class={"seg" + (s.para && !several ? " para" : "") + (now >= s.start && now < (segs[k + 1]?.start ?? s.end + 0.3) ? " now" : "")}>
                  <button type="button" class="line" disabled={!url} onClick={() => play(s.start)}><b>{short(s.start)}</b><span>{now >= s.start && now < s.end + 0.3
                    ? item.words.slice(s.from, s.to).filter((w) => !isBreak(w)).map((w, j, all) => [j && !w.join ? " " : "", <span key={j} class={now < w.start ? "" : now < (all[j + 1]?.start ?? Infinity) ? "said here" : "said"}>{w.text}</span>]) : s.text}</span></button>
                  {!job && <button type="button" class="icon" aria-label={t("edit")} onClick={() => setEditing(k)}><Icon n="pen" s={18} /></button>}
                </div></Fragment>)}
            </div>
          </div>}
      {url && <Player url={url} loud={loud} item={item} audio={audio} now={now} setNow={setNow} tick={tick} free={() => setOnly(false)} />}

      <Sheet name="menu" title={name}>
        <Act icon="pin" onClick={() => save({ pinned: !item.pinned })}>{t(item.pinned ? "unpin" : "pin")}</Act>
        {item.done && !job && !sound && plain && <Act icon="cards" sub={t("studySub")} onClick={() => push("study/" + id)}>{t("study")}</Act>}
        <Act icon="folder" sub={item.folder} onClick={() => openSheet("folder")}>{t("folderMove")}</Act>
        <Act icon="lock" sub={item.locked ? undefined : t("privateSub")} onClick={() => setLocked([fresh.current!], !item.locked, async (i) => save({ locked: i.locked }))}>{t(item.locked ? "privateUndo" : "privateMake")}</Act>
        {url && !job && spoken().map((l) => <Act key={l.code} icon="swap" sub={t("againSub")} onClick={() => redo(l.code)}>{t("againIn", { n: l.name })}</Act>)}
        {url && !job && <Act icon="wave" sub={t(item.song ? "againSub" : "isSongSub")} onClick={() => redo(item.lang, !item.song)}>{t(item.song ? "notSong" : "isSong")}</Act>}
        {tr && <Act icon="x" onClick={drop}>{t("trRemove")}</Act>}
        <Act icon="trash" danger onClick={remove}>{t("delete")}</Act>
      </Sheet>
      <WhoSheet item={kept} at={asked} save={save} />
      <FolderSheet all={folders(last ?? [])} now={kept.folder} pick={async (f) => { save({ folder: f || undefined }); if (f && !state.prefs.folders.includes(f)) setPrefs({ folders: [...state.prefs.folders, f] }); toast(t("saved")); }} />
      <Sheet name="translate" title={t("translateTo")}><Offline /><Into from={kept.lang} value={to} onPick={async (c) => { await back(); if (kept.tr?.[c]?.of === mark(kept)) setTo(c); else translate(c); }} /><Note /></Sheet>
      <Sheet name="share" title={t("share")}>
        <Act icon="share" sub={t("shareSub")} onClick={() => shareText(page ? toText(md, true) : plain, name)}>{t("shareText")}</Act>
        <Act icon="copy" sub={t("copySub")} onClick={() => (page ? copyRich(toText(md), toHtml(md)) : copyRich(plain, toHtml(plain.replace(/\n+/g, "\n\n"))))}>{t("copy")}</Act>
        <Act icon="file" sub={t("pdfSub")} onClick={async () => { toast(t("loading")); try { await giveFile(await toPdf(page ? md : `# ${name}\n\n${plain.replace(/\n+/g, "\n\n")}`, name, bells)); } catch (e) { toast(explain(e)); } }}>PDF</Act>
        <h3>{t("asFile")}</h3>
        <Act icon="words" sub=".md" onClick={() => file(".md", md, "text/markdown")}>{t("fileMd")}</Act>
        <Act icon="file" sub=".html" onClick={() => file(".html", toPage(md, name, tr ? to : item.lang), "text/html")}>{t("filePage")}</Act>
        <Act icon="list" sub=".txt" onClick={() => file(".txt", page ? toText(md) : plain)}>{t("plainText")}</Act>
        {sound && <Act icon="play" sub=".txt" onClick={() => file(".txt", transcript(told, true))}>{t("withTimes")}</Act>}
      </Sheet>
    </Page>
  );
}
