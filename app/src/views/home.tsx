import { useEffect, useMemo, useState } from "preact/hooks";
import { get, put, type Item } from "../store/db";
import { wordsOf } from "../jobs";
import { t, whenText } from "../i18n";
import { ethiopian, set, state, toast, useApp } from "../state";
import { native } from "../engine/native";
import { shown } from "../lock";
import { allow, syncReminders } from "../reminders";
import { openSheet, useSheet } from "../nav";
import { following, ics, parseWhen, stamp, type Repeat } from "../text/when";
import { join } from "../text/words";
import { toText } from "../text/markdown";
import { addTask, drop, remind, tasks, tick, week, type Task } from "../text/tasks";
import { giveFile, Icon, MicButton, Seg, Sheet, textFile, useListen } from "../ui";

/** The note that tasks written on the home page go to. An ordinary note otherwise. */
export const TASKS = "tasks";
let line: Promise<unknown> = Promise.resolve();
export const change = (id: string, f: (note: string) => string) => (line = line.then(async () => {
  const old = await get<Item>("items", id), note = f(old?.note ?? "");
  if (!old && id !== TASKS) return;
  const i: Item = old ?? { id, kind: "dictation", title: t("tasks"), created: Date.now(), dur: 0, lang: state.prefs.lang, words: [], done: true };
  // only a written note is its own text: a recording keeps the words that were heard
  await put("items", { ...i, note, ...(i.dur ? {} : { words: wordsOf(toText(note)) }) });
  set({ library: state.library + 1 });
}).catch(() => {}));
/** Asks for notifications when they are needed for the first time, and says when it will ring. */
async function set_(at: number, repeat: Repeat) { toast((await allow()) || !native ? "⏰ " + t("remindSet", { t: whenText(at, repeat) }) : t("noNotify")); }
/** A new task. A time said with it becomes its reminder. */
export async function add(s: string) {
  if (!s.trim()) return;
  const w = parseWhen(s, new Date(), ethiopian()), what = w?.s || s;
  await change(TASKS, (n) => addTask(n, what + (w ? " " + stamp(w.at, w.repeat) : "")));
  if (w) await set_(w.at, w.repeat);
}

/** When to be reminded of a task: say it, pick one, or set the exact time. */
let task: Task | null = null;
function RemindSheet() {
  const open = useSheet("remind"), k = task, now = new Date(), H = (d: number, h: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, h).getTime();
  const [at, setAt] = useState(0), [repeat, setRepeat] = useState<Repeat>("");
  const l = useListen({ onDone: (w) => { const s = join(w), x = s && parseWhen(s, new Date(), ethiopian()); if (x) { setAt(x.at); setRepeat(x.repeat); } else toast(s ? t("remindNot", { t: s }) : t("noSpeech")); } });
  useEffect(() => { if (open.open && k) { setAt(k.at ? (k.repeat && k.at <= Date.now() ? following(k.at, k.repeat) : k.at) : Date.now() < H(0, 18) ? H(0, 18) : H(1, 9)); setRepeat(k.repeat ?? ""); } }, [open.open]);
  if (!k) return null;
  const quick = ([["in1h", Math.floor(Date.now() / 60000) * 60000 + 36e5], ["thisEvening", H(0, 19)], ["tomorrowMorning", H(1, 9)], ["inAWeek", H(7, 9)]] as const).filter(([, x]) => x > Date.now());
  const save = async (n: number) => { await open.hide(); await change(k.id, (note) => remind(note, k, n, repeat)); if (n) set_(n, repeat); };
  return (
    <Sheet name="remind" title={k.s}>
      <p class="whenis"><Icon n="bell" /><span><strong>{at > 0 && whenText(at, repeat)}</strong><small>{at > 0 && whenText(at, repeat, !ethiopian())}</small></span><MicButton l={l} small /></p>
      <p class="meta">{l.phase === "idle" ? t("remindSay") : join([...l.text.words, ...l.text.open]) || t(l.phase === "on" ? "listening" : "loading")}</p>
      <div class="chips">{quick.map(([name, x]) => <button type="button" key={name} aria-pressed={at === x} onClick={() => setAt(x)}>{t(name)}</button>)}</div>
      <input type="datetime-local" aria-label={t("reminder")} value={at > 0 ? stamp(at).slice(2).replace(" ", "T") : ""} onInput={(e) => { const n = new Date(e.currentTarget.value).getTime(); if (n) setAt(n); }} />
      <Seg label={t("reminder")} value={repeat} set={setRepeat} of={[["", t("remindOnce")], ["daily", t("everyDay")], ["weekly", t("weekly")]]} />
      {!native && <p class="nonet">{t("webRemind")}<button type="button" class="small" onClick={() => giveFile(textFile(k.s.slice(0, 40) + ".ics", ics(k.s, at, repeat), "text/calendar"))}>{t("toCalendar")}</button></p>}
      <div class="row end">{k.at && <button type="button" class="quiet away" onClick={() => save(0)}>{t("remindOff")}</button>}<button type="button" class="main" disabled={at <= Date.now()} onClick={() => save(at)}>{t("save")}</button></div>
    </Sheet>
  );
}

