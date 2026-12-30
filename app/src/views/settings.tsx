import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { native } from "../engine/native";
import { backup, restore } from "../store/backup";
import { items, used } from "../store/db";
import { day, explain, pick, t, UI, type Key } from "../i18n";
import { ethiopian, set, setPrefs, spoken, state, toast, useApp } from "../state";
import { FileButton, giveFile, Icon, Page, Seg, Switch, Weave } from "../ui";
import { inline } from "../text/markdown";
import { check, install, lastCheck, releases, type Release } from "../update";
import { lock, unlock } from "../lock";
import { mb, Packs } from "./packs";

const Group = ({ icon, title, sub, children }: { icon: string; title: string; sub?: string; children: ComponentChildren }) => (
  <section class="group"><div class="name"><span class="disc"><Icon n={icon} s={20} /></span><div><h2>{title}</h2>{sub && <p class="meta">{sub}</p>}</div></div><div class="in">{children}</div></section>
);
const Line = ({ title, sub, children }: { title: string; sub?: string; children: ComponentChildren }) => <div class="set"><div><strong>{title}</strong>{sub && <small>{sub}</small>}</div>{children}</div>;
export const UiLang = () => {
  const { prefs } = useApp();
  return <label class="pickui"><Icon n="globe" s={18} /><select aria-label={t("appLang")} value={prefs.ui} onChange={(e) => setPrefs({ ui: e.currentTarget.value as typeof prefs.ui })}>{UI.map(([c, name]) => <option key={c} value={c}>{name}</option>)}</select><Icon n="down" s={16} /></label>;
};

/** Android: the voice keyboard: off, on or chosen. It changes in the phone's settings, so look again on coming back. */
export function useKeyboard() {
  const [s, setS] = useState("");
  useEffect(() => {
    if (!native) return;
    const look = () => { if (!document.hidden) native!.keyboard().then(setS); };
    look();
    addEventListener("focus", look);
    document.addEventListener("visibilitychange", look);
    return () => { removeEventListener("focus", look); document.removeEventListener("visibilitychange", look); };
  }, []);
  return s;
}
/** Setting it up once, and trying it, step by step. */
export function KeyboardPage() {
  const s = useKeyboard(), box = useRef<HTMLTextAreaElement>(null);
  const Step = ({ n, done, children }: { n: 1 | 2 | 3; done?: boolean; children?: ComponentChildren }) => <li class={done ? "done" : ""}><i><b>{done ? <Icon n="check" s={18} /> : n}</b></i><div><h2>{t(`kb${n}`)}</h2><p class="meta">{t(`kb${n}Sub`)}</p>{children}</div></li>;
  return <Page title={t("keyboard")} sub={t("keyboardSub")} up="settings">
    <ol class="steps">
      {Step({ n: 1, done: !!s && s !== "off", children: s === "off" && <button type="button" class="main" onClick={() => native!.keyboardSetup()}>{t("keyboardOn")}</button> })}
      {Step({ n: 2, done: s === "chosen", children: s === "on" && <button type="button" class="main" onClick={() => { box.current?.focus(); native!.keyboardSetup(); }}>{t("keyboardPick")}</button> })}
      {Step({ n: 3, children: !!s && s !== "off" && <textarea ref={box} rows={3} placeholder={t("kbTry")} aria-label={t("kbTry")} /> })}
    </ol>
  </Page>;
}
function Keyboard() {
  const s = useKeyboard();
  return <Group icon="keyboard" title={t("keyboard")} sub={t("keyboardSub")}><a class={"btn" + (s === "off" ? " main" : "")} href="#/keyboard">{t(s === "off" ? "keyboardOn" : "kbShow")}</a></Group>;
}
/** With a real keyboard. */
const Keys = () => <Group icon="keyboard" title={t("keys")}><dl class="keys">{([["F2", "keyTalk"], ["1 2 3 4", "keyTabs"], ["/", "search"], ["Esc", "back"]] as const).map(([k, name]) => <div key={k}><dt>{k.split(" ").map((x) => <kbd key={x}>{x}</kbd>)}</dt><dd>{t(name)}</dd></div>)}</dl></Group>;

