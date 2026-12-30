import { useEffect, useState } from "preact/hooks";
import { all, del, get, put, uid, type Entry, type Field, type Form } from "../store/db";
import { native } from "../engine/native";
import { Act, ask, copyText, Empty, FileButton, giveFile, Icon, LangButton, MicButton, Page, Sheet, Status, textFile, useListen, type Tone } from "../ui";
import { day, explain, pick, t } from "../i18n";
import { setPrefs, state, toast } from "../state";
import { back, leave, openSheet, push, replace, useSheet } from "../nav";
import { summary } from "../text/summary";
import { closest, parseNumber } from "../text/amharic";
import { understand } from "../text/money";
import { join } from "../text/words";
import { csv } from "../text/csv";
import { parseWhen } from "../text/when";
import { addForm, formFile, PHOTO } from "../store/formfile";
import { bytes, here, mapOf, shrink } from "../photo";
import { zip } from "../text/zip";

/** Forms and entries that came from another phone. */
export async function takeForms(files: File[]): Promise<string> {
  let id = "", n = 0;
  for (const f of files) try { const r = await addForm(f); id = r.id; n += r.added; } catch (e) { toast(explain(e)); return ""; }
  toast(n ? t("formAdded", { n }) : t("formReady"));
  return id;
}

type Texts = { en: string; am: string; om: string; ti: string };
const w = (en: string, am: string, om: string, ti: string): Texts => ({ en, am, om, ti });
type Kind = "tFarm" | "tHealth" | "tHouse" | "tAttend" | "tSales";
const TEMPLATES: { name: Texts; sub: Kind; icon: string; tone: Tone; fields: [Texts, Field["type"]?, Texts?][] }[] = [
  { sub: "tFarm", icon: "leaf", tone: "dictate", name: w("Farmer registration", "የገበሬ ምዝገባ", "Galmee qonnaan bulaa", "ምዝገባ ሓረስታይ"), fields: [
    [w("Full name", "ሙሉ ስም", "Maqaa guutuu", "ምሉእ ስም")], [w("Kebele", "ቀበሌ", "Ganda", "ቀበለ")],
    [w("Main crop", "ዋና ሰብል", "Midhaan ijoo", "ቀንዲ ዘራእቲ"), "choice", w("Teff, Wheat, Barley, Maize, Sorghum, Coffee", "ጤፍ፣ ስንዴ፣ ገብስ፣ በቆሎ፣ ማሽላ፣ ቡና", "Xaafii, Qamadii, Garbuu, Boqqolloo, Mishingaa, Buna", "ጣፍ, ስርናይ, ስገም, ዕፉን, መሸላ, ቡን")],
    [w("Farm size (hectares)", "የመሬት ስፋት (ሄክታር)", "Bal'ina lafaa (hektaara)", "ስፍሓት መሬት (ሄክታር)"), "number"], [w("Main problem", "ዋና ችግር", "Rakkoo ijoo", "ቀንዲ ጸገም")]] },
  { sub: "tHealth", icon: "heart", tone: "record", name: w("Home health visit", "የቤት ለቤት ጤና ጉብኝት", "Daawwannaa fayyaa manaa", "ምብጻሕ ጥዕና ገዛ"), fields: [
    [w("Head of the household", "የቤተሰብ ኃላፊ ስም", "Maqaa abbaa warraa", "ስም ሓላፊ ስድራ")], [w("People in the household", "የቤተሰብ ብዛት", "Baay'ina maatii", "ብዝሒ ስድራ"), "number"],
    [w("Is there clean water?", "ንጹህ ውኃ አለ?", "Bishaan qulqulluun jiraa?", "ጽሩይ ማይ ኣሎ ዶ?"), "choice", w("Yes, No", "አዎ፣ የለም", "Eeyyee, Lakki", "እወ, የለን")],
    [w("Date of the visit", "የጉብኝት ቀን", "Guyyaa daawwannaa", "ዕለት ምብጻሕ"), "date"], [w("Notes", "ማስታወሻ", "Yaadannoo", "መዘኻኸሪ")]] },
  { sub: "tHouse", icon: "home", tone: "forms", name: w("Household survey", "የቤተሰብ ጥናት", "Qorannoo maatii", "መጽናዕቲ ስድራ"), fields: [
    [w("Name", "የተጠያቂ ስም", "Maqaa", "ስም")], [w("Age", "ዕድሜ", "Umurii", "ዕድመ"), "number"],
    [w("Work", "ሥራ", "Hojii", "ስራሕ"), "choice", w("Farmer, Trader, Student, Employee, Other", "ገበሬ፣ ነጋዴ፣ ተማሪ፣ ሠራተኛ፣ ሌላ", "Qonnaan bulaa, Daldalaa, Barataa, Hojjetaa, Kan biraa", "ሓረስታይ, ነጋዳይ, ተማሃራይ, ሰራሕተኛ, ካልእ")], [w("Main opinion", "ዋና አስተያየት", "Yaada ijoo", "ቀንዲ ርእይቶ")]] },
  { sub: "tAttend", icon: "people", tone: "file", name: w("Meeting attendance", "የስብሰባ ተሳታፊዎች", "Hirmaattota walga'ii", "ተሳተፍቲ ኣኼባ"), fields: [
    [w("Full name", "ሙሉ ስም", "Maqaa guutuu", "ምሉእ ስም")], [w("Organisation", "ድርጅት", "Dhaabbata", "ትካል")], [w("Phone number", "ስልክ ቁጥር", "Lakkoofsa bilbilaa", "ቁጽሪ ስልኪ"), "number"]] },
  { sub: "tSales", icon: "bag", tone: "captions", name: w("Daily sales", "የዕለት ሽያጭ", "Gurgurtaa guyyaa", "ዕለታዊ መሸጣ"), fields: [
    [w("Item", "ዕቃ", "Meeshaa", "ኣቕሓ")], [w("How many", "ብዛት", "Baay'ina", "ብዝሒ"), "number"], [w("Price (birr)", "ዋጋ (ብር)", "Gatii (qarshii)", "ዋጋ (ብር)"), "number"],
    [w("Paid?", "ተከፍሏል?", "Kaffalameeraa?", "ተኸፊሉ ዶ?"), "choice", w("Yes, Not yet", "አዎ፣ ገና", "Eeyyee, Ammaaf miti", "እወ, ገና")], [w("Customer", "ደንበኛ", "Maamila", "ዓሚል")]] },
];
const split = (s: string) => s.split(/[,፣\n]/).map((x) => x.trim()).filter(Boolean);
const TYPES = [["text", "fText", "words"], ["number", "fNumber", "hash"], ["choice", "fChoice", "check"], ["date", "fDate", "form"], ["photo", "fPhoto", "camera"], ["place", "fPlace", "place"]] as const;

