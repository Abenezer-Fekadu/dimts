import { useEffect, useState } from "preact/hooks";
import { deals, dropDeal, dropDeals, saveDeal } from "../store/money";
import { balances, KINDS, sameWho, sentences, sign, total, understand, type Deal, type MoneyKind } from "../text/money";
import { fromEthiopian, toEthiopian } from "../text/when";
import { fold } from "../text/amharic";
import { join } from "../text/words";
import { csv } from "../text/csv";
import { clock, day, group, t, type Key } from "../i18n";
import { ethiopian, setPrefs, state, toast, useApp } from "../state";
import { unlock } from "../lock";
import { openSheet, useSheet } from "../nav";
import { Act, ask, giveFile, Icon, LangButton, MicButton, Page, Seg, shareText, Sheet, Status, textFile, useListen } from "../ui";
import { Locked } from "./private";

const NAME: Record<MoneyKind, Key> = { in: "mnIn", out: "mnOut", lend: "mnLend", back: "mnBack", borrow: "mnBorrow", repay: "mnRepay" };
const SHOW: Record<MoneyKind, string> = { in: "in", back: "in", out: "out", repay: "out", lend: "open", borrow: "open" };
const cash = (n: number) => Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: 2 });
const birr = (n: number) => t("birr", { n: (n < 0 ? "−" : "") + cash(n) });

type Span = "day" | "week" | "month";
/** Where today, this week (from Monday) and this month begin; the month is the Ethiopian one with that calendar. */
function since(s: Span): number {
  const n = new Date(), d = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  if (s === "week") d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  if (s === "month") { if (ethiopian()) { const [y, m] = toEthiopian(d); return fromEthiopian(y, m, 1).getTime(); } d.setDate(1); }
  return d.getTime();
}

/** One line of the notebook. */
const Line = ({ d, onClick }: { d: Deal; onClick: () => void }) => (
  <button type="button" class="deal" data-kind={SHOW[d.kind]} onClick={onClick}>
    <i /><span><strong>{[d.what, d.qty].filter(Boolean).join(" · ") || d.who || t(NAME[d.kind])}</strong><small>{[t(NAME[d.kind]), (d.what || d.qty) && d.who, clock(d.at)].filter(Boolean).join(" · ")}</small></span>
    <b>{sign[d.kind] > 0 ? "+" : sign[d.kind] < 0 ? "−" : ""}{cash(d.amount)}</b>
  </button>
);