/** Everything still to do, from all notes, to tick off here; and a line to add more by voice or by hand. */
export function Todo({ list }: { list: Item[] }) {
  const [text, setText] = useState(""), [just, setJust] = useState<string[]>([]);
  const l = useListen({ onDone: (w) => add(join(w).replace(/\n+/g, " ")) }), busy = l.phase !== "idle";
  const all = useMemo(() => tasks(list.filter(shown)), [list, useApp().open]), key = (k: Task) => k.id + k.s;
  // what was ticked a moment ago stays in its place, so a wrong tap can be undone
  // what is due comes first, then what has a time today; the rest as it was written
  const soon = Date.now() + 864e5, rank = (k: Task) => (k.done || !k.at || k.at > soon ? 1e15 : k.at);
  const show = all.filter((k) => !k.done || just.includes(key(k))).sort((a, b) => rank(a) - rank(b)), open = all.filter((k) => !k.done).length;
  const flip = (k: Task) => { setJust(just.includes(key(k)) ? just : [...just, key(k)]); change(k.id, (n) => tick(n, k, !k.done)); if (k.repeat && k.at) toast(t("next1", { t: whenText(following(k.at, k.repeat), k.repeat) })); };
  useEffect(() => { syncReminders(); }, [list, useApp().prefs.ui]);
  return (
    <section class="todo">
      <div class="bar"><h2>{t("tasks")}{open > 0 && <span class="count">{open}</span>}</h2>{list.some((i) => i.id === TASKS) && <a href={"#/item/" + TASKS}>{t("all")}<Icon n="next" s={18} /></a>}</div>
      <div class="panel">
        <form onSubmit={(e) => { e.preventDefault(); add(text); setText(""); }}>
          <input value={busy ? join([...l.text.words, ...l.text.open]) || t(l.phase === "on" ? "listening" : "loading") : text} readOnly={busy} placeholder={t("taskHint")} aria-label={t("taskHint")} enterkeyhint="done" onInput={(e) => setText(e.currentTarget.value)} />
          {text.trim() && !busy ? <button type="submit" class="mic small" aria-label={t("add")}><Icon n="plus" s={22} /></button> : <MicButton l={l} small />}
        </form>
        {show.length > 0 && <ul>{show.slice(0, 5).map((k) => <li key={key(k)}><button type="button" role="checkbox" aria-checked={k.done} onClick={() => flip(k)}><i>{k.done && <Icon n="check" s={16} />}</i><span>{k.s}</span></button>
          <button type="button" class={"bell" + (k.at && !k.done ? (k.at <= Date.now() ? " due" : " set") : "")} aria-label={t("reminder")} onClick={() => { task = k; openSheet("remind"); }}><Icon n="bell" s={17} />{k.at && !k.done && whenText(k.at, k.repeat)}</button>
          {k.done && <button type="button" class="bell" aria-label={t("delete")} onClick={() => change(k.id, (n) => drop(n, k))}><Icon n="trash" s={17} /></button>}</li>)}</ul>}
        {show.length === 0 && <p class="meta">{t(all.length ? "tasksDone" : "tasksSub")}</p>}
      </div>
      <RemindSheet />
    </section>
  );
}

/** The week as a woven border: a column for each day, higher the more was written. */
export function Week({ list }: { list: Item[] }) {
  const days = useMemo(() => week(list.filter((i) => i.id !== TASKS)), [list]), top = Math.max(...days, 1), sum = days.reduce((a, b) => a + b, 0);
  const name = (k: number) => { const d = new Date(); d.setDate(d.getDate() - 6 + k); return t(("d" + d.getDay()) as "d0"); };
  // typing on a phone: some 30 words a minute; talking: some 100
  const min = Math.round(sum / 30 - sum / 100);
  return (
    <section class="week">
      <h2>{t("myWeek")}</h2>
      <div class="panel">
        <div class="days">{days.map((n, k) => <div key={k} class={k === 6 ? "today" : ""} title={String(n)}>
          <div class="cloth">{[2, 1, 0, 1, 2].map((r, j) => { const h = n ? 1 + Math.round((n / top) * 1.5) : 0; return <div key={j}>{[2, 1, 0, 1, 2].map((c, m) => <i key={m} class={n && r + c <= h ? (r + c === h ? "edge" : r + c ? "in" : "eye") : ""} />)}</div>; })}</div>
          <small>{name(k)}</small></div>)}</div>
        <p>{sum ? <><strong>{t("weekWords", { n: sum.toLocaleString("en") })}</strong>{min > 0 && <small>{t("weekSaved", { n: min })}</small>}</> : <small>{t("weekEmpty")}</small>}</p>
      </div>
    </section>
  );
}