export const Notes = ({ r }: { r: Release }) => {
  return <article class="release"><h2>{pick(r.title)}</h2><p class="meta">{t("version")} {r.version} · {day(+new Date(r.date + "T12:00"), false)}</p>
    <ul>{pick(r.notes).map((n) => <li key={n} dangerouslySetInnerHTML={{ __html: inline(n) }} />)}</ul></article>;
};
export function WhatsNew() {
  const [list, setList] = useState<Release[]>([]);
  useEffect(() => { releases().then(setList); }, []);
  return <Page title={t("whatsNew")} up="settings"><div class="releases">{list.map((r) => <Notes key={r.version} r={r} />)}</div></Page>;
}
export function UpdateCard() {
  const { update: u } = useApp();
  if (!u) return null;
  const go = () => install().catch((e) => toast(explain(e)));
  return <div class="update"><Weave n={11} still /><div><strong>{t(u.ready ? "updateReady" : "updateNew")}{u.version && ` · ${u.version}`}</strong>
    {u.notes && <ul>{pick(u.notes.notes).slice(0, 3).map((n) => <li key={n} dangerouslySetInnerHTML={{ __html: inline(n) }} />)}</ul>}
    {u.got !== undefined ? <div class="bead" style={{ "--part": Math.round(u.got * 100) + "%" }}><i /></div> : <button type="button" onClick={go}>{t(u.ready ? "updateRestart" : "updateGet")}</button>}</div></div>;
}
function Updates() {
  const { prefs, update } = useApp(), [busy, setBusy] = useState(false), [when, setWhen] = useState(lastCheck());
  const look = async () => { setBusy(true); const ok = await check(); setBusy(false); setWhen(lastCheck()); toast(!ok ? t("eNet") : state.update ? t("updateNew") : t("upToDate")); };
  return <Group icon="get" title={t("updates")} sub={`${t("version")} ${__VERSION__}`}>
    {update && <UpdateCard />}
    {!native && <Line title={t("autoUpdate")} sub={t("autoUpdateSub")}><Switch label={t("autoUpdate")} on={prefs.autoUpdate} set={(autoUpdate) => setPrefs({ autoUpdate })} /></Line>}
    <Line title={t("checkUpdate")} sub={when ? t("checked", { t: day(when) }) : undefined}><button type="button" class="small" disabled={busy} onClick={look}>{t(busy ? "checking" : "check")}</button></Line>
    <a class="act" href="#/new"><Icon n="spark" /><span>{t("whatsNew")}</span><Icon n="next" s={20} /></a>
  </Group>;
}
function Data() {
  const { library } = useApp(), [n, setN] = useState(0), [size, setSize] = useState(0), [sound, setSound] = useState(false), [busy, setBusy] = useState(false);
  useEffect(() => { items().then((l) => setN(l.length)); used().then(setSize); }, [library]);
  const save = async () => { setBusy(true); try { await giveFile(await backup(state.prefs.words, sound, state.prefs.fixes)); } catch (e) { toast(explain(e)); } setBusy(false); };
  const bring = async ([f]: File[]) => {
    try {
      const r = await restore(f);
      if (r.words && !state.prefs.words) setPrefs({ words: r.words });
      if (r.fixes?.length) setPrefs({ fixes: [...state.prefs.fixes, ...r.fixes.filter((f) => !state.prefs.fixes.some((x) => x[0] === f[0]))] });
      set({ library: state.library + 1 });
      toast(t("restored", { n: r.items, f: r.forms }));
    } catch (e) { toast(explain(e)); }
  };
  return <Group icon="box" title={t("backup")} sub={t("backupSub")}>
    <Line title={t("backupSound")} sub={t("backupSoundSub")}><Switch label={t("backupSound")} on={sound} set={setSound} /></Line>
    <div class="row"><button type="button" class="main" disabled={busy} onClick={save}>{t(busy ? "loading" : "backupSave")}</button><FileButton class="btn" onFiles={bring}>{t("backupRestore")}</FileButton></div>
    {state.prefs.pin && <p class="meta">{t("backupPrivate")}</p>}
    <p class="meta">{t("space", { n, m: mb(size) })}</p>
  </Group>;
}