/** The example a form was made from, also for forms from before this was kept. */
const origin = (x: Form) => TEMPLATES.find((y) => y.sub === x.from || Object.values(y.name).includes(x.name));
const ICON = Object.fromEntries(TYPES.map(([v, , icon]) => [v, icon]));

export function Forms() {
  const [list, setList] = useState<{ f: Form; n: number; last: number }[] | null>(null), [peek, setPeek] = useState<(typeof TEMPLATES)[number] | null>(null);
  useEffect(() => { (async () => {
    const e = await all<Entry>("entries");
    setList((await all<Form>("forms")).map((x) => { const own = e.filter((y) => y.form === x.id); return { f: x, n: own.length, last: Math.max(0, ...own.map((y) => y.created)) }; })
      .sort((a, b) => Math.max(b.last, b.f.created) - Math.max(a.last, a.f.created)));
  })(); }, []);
  const make = async ({ name, sub, fields }: (typeof TEMPLATES)[number]) => {
    const id = uid();
    await put("forms", { id, name: pick(name), from: sub, created: Date.now(), fields: fields.map(([label, type = "text", options]) => ({ id: uid(), label: pick(label), type, ...(options ? { options: split(pick(options)) } : {}) })) } satisfies Form);
    push("form/" + id);
  };
  // an example that is in use already is among the person's own forms
  const rest = TEMPLATES.filter((x) => !list?.some(({ f }) => origin(f) === x));
  return (
    <Page title={t("forms")} up="tools" wide tone="forms" action={list?.length ? <a class="btn main" href="#/form/new"><Icon n="plus" s={20} />{t("newForm")}</a> : undefined}>
      {list && !list.length && <Empty art="forms" title={t("formsTitle")} text={t("emptyForms")}><a class="btn main" href="#/form/new">{t("newForm")}</a></Empty>}
      {!!list?.length && <section><h2>{t("yourForms")}</h2><div class="list">{list.map(({ f: x, n, last }) => { const o = origin(x); return (
        <a class="item own" key={x.id} data-tone={o?.tone ?? "forms"} href={"#/form/" + x.id}><span class="disc"><Icon n={o?.icon ?? "form"} s={22} /></span>
          <span class="what"><strong>{x.name}</strong><small>{t("entries", { n })}{last > 0 && " · " + t("lastEntry", { t: day(last, false) })}</small></span>
          <span class="fill"><Icon n="mic" s={17} />{t("fillIn")}</span></a>); })}</div></section>}
      {list && <FileButton class="btn quiet addform" onFiles={async (f) => { const id = await takeForms(f); if (id) push("form/" + id); }}><Icon n="get" s={20} />{t("formAdd")}</FileButton>}
      {list && rest.length > 0 && <section><h2>{t("templates")}</h2><p class="meta">{t("templatesSub")}</p>
        <div class="examples">{rest.map((x) => <button type="button" key={x.sub} data-tone={x.tone} onClick={() => { setPeek(x); openSheet("example"); }}><span class="disc"><Icon n={x.icon} s={20} /></span><span><strong>{pick(x.name)}</strong><small>{t("questions", { n: x.fields.length })}</small></span></button>)}</div></section>}
      {peek && <Sheet name="example" title={pick(peek.name)}>
        <ol class="peek" data-tone={peek.tone}>{peek.fields.map(([label, type = "text", options]) => <li key={label.en}><Icon n={ICON[type]} s={20} /><span>{pick(label)}{options && <small>{split(pick(options)).join(" · ")}</small>}</span></li>)}</ol>
        <button type="button" class="main big" onClick={async () => { await back(); make(peek); }}>{t("useForm")}</button></Sheet>}
    </Page>
  );
}

