import { useEffect, useState } from "preact/hooks";
import { get, put, uid, type Field, type Item } from "../store/db";
import { findings, minutes, type Minutes } from "../text/minutes";
import type { LetterLang } from "../text/letters";
import { segments } from "../text/words";
import { toText } from "../text/markdown";
import { wordsOf } from "../jobs";
import { shown } from "../lock";
import { t } from "../i18n";
import { set, state, useApp } from "../state";
import { leave, replace } from "../nav";
import { LangButton, Page, Seg } from "../ui";
import { Answer } from "./forms";
import { nameOf, persons } from "./voices";
import { Locked } from "./private";

const EMPTY: Minutes = { title: "", day: "", place: "", present: "", topics: "", decided: "", todo: "", next: "" };
/** The minutes of a meeting: looked for in a recording, or filled in by voice alone. */
export function MinutesView({ id }: { id?: string }) {
  const { prefs } = useApp(), [item, setItem] = useState<Item | null>(null), [v, setV] = useState<Minutes>({ ...EMPTY, day: new Date().toLocaleDateString("sv") });
  const [lang, setLang] = useState<LetterLang>(prefs.ui === "am" || prefs.lang === "am" ? "am" : "en"), [found, setFound] = useState(false);
  useEffect(() => { if (id) get<Item>("items", id).then((i) => {
    if (!i) { leave("library"); return; }
    const named = i.names?.some(Boolean), who = persons(i).map((p) => i.names?.[p]?.trim()).filter(Boolean);
    // with names, "I will bring it" says who
    const f = findings(segments(i.words).map((s) => (named && s.who !== undefined ? nameOf(i, s.who) + ": " : "") + s.text));
    setItem(i); setLang(i.lang === "am" ? "am" : "en"); setFound(f.decided.length + f.todo.length > 0);
    setV({ ...EMPTY, title: i.title, present: [...new Set(who)].join("\n"), day: new Date(i.created).toLocaleDateString("sv"), topics: f.topics.join("\n"), decided: f.decided.join("\n"), todo: f.todo.join("\n") });
  }); }, [id]);
  if (id && !item) return null;
  if (item && !shown(item)) return <Locked />;
  const FIELDS: [keyof Minutes, Field["type"], boolean?][] = [["title", "text"], ["day", "date"], ["place", "text"], ["present", "text", true], ["topics", "text", true], ["decided", "text", true], ["todo", "text", true], ["next", "date"]];
  const LABEL = { title: "mTitle", day: "mDay", place: "mPlace", present: "mPresent", topics: "mTopics", decided: "mDecided", todo: "mTodo", next: "mNext" } as const;
  const make = async () => {
    const note = minutes({ ...v, title: v.title.trim(), place: v.place.trim(), day: v.day || new Date().toLocaleDateString("sv") }, lang), n = uid();
    // what comes from a private recording is private too
    await put("items", { id: n, kind: "dictation", title: (lang === "am" ? "ቃለ ጉባኤ" : "Minutes") + (v.title.trim() ? " · " + v.title.trim() : ""), created: Date.now(), dur: 0, lang, words: wordsOf(toText(note)), note, done: true, folder: item?.folder, locked: item?.locked } satisfies Item);
    set({ library: state.library + 1 });
    replace("item/" + n);
  };
  return (
    <Page title={t("minutes")} sub={item?.title} up={id ? "item/" + id : "tools"} tone="record" action={<LangButton busy={state.listening} />}>
      <p class="meta">{t(!id ? "minutesSub" : found ? "minutesFound" : "minutesNot")}</p>
      <div class="set"><strong>{t("letterIn")}</strong><Seg label={t("letterIn")} value={lang} set={setLang} of={[["am", "አማርኛ"], ["en", "English"]]} /></div>
      <div class="answers">{FIELDS.map(([k, type, lines], n) => <Answer key={k} k={n} lines={lines} f={{ id: "m-" + k, label: t(LABEL[k]), type }} value={v[k]} set={(s) => setV((o) => ({ ...o, [k]: s }))} />)}</div>
      <button type="button" class="main big" disabled={state.listening || !(v.title + v.present + v.topics + v.decided + v.todo).trim()} onClick={make}>{t("minutesMake")}</button>
    </Page>
  );
}
