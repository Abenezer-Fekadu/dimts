import { render } from "preact";
import { useEffect, useState } from "preact/hooks";
import { explain, t, type Key } from "./i18n";
import { look, remember, set, setPacks, state, toast as say, useApp } from "./state";
import { native } from "./engine/native";
import { here, openSheet, phoneBack, push, sheet, startNav, tab, useRoute } from "./nav";
import { installed } from "./store/packs";
import { Ask, FileButton, Icon, LangButton, LangSheet, Sheet, Weave, type Tone } from "./ui";
import { Captions, Dictate, draft, Record, snip } from "./views/speak";
import { ACCEPT, ItemView, Library, open, Row, useItems } from "./views/library";
import { startReminders, syncReminders } from "./reminders";
import { TASKS, Todo, Week } from "./views/home";
import { startLock } from "./lock";
import { PinSheet } from "./views/private";
import { MinutesView } from "./views/minutes";
import { Voices } from "./views/voices";
import { Study } from "./views/study";
import { Letters, LetterView } from "./views/letters";
import { MoneyView } from "./views/money";
import { Pick, Tools } from "./views/tools";
import { FormEdit, Forms, FormView } from "./views/forms";
import { KeyboardPage, Notes, Settings, UpdateCard, useKeyboard, WhatsNew } from "./views/settings";
import { Setup, Tour } from "./views/tour";
import { takeShared } from "./jobs";
import { ENGINE_FILES } from "./engine/files";
import { startNet } from "./translate";
import { justUpdated, releases, startUpdates, type Release } from "./update";
import "./style.css";

const Art = {
  record: <svg viewBox="0 0 120 90"><circle cx="84" cy="52" r="46" opacity=".25" /><circle cx="84" cy="52" r="30" opacity=".45" /><circle cx="84" cy="52" r="14" /></svg>,
  file: <svg viewBox="0 0 120 90"><path d="M22 20h92v46H46L30 82V66h-8z" opacity=".3" /><path d="M36 43l6-6 6 6-6 6zM52 43l6-14 6 14-6 14zM68 43l6-9 6 9-6 9zM84 43l6-17 6 17-6 17z" /></svg>,
  captions: <svg viewBox="0 0 120 90"><path d="M14 14h100v62H14z" opacity=".25" /><path d="M26 34h52v9H26zM84 34h18v9H84zM26 52h24v9H26zM56 52h46v9H56z" /></svg>,
  money: <svg viewBox="0 0 120 90"><circle cx="86" cy="50" r="40" opacity=".28" /><circle cx="86" cy="50" r="29" opacity=".4" /><path d="M86 30l20 20-20 20-20-20z" /></svg>,
};
const Card = ({ n, to }: { n: "record" | "captions" | "money"; to: string }) => <a class="card" data-tone={n} href={"#/" + to}>{Art[n]}<strong>{t(n)}</strong><small>{t((n + "Sub") as Key)}</small></a>;

/** Android, until the voice keyboard is allowed. */
const KeyboardCard = () => useKeyboard() === "off" ? <a class="anyapp" href="#/keyboard"><span class="disc"><Icon n="keyboard" s={22} /></span><span><strong>{t("keyboardHome")}</strong><small>{t("keyboardHomeSub")}</small></span><Icon n="next" s={20} /></a> : null;

