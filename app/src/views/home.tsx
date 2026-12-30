import { useMemo, useState } from "preact/hooks";
import { get, put, type Item } from "../store/db";
import { wordsOf } from "../jobs";
import { t } from "../i18n";
import { set, state } from "../state";
import { join } from "../text/words";
import { toText } from "../text/markdown";
import { addTask, tasks, tick, week, type Task } from "../text/tasks";
import { Icon, MicButton, useListen } from "../ui";

/** The note that tasks written on the home page go to. An ordinary note otherwise. */
export const TASKS = "tasks";
let line: Promise<unknown> = Promise.resolve();
const change = (id: string, f: (note: string) => string) => (line = line.then(async () => {
  const old = await get<Item>("items", id), note = f(old?.note ?? "");
  if (!old && id !== TASKS) return;
  const i: Item = old ?? { id, kind: "dictation", title: t("tasks"), created: Date.now(), dur: 0, lang: state.prefs.lang, words: [], done: true };
  // only a written note is its own text: a recording keeps the words that were heard
  await put("items", { ...i, note, ...(i.dur ? {} : { words: wordsOf(toText(note)) }) });
  set({ library: state.library + 1 });
}).catch(() => {}));
const add = (s: string) => { if (s.trim()) change(TASKS, (n) => addTask(n, s)); };

/** Everything still to do, from all notes, to tick off here; and a line to add more by voice or by hand. */
export function Todo({ list }: { list: Item[] }) {
  const [text, setText] = useState(""), [just, setJust] = useState<string[]>([]);
  const l = useListen({ onDone: (w) => add(join(w).replace(/\n+/g, " ")) }), busy = l.phase !== "idle";
  const all = useMemo(() => tasks(list), [list]), key = (k: Task) => k.id + k.s;
  // what was ticked a moment ago stays in its place, so a wrong tap can be undone
  const show = all.filter((k) => !k.done || just.includes(key(k))), open = all.filter((k) => !k.done).length;
  const flip = (k: Task) => { setJust(just.includes(key(k)) ? just : [...just, key(k)]); change(k.id, (n) => tick(n, k, !k.done)); };
  return (
    <section class="todo">
      <div class="bar"><h2>{t("tasks")}{open > 0 && <span class="count">{open}</span>}</h2>{list.some((i) => i.id === TASKS) && <a href={"#/item/" + TASKS}>{t("all")}<Icon n="next" s={18} /></a>}</div>
      <div class="panel">
        <form onSubmit={(e) => { e.preventDefault(); add(text); setText(""); }}>
          <input value={busy ? join([...l.text.words, ...l.text.open]) || t(l.phase === "on" ? "listening" : "loading") : text} readOnly={busy} placeholder={t("taskHint")} aria-label={t("taskHint")} enterkeyhint="done" onInput={(e) => setText(e.currentTarget.value)} />
          {text.trim() && !busy ? <button type="submit" class="mic small" aria-label={t("add")}><Icon n="plus" s={22} /></button> : <MicButton l={l} small />}
        </form>
        {show.length > 0 && <ul>{show.slice(0, 5).map((k) => <li key={key(k)}><button type="button" role="checkbox" aria-checked={k.done} onClick={() => flip(k)}><i>{k.done && <Icon n="check" s={16} />}</i><span>{k.s}</span></button></li>)}</ul>}
        {show.length === 0 && <p class="meta">{t(all.length ? "tasksDone" : "tasksSub")}</p>}
      </div>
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
