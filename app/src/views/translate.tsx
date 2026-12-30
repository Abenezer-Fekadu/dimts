import { useEffect, useState } from "preact/hooks";
import { explain, t } from "../i18n";
import { setPrefs, state, toast, useApp } from "../state";
import { openSheet, useNav } from "../nav";
import { copyRich, Icon, shareText, Sheet } from "../ui";
import { toHtml, toText } from "../text/markdown";
import { INTO, SERVICE, translateNote } from "../translate";

/** Grey without internet. It can still be pressed, and then says why. */
export function TranslateButton({ class: c = "", disabled, children }: { class?: string; disabled?: boolean; children?: preact.ComponentChildren }) {
  const { net } = useApp();
  return <button type="button" class={c + (net ? "" : " offline")} disabled={disabled} aria-disabled={!net} title={net ? t("trSub") : t("trOffline")} onClick={() => (net ? openSheet("translate") : toast(t("trOffline")))}>
    <Icon n={net ? "translate" : "nonet"} />{children ?? <small>{t("translate")}</small>}</button>;
}
export const Offline = () => { const { net } = useApp(); return net ? null : <p class="nonet"><Icon n="nonet" s={20} />{t("trOffline")}</p>; };
/** The languages, the last ones used first. */
export function Into({ from, value, onPick }: { from: string; value?: string; onPick: (code: string) => void }) {
  const { prefs, net } = useApp(), first = prefs.into.filter((c) => c !== from), list = [...first.map((c) => INTO.find((x) => x[0] === c)!), ...INTO.filter(([c]) => c !== from && !first.includes(c))].filter(Boolean);
  return <div class="chips into">{list.map(([c, name]) => <button type="button" key={c} lang={c} disabled={!net} aria-pressed={value === c} onClick={() => { setPrefs({ into: [c, ...state.prefs.into.filter((x) => x !== c)].slice(0, 4) }); onPick(c); }}>{name}</button>)}</div>;
}
export const Note = () => <p class="meta">{t("trNote", { n: SERVICE })}</p>;

/** For a page that is not saved yet: the translation appears here, to send or to add to the page. */
export function TranslateSheet({ md, from, put }: { md: string; from: string; put: (md: string) => void }) {
  const n = useNav();
  return n.sheet === "translate" ? <Sheet name="translate" title={t("translate")}><Inside md={md} from={from} put={put} /></Sheet> : null;
}
function Inside({ md, from, put }: { md: string; from: string; put: (md: string) => void }) {
  const { prefs, net } = useApp(), [to, setTo] = useState(prefs.into.find((c) => c !== from) ?? ""), [out, setOut] = useState(""), [wrong, setWrong] = useState("");
  useEffect(() => {
    if (!to || !net || out) return;
    let on = true;
    setWrong("");
    translateNote(md, from, to).then((s) => { if (on) setOut(s); }, (e) => { if (on) setWrong(explain(e)); });
    return () => { on = false; };
  }, [to, net]);
  return <>
    <Offline />
    <Into from={from} value={to} onPick={(c) => { setOut(""); setTo(c); if (c === to) setTo(""), setTimeout(() => setTo(c)); }} />
    {to && (net || out) && <div class="result" lang={to} dir="auto">{out ? <div class="doc" dangerouslySetInnerHTML={{ __html: toHtml(out) }} /> : wrong ? <p>{wrong}</p> : <p class="shimmer">{t("translating")}</p>}</div>}
    {out && <div class="row"><button type="button" class="main" onClick={() => shareText(toText(out, true))}><Icon n="share" s={20} />{t("share")}</button><button type="button" onClick={() => copyRich(toText(out), toHtml(out))}><Icon n="copy" s={20} />{t("copy")}</button><button type="button" onClick={() => put(out)}><Icon n="plus" s={20} />{t("trPut")}</button></div>}
    <Note />
  </>;
}