function Home() {
  const list = useItems(), recent = list?.filter((i) => i.id !== TASKS).slice(0, 3), h = new Date().getHours();
  return (
    <div class="page home wide">
      <div class="hero">
        <header><h1>{t(h < 12 ? "morning" : h < 17 ? "afternoon" : "evening")}</h1><LangButton /></header>
        <a class="speak" href="#/dictate/go"><Weave n={46} /><span class="mic"><Icon n="mic" s={34} /></span></a>
        <p><strong>{t("tapTalk")}</strong><span>{t("dictateSub")}</span></p>
        {draft() && <a class="resume" href="#/dictate/on"><Icon n="pen" s={18} /><span><strong>{t("goOn")}</strong> {snip(draft(), 50)}</span><Icon n="next" s={18} /></a>}
      </div>
      <main>
        <UpdateCard />
        <div class="cards">
          <Card n="record" to="record" />
          <FileButton class="card tone-file" accept={ACCEPT} onFiles={open}>{Art.file}<strong>{t("import")}</strong><small>{t("importSub")}</small></FileButton>
          <Card n="money" to="money" />
          <Card n="captions" to="captions" />
        </div>
        <KeyboardCard />
        {list && <Todo list={list} />}
        {!!recent?.length && <section><div class="bar"><h2>{t("recent")}</h2><a href="#/library">{t("all")}<Icon n="next" s={18} /></a></div><div class="list">{recent.map((i) => <Row key={i.id} i={i} />)}</div></section>}
        {list && <Week list={list} />}
      </main>
    </div>
  );
}

const TABS = [["home", "home", ""], ["library", "list", "library"], ["tools", "tools", "tools"], ["settings", "gear", "settings"]] as const;
const OF: Record<string, string> = { "": "home", item: "library", tools: "tools", money: "tools", forms: "tools", form: "tools", letters: "tools", letter: "tools", study: "tools", who: "tools", minutes: "tools", new: "settings", keyboard: "settings", tour: "settings" };
function Nav({ page }: { page: string }) {
  const at = OF[page] ?? page;
  const Tab = ({ k }: { k: number }) => { const [name, icon, to] = TABS[k]; return <button type="button" aria-current={at === name ? "page" : undefined} onClick={() => tab(to)}><span><Icon n={icon} /></span>{t(name)}</button>; };
  return (
    <nav aria-label={t("sections")} style={{ "--at": [0, 1, 3, 4][TABS.findIndex(([n]) => n === at)] ?? -9 }}>
      <button type="button" class="logo" onClick={() => tab("")}>ድምፅ<small>Dimts</small></button>
      <Tab k={0} /><Tab k={1} />
      <button type="button" class="now" onClick={() => push("dictate/go")} aria-label={t("dictate")}><span><Icon n="mic" s={28} /></span><b>{t("talk")}</b></button>
      <Tab k={2} /><Tab k={3} />
    </nav>
  );
}

/** Once after an update: what is different now. */
function News() {
  const [r, setR] = useState<Release | null>(null);
  useEffect(() => { if (state.packs?.length && justUpdated()) releases().then(([x]) => { if (x && !sheet()) { setR(x); openSheet("news"); } }); }, []);
  return r && <Sheet name="news" title={t("whatsNew")}><Notes r={r} /></Sheet>;
}

/** After a correction: the app offers to get it right by itself next time. */
function LearnCard() {
  const { learn } = useApp(), [f] = learn;
  if (!f) return null;
  const next = () => set({ learn: state.learn.slice(1) });
  return <div class="learn" role="alertdialog" aria-label={t("learnAsk")}><Icon n="spark" /><div><strong>{t("learnAsk")}</strong><p><s>{f[0]}</s> <Icon n="next" s={14} /> <b>{f[1]}</b></p><small>{t("learnSub", { a: f[0], b: f[1] })}</small></div>
    <div class="row end"><button type="button" class="small quiet" onClick={next}>{t("learnNo")}</button><button type="button" class="small main" onClick={() => { remember(f); next(); }}>{t("learnYes")}</button></div></div>;
}