/** What the entries say together. */
function Results({ form, entries }: { form: Form; entries: Entry[] }) {
  const sums = summary(form, entries);
  if (entries.length < 2 || !sums.length) return null;
  return <section><h2>{t("results")}</h2><div class="results">{sums.map((s) => <div class="panel" key={s.id}><h3>{s.label}</h3>
    {s.kind === "choice" ? <ul>{s.of.map(([o, n]) => <li key={o}><span>{o}</span><b>{n}</b><div class="bead" style={{ "--part": (100 * n) / s.n + "%" }}><i /></div></li>)}</ul>
      : <dl><div><dt>{t("average")}</dt><dd>{s.average.toLocaleString("en")}</dd></div><div><dt>{t("total")}</dt><dd>{s.total.toLocaleString("en")}</dd></div></dl>}</div>)}</div></section>;
}

export function FormEdit({ id }: { id?: string }) {
  const [name, setName] = useState(""), [fields, setFields] = useState<Field[]>([{ id: uid(), label: "", type: "text" }]);
  const [raw, setRaw] = useState<Record<string, string>>({}), [old, setOld] = useState<Form | null>(null);
  useEffect(() => { if (id) get<Form>("forms", id).then((x) => { if (!x) { leave("forms"); return; } setOld(x); setName(x.name); setFields(x.fields); setRaw(Object.fromEntries(x.fields.map((y) => [y.id, y.type === "choice" ? (y.options ?? []).join("፣ ") : y.hints ?? ""]))); }); }, [id]);
  const change = (k: number, p: Partial<Field>) => setFields(fields.map((x, i) => (i === k ? { ...x, ...p } : x)));
  const move = (k: number, d: number) => { const n = [...fields]; [n[k], n[k + d]] = [n[k + d], n[k]]; setFields(n); };
  const save = async () => {
    const form: Form = { ...(old?.from ? { from: old.from } : {}), id: id ?? uid(), name: name.trim(), created: old?.created ?? Date.now(), fields: fields.filter((x) => x.label.trim()).map((x) => ({ id: x.id, label: x.label.trim(), type: x.type, ...(x.type === "choice" ? { options: split(raw[x.id] || "") } : { hints: raw[x.id] }) })) };
    await put("forms", form);
    if (id) leave("form/" + id); else replace("form/" + form.id);
  };
  return (
    <Page title={t(id ? "editForm" : "newForm")} up="forms" tone="forms" action={<button type="button" class="main" disabled={!name.trim() || !fields.some((x) => x.label.trim())} onClick={save}>{t("save")}</button>}>
      <label class="field"><span>{t("formName")}</span><input value={name} onInput={(e) => setName(e.currentTarget.value)} /></label>
      {fields.map((x, k) => (
        <fieldset key={x.id}>
          <div class="bar"><b>{k + 1}</b><span />
            <button type="button" class="icon" disabled={!k} aria-label={t("moveUp")} onClick={() => move(k, -1)}><span class="flip"><Icon n="down" s={20} /></span></button>
            <button type="button" class="icon" disabled={k === fields.length - 1} aria-label={t("moveDown")} onClick={() => move(k, 1)}><Icon n="down" s={20} /></button>
            <button type="button" class="icon" disabled={fields.length < 2} aria-label={t("remove")} onClick={() => setFields(fields.filter((_, i) => i !== k))}><Icon n="x" s={20} /></button></div>
          <label class="field"><span>{t("fieldName")}</span><input value={x.label} onInput={(e) => change(k, { label: e.currentTarget.value })} /></label>
          <div class="segs">{TYPES.map(([v, label]) => <button type="button" key={v} aria-pressed={x.type === v} onClick={() => change(k, { type: v })}>{t(label)}</button>)}</div>
          {(x.type === "choice" || x.type === "text") && <label class="field"><span>{t(x.type === "choice" ? "options" : "hints")}</span><input value={raw[x.id] || ""} onInput={(e) => setRaw({ ...raw, [x.id]: e.currentTarget.value })} /></label>}
        </fieldset>
      ))}
      <button type="button" class="add" onClick={() => setFields([...fields, { id: uid(), label: "", type: "text" }])}><Icon n="plus" />{t("addField")}</button>
    </Page>
  );
}

