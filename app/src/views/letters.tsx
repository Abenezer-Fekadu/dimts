import { useState } from "preact/hooks";
import { put, uid, type Field, type Item } from "../store/db";
import { LETTERS, type LetterLang } from "../text/letters";
import { toText } from "../text/markdown";
import { wordsOf } from "../jobs";
import { t } from "../i18n";
import { set, setPrefs, state, useApp } from "../state";
import { replace } from "../nav";
import { Icon, LangButton, Page, Seg } from "../ui";
import { Answer } from "./forms";

export const letterName = (id: string) => { const x = LETTERS.find((l) => l.id === id)!; return state.prefs.ui === "am" || state.prefs.ui === "ti" ? x.name.am : x.name.en; };
export const Letters = () => <section><h2>{t("letters")}</h2><p class="meta">{t("lettersSub")}</p>
  <div class="examples">{LETTERS.map((x) => <a class="btn" key={x.id} data-tone={x.tone} href={"#/letter/" + x.id}><span class="disc"><Icon n={x.icon} s={20} /></span><span><strong>{letterName(x.id)}</strong></span></a>)}
    <a class="btn" data-tone="dictate" href="#/minutes"><span class="disc"><Icon n="people" s={20} /></span><span><strong>{t("minutes")}</strong></span></a></div></section>;

/** Answers by voice, then the whole letter: a page to change, share as a PDF and keep. */
export function LetterView({ id }: { id: string }) {
  const { prefs } = useApp(), letter = LETTERS.find((x) => x.id === id) ?? LETTERS[0];
  const [lang, setLang] = useState<LetterLang>(prefs.ui === "am" || prefs.lang === "am" ? "am" : "en");
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(letter.fields.map((x) => [x.id, x.me ? prefs.me[x.me] ?? "" : ""])));
  const missing = letter.fields.filter((x) => x.must && !v[x.id]?.trim()), done = letter.fields.filter((x) => v[x.id]?.trim()).length;
  const make = async () => {
    const clean = Object.fromEntries(letter.fields.map((x) => [x.id, (v[x.id] ?? "").trim().replace(/\s+/g, " ").replace(x.type === "long" ? /$^/ : /[.።]$/, "")]));
    setPrefs({ me: { ...prefs.me, ...Object.fromEntries(letter.fields.flatMap((x) => (x.me && clean[x.id] ? [[x.me, clean[x.id]]] : []))) } });
    const note = letter.make(clean, lang), n = uid();
    await put("items", { id: n, kind: "dictation", title: letter.name[lang] + (clean.to ? " · " + clean.to : ""), created: Date.now(), dur: 0, lang, words: wordsOf(toText(note)), note, done: true } satisfies Item);
    set({ library: state.library + 1 });
    replace("item/" + n);
  };
  return (
    <Page title={letterName(letter.id)} up="forms" tone={letter.tone} action={<LangButton busy={state.listening} />}>
      <div class="set"><strong>{t("letterIn")}</strong><Seg label={t("letterIn")} value={lang} set={setLang} of={[["am", "አማርኛ"], ["en", "English"]]} /></div>
      <div class="bead" style={{ "--part": (100 * done) / letter.fields.length + "%" }}><i /></div>
      <div class="answers">{letter.fields.map((x, k) => <Answer key={x.id} k={k} f={{ id: x.id, label: x.name[state.prefs.ui === "am" || state.prefs.ui === "ti" ? "am" : "en"] + (x.must ? " *" : ""), type: x.type === "date" ? "date" : "text" } as Field} value={v[x.id] ?? ""} set={(s) => setV((o) => ({ ...o, [x.id]: s }))} />)}</div>
      <button type="button" class="main big" disabled={missing.length > 0 || state.listening} onClick={make}>{t("letterMake")}</button>
      <p class="meta">{t("letterAfter")}</p>
    </Page>
  );
}