const TONES: Record<string, Tone> = { dictate: "dictate", record: "record", captions: "captions", forms: "forms", form: "forms", money: "dictate" };
function App() {
  const { packs, toast, prefs } = useApp(), [page, a, b] = useRoute();
  useEffect(() => { installed().then(setPacks, () => setPacks([])); }, []);
  // something was shared to the app while it was closed, or just now
  useEffect(() => {
    if (!packs?.length) return;
    const take = () => takeShared().then((f) => { if (f.length) open(f); }).catch((e) => console.warn(explain(e)));
    if (new URLSearchParams(location.search).has("shared")) { history.replaceState(history.state, "", location.pathname + location.hash); take(); }
    addEventListener("dimts-shared", take);
    return () => removeEventListener("dimts-shared", take);
  }, [packs?.length]);
  const { library } = state;
  useEffect(() => { if (packs?.length) syncReminders(); }, [library, !packs?.length, prefs.ui]);
  // from the long first page into the app
  useEffect(() => { if (packs?.length) scrollTo(0, 0); }, [!packs?.length]);
  // the phone's clock lies on the page: dark on light pages, white on green and dark ones
  useEffect(() => {
    const dark = matchMedia("(prefers-color-scheme: dark)"), f = () => {
      const night = prefs.theme === "dark" || (prefs.theme === "auto" && dark.matches);
      native?.barIcons(!!packs?.length && page !== "" && (page === "captions" ? prefs.capColor !== "night" : !night));
    };
    f();
    dark.addEventListener("change", f);
    return () => dark.removeEventListener("change", f);
  }, [page, prefs.theme, prefs.capColor, !packs?.length]);
  if (!packs) return null;
  const top = ["", "library", "tools", "settings"].includes(page);
  return (
    <>
      {!packs.length ? <Setup /> : <div class={"app" + (top ? "" : " deep") + (page === "captions" ? " full" : "")} data-tone={TONES[page]}>
        <Nav page={page} />
        {page === "dictate" ? <Dictate mode={a} /> : page === "record" ? <Record /> : page === "captions" ? <Captions /> : page === "library" ? <Library />
          : page === "item" ? <ItemView key={a} id={a} at={b} /> : page === "tools" ? <Tools /> : page === "money" ? <MoneyView key={a} who={a} /> : page === "letters" ? <Letters /> : page === "forms" ? <Forms /> : page === "form" ? (a === "new" ? <FormEdit key="new" /> : b === "edit" ? <FormEdit key={a} id={a} /> : <FormView key={a} id={a} />)
            : page === "letter" ? <LetterView key={a} id={a} /> : page === "study" ? (a ? <Study key={a} id={a} /> : <Pick tool="study" />) : page === "who" ? (a ? <Voices key={a} id={a} /> : <Pick tool="who" />) : page === "minutes" ? <MinutesView key={a ?? "new"} id={a || undefined} /> : page === "settings" ? <Settings /> : page === "new" ? <WhatsNew /> : page === "keyboard" ? <KeyboardPage /> : page === "tour" ? <Tour /> : <Home />}
        <PinSheet /><LangSheet /><News /><LearnCard />
      </div>}
      <Ask />
      <div class={"toast" + (toast ? " up" : "")} role="status">{toast}</div>
    </>
  );
}
startNav();
/** With a real keyboard. F2 works while writing too; the others only outside of text. */
addEventListener("keydown", (ev) => {
  const e = ev as KeyboardEvent;
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.repeat || !state.packs?.length) return;
  const at = e.target as HTMLElement, writing = at.matches?.("input,textarea,select,[contenteditable]"), page = here().split("/")[0];
  const did = () => e.preventDefault();
  if (e.key === "Escape") {
    if (sheet()) { did(); phoneBack(() => {}); } else if (writing) at.blur(); else if (here() && !state.listening && !document.fullscreenElement) { did(); phoneBack(() => {}); }
  } else if (sheet()) return;
  else if (e.key === "F2") {
    did();
    if (["dictate", "record", "captions"].includes(page)) document.querySelector<HTMLElement>(".page button.mic")?.click();
    else if (!state.listening) push("dictate/go");
  } else if (writing || state.listening) return;
  else if (/^Digit[1-4]$/.test(e.code) && !e.shiftKey) { did(); tab(TABS[+e.code[5] - 1][2]); }
  else if (e.key === "/") { did(); tab("library").then(() => setTimeout(() => document.querySelector<HTMLElement>(".search input")?.focus(), 80)); }
});
window.dimtsBack = () => phoneBack(() => say(t("pressAgain")));
startNet();
startReminders();
startLock();
look();
render(<App />, document.getElementById("app")!);
startUpdates(ENGINE_FILES);
// closing the tab in the middle of a recording deserves a question
addEventListener("beforeunload", (e) => { if (state.listening) e.preventDefault(); });