export function Answer({ f: x, k, value, set: give, lines }: { f: Field; k: number; value: string; set: (v: string) => void; /** Each time something is said it is a new line. */ lines?: boolean }) {
  const [busy, setBusy] = useState(false), seen = x.type === "photo" || x.type === "place", gap = lines ? "\n" : " ";
  const get = async (f: () => Promise<string>) => { setBusy(true); try { give(await f()); } catch (e) { toast(explain(e)); } setBusy(false); };
  const l = useListen({
    extra: () => (x.type === "choice" ? x.options ?? [] : split(x.hints || "")),
    onDone: (w, _, left) => {
      if (left) return;
      const said = join(w).replace(/\n+/g, " ");
      if (!said) { toast(t("noSpeech")); return; }
      if (x.type === "date") { const d = parseWhen(said); if (d) { const n = new Date(d.at); give(`${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`); } else toast(t("remindNot", { t: said })); }
      else if (x.type === "number") { const n = parseNumber(said) ?? understand(said).amount; if (n === null) toast(t("notANumber", { t: said })); else give(String(n)); }
      else if (x.type === "choice") { const c = closest(said, x.options ?? []); if (c) give(c); else toast(t("notAChoice", { t: said })); }
      else give((value ? value.trimEnd() + gap : "") + (said.split(" ").length < 6 ? said.replace(/[።.]$/, "") : said));
    },
  });
  const live = l.phase !== "idle" ? join([...l.text.words, ...l.text.open]) : "";
  return (
    <div class={"answer" + (value ? " has" : "") + (l.phase !== "idle" ? " on" : "")}>
      <label for={x.id}><b>{value ? <Icon n="check" s={16} /> : k + 1}</b>{x.label}</label>
      {x.type === "choice" ? <div class="chips" id={x.id}>{x.options?.map((o) => <button type="button" key={o} aria-pressed={value === o} onClick={() => give(value === o ? "" : o)}>{o}</button>)}</div>
        : x.type === "text" ? <textarea id={x.id} rows={lines ? Math.max(2, Math.min(9, value.split("\n").reduce((n, s) => n + Math.ceil((s.length + 1) / 34), 0))) : 2} value={live ? (value ? value.trimEnd() + gap : "") + live : value} readOnly={!!live} onInput={(e) => give(e.currentTarget.value)} />
          : x.type === "photo" ? <div class="photo">{value && <img src={value} alt={x.label} />}<label class="btn"><input type="file" accept="image/*" class="hide" onChange={(e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ""; if (f) get(() => shrink(f)); }} /><Icon n="camera" s={20} />{t(busy ? "loading" : value ? "photoOther" : "photoTake")}</label>{value && <button type="button" class="icon" onClick={() => give("")} aria-label={t("remove")}><Icon n="x" /></button>}</div>
          : x.type === "place" ? <div class="photo">{value && <span>{value}</span>}<button type="button" disabled={busy} onClick={() => get(here)}><Icon n="place" s={20} />{t(busy ? "placeWait" : value ? "placeAgain" : "placeTake")}</button>{value && <button type="button" class="icon" onClick={() => give("")} aria-label={t("remove")}><Icon n="x" /></button>}</div>
          : x.type === "date" ? <input id={x.id} type="date" value={value} onInput={(e) => give(e.currentTarget.value)} />
            : <input id={x.id} inputMode="decimal" value={value} onInput={(e) => give(e.currentTarget.value)} />}
      {!seen && <MicButton l={l} small />}
      {l.phase !== "idle" && <Status l={l} idle="" />}
    </div>
  );
}