export function Settings() {
  const { prefs, packs } = useApp(), speech = spoken();
  const Look = ({ v, name }: { v: typeof prefs.theme; name: Key }) => <button type="button" class={"look " + v} aria-pressed={prefs.theme === v} onClick={() => setPrefs({ theme: v })}><i /><span>{t(name)}</span></button>;
  return (
    <Page title={t("settings")}>
      <Group icon="globe" title={t("speech")} sub={t("speechSub")}>
        {speech.length > 1 && <Seg label={t("speech")} value={prefs.lang} set={(lang) => setPrefs({ lang })} of={speech.map((l) => [l.code, l.name] as const)} />}
        <Packs key={packs?.join()} />
      </Group>
      {native && <Keyboard />}
      {matchMedia("(hover: hover) and (pointer: fine)").matches && <Keys />}
      <Group icon="moon" title={t("appearance")}>
        <Line title={t("appLang")}><UiLang /></Line>
        <div class="looks"><Look v="auto" name="themeAuto" /><Look v="light" name="themeLight" /><Look v="dark" name="themeDark" /></div>
        <Line title={t("etClock")} sub={t("etClockSub", { t: day(Date.now()) })}><Switch label={t("etClock")} on={ethiopian()} set={(et) => setPrefs({ et })} /></Line>
        <Line title={t("size")}><Seg label={t("size")} value={prefs.text} set={(text) => setPrefs({ text })} of={[[0.9, <span style={{ fontSize: "0.8em" }}>ሀ</span>], [1, "ሀ"], [1.15, <span style={{ fontSize: "1.2em" }}>ሀ</span>], [1.3, <span style={{ fontSize: "1.4em" }}>ሀ</span>]]} /></Line>
      </Group>
      <Group icon="star" title={t("myWords")} sub={t("myWordsSub")}>
        <textarea rows={4} value={prefs.words} placeholder={t("myWordsHint")} aria-label={t("myWords")} onInput={(e) => setPrefs({ words: e.currentTarget.value })} />
        {prefs.fixes.length > 0 && <div class="fixes"><h3>{t("learned")}</h3><ul>{prefs.fixes.map((f) => <li key={f[0]}><span><s>{f[0]}</s> <Icon n="next" s={14} /> <b>{f[1]}</b></span><button type="button" class="icon" aria-label={t("remove")} onClick={() => setPrefs({ fixes: prefs.fixes.filter((x) => x !== f) })}><Icon n="x" s={18} /></button></li>)}</ul></div>}
      </Group>
      <Group icon="spark" title={t("power")} sub={t("powerSub")}>
        <Seg label={t("power")} value={prefs.power} set={(power) => setPrefs({ power })} of={(["auto", "on", "off"] as const).map((v) => [v, t(v)] as const)} />
      </Group>
      {prefs.pin && <Group icon="lock" title={t("privates")} sub={t("privateSub")}><div class="row">
        <button type="button" onClick={async () => { const old = prefs.pin; if (state.open) lock(); if (await unlock()) { setPrefs({ pin: undefined }); set({ open: false }); if (!await unlock()) { setPrefs({ pin: old }); set({ open: true }); } } }}>{t("pinChange")}</button>
        {state.open && <button type="button" onClick={lock}><Icon n="lock" s={18} />{t("lockNow")}</button>}</div></Group>}
      <Data />
      <Updates />
      <Group icon="check" title={t("about")} sub={t("privacy")}>
        <a class="act" href="#/tour"><Icon n="play" /><span>{t("tour")}</span><Icon n="next" s={20} /></a>
        <a class="act" href="https://github.com/Abenezer-Fekadu/dimts" target="_blank" rel="noreferrer"><Icon n="swap" /><span>{t("source")}</span><Icon n="next" s={20} /></a>
        <p class="meta">tinyasr (Apache-2.0) · Silero VAD (MIT)</p>
      </Group>
    </Page>
  );
}