type Draft = Omit<Deal, "id" | "amount"> & { id?: string; amount: number | null };
/** What was understood, to put right by hand. Also for a line written without the voice. */
function DealSheet({ draft: first, people, onSave, onDrop }: { draft: Draft | null; people: string[]; onSave: (d: Deal) => void; onDrop: (d: Deal) => void }) {
  const s = useSheet("deal"), [d, setD] = useState<Draft | null>(null), [n, setN] = useState("");
  useEffect(() => { if (s.open && first) { setD(first); setN(first.amount ? String(first.amount) : ""); } }, [s.open, first]);
  if (!d) return null;
  const put = (p: Partial<Draft>) => setD({ ...d, ...p }), amount = Math.round(parseFloat(n.replace(/[, ]/g, "")) * 100) / 100, debts = d.kind !== "in" && d.kind !== "out", ok = amount > 0 && amount < 1e12 && (!debts || !!d.who.trim());
  const save = async () => { await s.hide(); onSave(await saveDeal({ ...d, amount })); };
  const at = new Date(d.at), date = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}-${String(at.getDate()).padStart(2, "0")}`;
  return (
    <Sheet name="deal" title={t(d.id ? "mnChange" : "mnNew")}>
      <form class="dealform" onSubmit={(e) => { e.preventDefault(); if (ok) save(); }}>
        <div class="kinds" role="group" aria-label={t("mnNew")}>{KINDS.map((k) => <button type="button" key={k} data-kind={SHOW[k]} aria-pressed={d.kind === k} onClick={() => put({ kind: k })}><i />{t(NAME[k])}</button>)}</div>
        <label class="field sum"><span>{t("mnAmount")}</span><input inputMode="decimal" value={n} placeholder="0" onInput={(e) => setN(e.currentTarget.value)} /></label>
        <label class="field"><span>{t("mnWho")}{debts ? " *" : ""}</span><input value={d.who} onInput={(e) => put({ who: e.currentTarget.value })} /></label>
        {people.length > 0 && !d.who && <div class="chips">{people.slice(0, 6).map((p) => <button type="button" key={p} onClick={() => put({ who: p })}>{p}</button>)}</div>}
        <div class="two"><label class="field"><span>{t("mnWhat")}</span><input value={d.what} onInput={(e) => put({ what: e.currentTarget.value })} /></label>
          <label class="field"><span>{t("mnQty")}</span><input value={d.qty} onInput={(e) => put({ qty: e.currentTarget.value })} /></label></div>
        <label class="field"><span>{t("mnDay")}</span><input type="date" value={date} onInput={(e) => { const [y, m, x] = e.currentTarget.value.split("-").map(Number); if (x && y > 1900) { const z = new Date(d.at); z.setFullYear(y, m - 1, x); put({ at: z.getTime() }); } }} /></label>
        <div class="row end">{d.id && <button type="button" class="quiet away" onClick={async () => { await s.hide(); onDrop({ ...d, amount: first!.amount! } as Deal); }}>{t("delete")}</button>}<button type="submit" class="main big" disabled={!ok}>{t("save")}</button></div>
      </form>
    </Sheet>
  );
}

/** Say it or type it, and it is written down. */
export function MoneyView({ who }: { who?: string }) {
  const { prefs, open } = useApp(), [list, setList] = useState<Deal[] | null>(null), [span, setSpan] = useState<Span>("day"), [text, setText] = useState("");
  const [just, setJust] = useState<Deal[]>([]), [draft, setDraft] = useState<Draft | null>(null), [many, setMany] = useState(60), more = useSheet("menu");
  const load = () => deals().then(setList);
  useEffect(() => { load(); }, []);
  const people = balances(list ?? []), names = people.map((p) => p.who);
  const edit = (d: Draft) => { setDraft(d); openSheet("deal"); };
  const fresh = (kind: MoneyKind, w = who ?? ""): Draft => ({ kind, amount: null, what: "", qty: "", who: w, at: Date.now() });
  const write = async (said: string) => {
    const owes = Object.fromEntries(people.map((p) => [p.who, p.owes])), done: Deal[] = []; let ask: Draft | null = null;
    for (const s of sentences(said.replace(/\n+/g, " "))) {
      const { sure, yesterday, ...d } = understand(s, owes), at = Date.now() - (yesterday ? 864e5 : 0) + done.length, debts = d.kind !== "in" && d.kind !== "out";
      // on a person's page it is about that person
      if (who && !d.who) d.who = who;
      if (d.amount && d.amount > 0 && (sure || d.what) && (!debts || d.who)) done.push(await saveDeal({ ...d, amount: d.amount, at }));
      // something is missing: the rest is asked for, not made up
      else ask ??= { ...d, what: sure || d.amount ? d.what : "", at };
    }
    if (done.length) { setJust(done); await load(); }
    if (ask) { edit(ask); toast(t(ask.amount ? "mnNoWho" : "mnNoSum")); }
  };
  const l = useListen({ extra: () => [...new Set([...names, ...(list ?? []).slice(0, 80).map((d) => d.what)].filter(Boolean))].slice(0, 24), onDone: (w) => { const s = join(w).trim(); if (s) write(s); else toast(t("noSpeech")); } });
  const busy = l.phase !== "idle", live = join([...l.text.words, ...l.text.open]);
  if (prefs.moneyLock && !open) return <Locked up="tools" />;
  if (!list) return null;

  const drop = async (d: Deal) => { await dropDeal(d.id); setJust((x) => x.filter((y) => y.id !== d.id)); await load(); toast(t("mnGone")); };
  const kept = async (d: Deal) => { setJust((x) => (x.some((y) => y.id === d.id) ? x.map((y) => (y.id === d.id ? d : y)) : draft?.id ? x : [d])); await load(); };
  const Row = (d: Deal) => <Line key={d.id} d={d} onClick={() => edit(d)} />;
  const own = who ? list.filter((d) => sameWho(d.who, who)) : list, me = who ? people.find((p) => sameWho(p.who, who)) : undefined;
  const sum = total(list.filter((d) => d.at >= since(span))), due = people.filter((p) => p.owes), toMe = due.reduce((a, p) => a + Math.max(0, p.owes), 0), byMe = due.reduce((a, p) => a + Math.max(0, -p.owes), 0);
  const days: [string, Deal[]][] = [];
  for (const d of own.slice(0, many)) {
    if (just.some((j) => j.id === d.id)) continue; // shown above already
    const g = Date.now() - d.at < 2 * 864e5 ? group(d.at) : day(d.at, false);
    if (days.at(-1)?.[0] === g) days.at(-1)![1].push(d); else days.push([g, [d]]);
  }
  const sheet = () => giveFile(textFile(t("money") + (who ? " " + who : "") + " " + new Date().toLocaleDateString("sv") + ".csv", csv([[t("mnDay"), t("mnKind"), t("mnAmount"), t("mnWhat"), t("mnQty"), t("mnWho")], ...[...own].reverse().map((d) => [new Date(d.at).toLocaleDateString("sv"), t(NAME[d.kind]), String(d.amount), d.what, d.qty, d.who])]), "text/csv"));
  const say = prefs.lang === "am" ? who ? "“መቶ ብር ከፈለ”" : "“ሦስት ኪሎ ቡና በ900 ብር ሸጥኩ”" : who ? "“Paid 100”" : "“Sold 3 kilos of coffee, 900 birr”";

  const bar = (
    <div class={"saybar" + (busy ? " on" : "")}>
      <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) { write(text); setText(""); } }}>
        <input value={busy ? live : text} readOnly={busy} placeholder={busy ? "" : say} aria-label={t("mnSay")} onInput={(e) => setText(e.currentTarget.value)} />
        {text.trim() && !busy ? <button type="submit" class="mic small" aria-label={t("save")}><Icon n="check" s={22} /></button> : <MicButton l={l} small />}
      </form>
      {busy && <Status l={l} idle="" />}
    </div>
  );
  const written = just.length > 0 && <section class="just" role="status"><div class="bar"><h2><Icon n="check" s={20} />{t("mnWritten")}</h2>
    <button type="button" class="small quiet" onClick={async () => { for (const d of just) await dropDeal(d.id); setJust([]); await load(); }}><Icon n="undo" s={18} />{t("mnUndo")}</button></div>{just.map(Row)}<p class="meta">{t("mnFix")}</p></section>;
  const history = days.map(([name, ds]) => <section key={name}><h2>{name}</h2><div class="deals">{ds.map(Row)}</div></section>);
  const rest = own.length > many && <button type="button" onClick={() => setMany(many + 200)}>{t("mnOlder")}</button>;
  const deal = <DealSheet draft={draft} people={names.filter((n) => !who || !sameWho(n, who))} onSave={kept} onDrop={drop} />;

  if (who) { const owes = me?.owes ?? 0; return (
    <Page title={me?.who ?? who} sub={t("money")} up="money" tone="dictate" action={<LangButton busy={busy} />}>
      <div class="till one"><p><small>{t(owes > 0 ? "mnOwesYou" : owes < 0 ? "mnYouOwe" : "mnEven")}</small><strong>{birr(Math.abs(owes))}</strong></p>
        {owes !== 0 && <div class="row"><button type="button" onClick={() => edit({ ...fresh(owes > 0 ? "back" : "repay", me!.who), amount: Math.abs(owes) })}><Icon n="check" s={20} />{t(owes > 0 ? "mnGotIt" : "mnPaidIt")}</button>
          {owes > 0 && <button type="button" onClick={() => shareText(t("mnMessage", { who: me!.who, n: cash(owes) }))}><Icon n="share" s={20} />{t("mnRemind")}</button>}</div>}</div>
      {bar}{written}
      {history}{rest}
      {own.length > 0 && <button type="button" class="quiet" onClick={sheet}><Icon n="get" s={20} />{t("csv")}</button>}
      {deal}
    </Page>); }

  return (
    <Page title={t("money")} up="tools" tone="dictate" action={<><LangButton busy={busy} /><button type="button" class="icon" onClick={more.show} aria-label={t("more")}><Icon n="more" /></button></>}>
      <div class="till">
        <Seg label={t("money")} value={span} set={setSpan} of={[["day", t("today")], ["week", t("mnWeek")], ["month", t("mnMonth")]]} />
        <p><small>{t("mnLeft")}</small><strong>{birr(sum.left)}</strong></p>
        <dl><div><dt>{t("mnCame")}</dt><dd>{cash(sum.came)}</dd></div><div><dt>{t("mnWent")}</dt><dd>{cash(sum.went)}</dd></div></dl>
      </div>
      {bar}{written}
      {!list.length && <section class="how"><h2>{t("mnHow")}</h2><ul>{(prefs.lang === "am" ? ["ሦስት ኪሎ ቡና በ900 ብር ሸጥኩ", "ስኳር በ500 ብር ገዛሁ", "ዳዊት 200 ብር አለበት", "ዳዊት 100 ብር ከፈለ"] : ["Sold 3 kilos of coffee, 900 birr", "Bought sugar for 500", "Dawit owes me 200", "Dawit paid 100"]).map((s, k) => <li key={s} data-kind={["in", "out", "open", "in"][k]}><i />{s}</li>)}</ul><p class="meta">{t("mnHowSub")}</p></section>}
      {due.length > 0 && <section><div class="bar"><h2>{t("mnOwing")}</h2><span class="meta">{[toMe && t("mnToYou", { n: cash(toMe) }), byMe && t("mnByYou", { n: cash(byMe) })].filter(Boolean).join(" · ")}</span></div>
        <div class="deals">{due.map((p) => <a class="deal" key={p.who} data-kind={p.owes > 0 ? "in" : "out"} href={"#/money/" + encodeURIComponent(p.who)}><span class="disc">{[...fold(p.who).trim()][0]?.toUpperCase()}</span><span><strong>{p.who}</strong><small>{t(p.owes > 0 ? "mnOwesYou" : "mnYouOwe")}</small></span><b>{cash(p.owes)}</b><Icon n="next" s={18} /></a>)}</div></section>}
      {history}{rest}
      {deal}
      <Sheet name="menu" title={t("money")}>
        <Act icon="pen" onClick={() => edit(fresh("in"))}>{t("mnByHand")}</Act>
        {list.length > 0 && <Act icon="get" onClick={sheet}>{t("csv")}</Act>}
        <Act icon="lock" sub={t("mnLockSub")} onClick={async () => { if (await unlock()) { setPrefs({ moneyLock: !state.prefs.moneyLock }); toast(t(state.prefs.moneyLock ? "privateOn" : "privateOff")); } }}>{t(prefs.moneyLock ? "mnUnlock" : "mnLock")}</Act>
        {list.length > 0 && <Act icon="trash" danger onClick={async () => { if (await ask({ text: t("mnSureAll", { n: list.length }), more: t("sureDeleteSub"), yes: t("delete"), danger: true })) { await dropDeals(); setJust([]); await load(); } }}>{t("mnDropAll")}</Act>}
      </Sheet>
    </Page>
  );
}