export function FormView({ id }: { id: string }) {
  const [form, setForm] = useState<Form | null>(null), [entries, setEntries] = useState<Entry[]>([]), [editing, setEditing] = useState<Entry | null>(null);
  const [values, setValues] = useState<Record<string, string>>({}), [n, setN] = useState(0), menu = useSheet("menu");
  const load = () => all<Entry>("entries").then((e) => setEntries(e.filter((x) => x.form === id).sort((a, b) => b.created - a.created)));
  useEffect(() => { get<Form>("forms", id).then((x) => (x ? setForm(x) : leave("forms"))); load(); }, [id]);
  if (!form) return null;
  const done = form.fields.filter((x) => values[x.id]).length;
  const save = async () => {
    await put("entries", { ...(editing ?? { id: uid(), form: id, created: Date.now() }), values, ...(editing ? { edited: Date.now() } : {}) } satisfies Entry);
    setValues({}); setEditing(null); setN(n + 1); load(); scrollTo(0, 0); toast(t("saved"));
  };
  const people = entries.some((e) => e.by);
  /** The table for Excel; with photos, a zip of the table and the pictures it names. */
  const exportCsv = () => {
    const photos: { name: string; data: Uint8Array }[] = [], rows = [...entries].reverse().map((e, n) => [new Date(e.created).toISOString(), ...(people ? [e.by ?? state.prefs.me.name ?? ""] : []), ...form.fields.map((x, k) => {
      const v = e.values[x.id] ?? "";
      if (x.type !== "photo" || !PHOTO.test(v)) return v;
      const name = `photos/${n + 1}-${k + 1}.jpg`;
      photos.push({ name, data: bytes(v) });
      return name;
    })]);
    const table = csv([["Time", ...(people ? ["By"] : []), ...form.fields.map((x) => x.label)], ...rows]), name = form.name.replace(/[\\/:*?"<>|\n]/g, " ");
    return giveFile(photos.length ? new File([zip([{ name: name + ".csv", data: new TextEncoder().encode(table) }, ...photos])], name + ".zip", { type: "application/zip" }) : textFile(form.name + ".csv", table, "text/csv"));
  };
  const show = (x: Field, v?: string) => !v ? "—" : x.type === "photo" ? (PHOTO.test(v) ? <img src={v} alt={x.label} loading="lazy" /> : "—") : x.type === "place" ? <a href={mapOf(v)} target="_blank" rel="noreferrer" onClick={(e) => { if (!native && !navigator.onLine) { e.preventDefault(); copyText(v); } }}>{v}</a> : v;
  const remove = async () => { if (await ask({ text: t("sureForm", { n: entries.length }), yes: t("delete"), danger: true })) { for (const e of entries) await del("entries", e.id); await del("forms", id); leave("forms"); } };
  return (
    <Page title={form.name} sub={t(editing ? "editEntry" : "entries", { n: entries.length })} up="forms" tone="forms" action={<><LangButton busy={state.listening} /><button type="button" class="icon" onClick={menu.show} aria-label={t("more")}><Icon n="more" /></button></>}>
      <div class="bead" style={{ "--part": (100 * done) / form.fields.length + "%" }}><i /></div>
      <div class="answers" key={n}>{form.fields.map((x, k) => <Answer key={x.id} f={x} k={k} value={values[x.id] ?? ""} set={(v) => setValues((o) => ({ ...o, [x.id]: v }))} />)}</div>
      <div class="row"><button type="button" class="main big" disabled={!done} onClick={save}>{t(editing ? "save" : "saveNext")}</button>{editing && <button type="button" onClick={() => { setEditing(null); setValues({}); setN(n + 1); }}>{t("cancel")}</button>}</div>
      <Results form={form} entries={entries} />
      {entries.length > 0 && <section><div class="bar"><h2>{t("entries", { n: entries.length })}</h2><button type="button" onClick={exportCsv}><Icon n="get" s={20} />{t("csv")}</button></div>
        {entries.slice(0, 100).map((e) => <details class="entry" key={e.id}><summary><strong>{form.fields.filter((x) => x.type !== "photo" && x.type !== "place").map((x) => e.values[x.id]).filter(Boolean).slice(0, 2).join(" · ") || "—"}</strong><small>{e.by && e.by + " · "}{day(e.created)}</small><Icon n="down" s={20} /></summary>
          <dl>{form.fields.map((x) => <div key={x.id}><dt>{x.label}</dt><dd>{show(x, e.values[x.id])}</dd></div>)}</dl>
          <div class="row"><button type="button" class="small" onClick={() => { setEditing(e); setValues(e.values); setN(n + 1); scrollTo(0, 0); }}><Icon n="pen" s={18} />{t("edit")}</button>
            <button type="button" class="small quiet" onClick={async () => { if (await ask({ text: t("sureDelete"), more: t("sureDeleteSub"), yes: t("delete"), danger: true })) { await del("entries", e.id); load(); } }}>{t("delete")}</button></div></details>)}</section>}
      <Sheet name="menu" title={form.name}>
        <Act icon="pen" onClick={() => push("form/" + id + "/edit")}>{t("editForm")}</Act>
        <Act icon="people" sub={t("togetherSub")} onClick={() => openSheet("together")}>{t("together")}</Act>
        {entries.length > 0 && <Act icon="get" onClick={exportCsv}>{t("csv")}</Act>}
        <Act icon="copy" onClick={async () => { const c = uid(); await put("forms", { ...form, id: c, name: t("copyOf", { t: form.name }), created: Date.now() } satisfies Form); replace("form/" + c); }}>{t("duplicate")}</Act>
        {entries.length > 0 && <Act icon="trash" danger onClick={async () => { if (await ask({ text: t("sureEntries", { n: entries.length }), more: t("sureDeleteSub"), yes: t("delete"), danger: true })) { for (const e of entries) await del("entries", e.id); setEditing(null); setValues({}); setN(n + 1); load(); } }}>{t("dropEntries")}</Act>}
        <Act icon="trash" danger onClick={remove}>{t("delete")}</Act>
      </Sheet>
      <Sheet name="together" title={t("together")}>
        <p class="meta">{t("togetherHow")}</p>
        <ol class="steps"><li><p>{t("together1")}</p><button type="button" onClick={() => giveFile(formFile(form, []))}><Icon n="share" s={18} />{t("togetherEmpty")}</button></li>
          <li><p>{t("together2")}</p><label class="field"><span>{t("togetherName")}</span><input value={state.prefs.me.name ?? ""} onChange={(e) => setPrefs({ me: { ...state.prefs.me, name: e.currentTarget.value.trim() } })} /></label>
            <button type="button" disabled={!entries.length} onClick={() => giveFile(formFile(form, entries, state.prefs.me.name))}><Icon n="share" s={18} />{t("togetherSend", { n: entries.length })}</button></li>
          <li><p>{t("together3")}</p><FileButton class="btn main" onFiles={async (f) => { const got = await takeForms(f); if (got) { await back(); if (got === id) load(); else push("form/" + got); } }}><Icon n="get" s={18} />{t("formAdd")}</FileButton></li></ol>
      </Sheet>
    </Page>
  );
}
