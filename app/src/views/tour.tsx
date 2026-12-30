import { useEffect, useState } from "preact/hooks";
import { t, type Key } from "../i18n";
import { state, useApp } from "../state";
import { Icon, Page, Weave, type Tone } from "../ui";
import { CATALOG } from "../store/catalog";
import { mb, Packs } from "./packs";
import { UiLang } from "./settings";

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Counts 0, 1, 2 ... while the screen is looked at. With motion turned off it stays at the finished picture. */
function useBeat(ms: number, end: number) {
  const [n, set] = useState(calm() ? end : 0);
  useEffect(() => {
    if (calm()) return;
    const k = setInterval(() => { if (document.visibilityState === "visible") set((x) => x + 1); }, ms);
    return () => clearInterval(k);
  }, [ms]);
  return n;
}
const am = () => state.prefs.ui === "am";
const PHRASES = {
  am: ["ሰላም! ዛሬ እንዴት ዋላችሁ?", "ነገ ጠዋት ሦስት ሰዓት ላይ እንገናኝ።", "ትምህርቱን ቀድቼ በኋላ አነባለሁ።"],
  en: ["Hello! How was your day?", "Let's meet tomorrow morning at nine.", "I record the lecture and read it later."],
};
/** Speech turning into writing, over and over. */
export function Typing() {
  const { prefs } = useApp(), said = PHRASES[prefs.ui === "am" ? "am" : "en"], list = said.map((s) => s.split(" ")), total = list.map((w) => w.length + 7), all = total.reduce((a, b) => a + b, 0);
  let n = useBeat(260, list[0].length) % all, k = 0;
  while (n >= total[k]) n -= total[k++];
  return <p class="typing" aria-label={said[0]}>{list[k].map((w, i) => <span key={k + "-" + i} class={i < n ? "in" : ""}>{w} </span>)}</p>;
}

const Words = ({ s, n }: { s: string; n: number }) => <>{s.split(" ").map((w, i) => <span key={i} class={i < n ? "in" : "out"}>{w} </span>)}</>;
const SCENES: { tone: Tone; name: Key; sub: Key; Scene: () => preact.JSX.Element }[] = [
  { tone: "dictate", name: "dictate", sub: "tourDictate", Scene: () => {
    const n = useBeat(330, 20) % 26, s = am() ? "እሺ እመጣለሁ፣ አምስት ደቂቃ ብቻ ጠብቁኝ።" : "Okay, I'm coming. Just give me five minutes.", k = s.split(" ").length;
    return <div class="phone"><p class="msg">{am() ? "የት ደረስክ?" : "Where are you?"}</p><p class={"msg me" + (n > k + 4 ? " sent" : "")}><Words s={s} n={n - 2} /></p><div class="talker"><Weave n={17} still={n > k + 2} /><span class="mic small"><Icon n="mic" s={20} /></span></div></div>;
  } },
  { tone: "file", name: "import", sub: "tourFile", Scene: () => {
    const n = useBeat(300, 30) % 34, lines = am() ? ["ዕቃው ነገ ከሰዓት ይደርሳል።", "ሦስት ሺህ ብር ቀሪ ክፍያ አለ።", "መርካቶ አጠገብ ደውልልኝ።"] : ["The goods arrive tomorrow afternoon.", "Three thousand birr is still to be paid.", "Call me when you are near Merkato."];
    return <div class="phone"><div class="msg voice"><Icon n="play" s={20} fill /><Weave n={15} still /><small>5:12</small></div>{lines.map((s, k) => <p key={s} class={"msg found" + (n > 4 + k * 6 ? " in" : " out")}><b>{["0:14", "2:31", "4:50"][k]}</b>{s}</p>)}</div>;
  } },
  { tone: "record", name: "record", sub: "tourRecord", Scene: () => {
    const n = Math.floor(useBeat(1500, 1) % 3), lines = am() ? ["የዛሬው ትምህርት ስለ ዓባይ ወንዝ ነው።", "ይህ በፈተና ላይ ይመጣል።", "የቤት ሥራው ለሰኞ ነው።"] : ["Today's lecture is about the Blue Nile.", "This will be on the exam.", "The homework is for Monday."];
    return <div class="phone">{lines.map((s, k) => <p key={s} class={"msg found in" + (k === n ? " now" : "")}><b>{["0:03", "12:40", "48:15"][k]}</b>{s}{k === 1 && <Icon n="flag" s={16} fill />}</p>)}<div class="talker"><Weave n={21} /></div></div>;
  } },
  { tone: "captions", name: "subtitles", sub: "tourSubs", Scene: () => {
    const n = Math.floor(useBeat(1700, 0) % 3), lines = am() ? ["ቡናውን መጀመሪያ እንቆላለን", "ሽታው ቤቱን ሲሞላው", "ከዚያ በጀበና እናፈላለን"] : ["First we roast the coffee", "until the smell fills the house", "then we brew it in the jebena"];
    return <div class="film"><svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><rect width="320" height="200" fill="#c8402a" /><circle cx="236" cy="70" r="44" fill="#ffc629" /><path d="M0 140 70 96l60 34 66-44 124 66v50H0z" fill="#8c2417" /><path d="M0 200v-34c80-16 230-16 320 0v34z" fill="#3b120c" />
      <path d="M118 176c-20-4-26-34-6-46l6-26h16l6 26c20 12 14 42-6 46z" fill="#17201c" /><path d="M138 130c18-10 26-14 34-22M112 134c-14-2-18 14-8 20" fill="none" stroke="#17201c" stroke-width="6" stroke-linecap="round" /><path d="M126 98c-6-10 8-14 2-26M136 96c-4-8 6-12 2-20" fill="none" stroke="#ffe9b8" stroke-width="3" stroke-linecap="round" /></svg><p key={n}>{lines[n]}</p></div>;
  } },
  { tone: "forms", name: "forms", sub: "tourForms", Scene: () => {
    const n = useBeat(900, 5) % 6, rows: [string, string][] = am() ? [["ሙሉ ስም", "አልማዝ በቀለ"], ["ዋና ሰብል", "ጤፍ"], ["የመሬት ስፋት", "2.5 ሄክታር"]] : [["Full name", "Almaz Bekele"], ["Main crop", "Teff"], ["Farm size", "2.5 hectares"]];
    return <div class="phone">{rows.map(([a, b], k) => <div key={a} class={"line" + (n > k ? " in" : "")}><small>{a}</small><strong>{n > k ? b : " "}</strong><span>{n > k ? <Icon n="check" s={18} /> : <Icon n="mic" s={18} />}</span></div>)}</div>;
  } },
  { tone: "captions", name: "captions", sub: "tourCaptions", Scene: () => {
    const n = useBeat(380, 20) % 18;
    return <div class="reader"><p><Words s={am() ? "ዛሬ የምንወያየው ስለ ንጹህ ውኃ ነው። ጥያቄ ያለው እጁን ያንሳ።" : "Today we talk about clean water. Raise your hand if you have a question."} n={n} /></p></div>;
  } },
];
/** What the app does, shown as it happens. Goes on by itself until someone picks one. */
export function Showcase() {
  useApp();
  const [k, setK] = useState(0), [auto, setAuto] = useState(!calm()), { Scene, tone, sub, name } = SCENES[k];
  useEffect(() => { if (!auto) return; const i = setInterval(() => setK((x) => (x + 1) % SCENES.length), 8000); return () => clearInterval(i); }, [auto]);
  return (
    <div class="show" data-tone={tone}>
      <div class="pick" role="group">{SCENES.map((s, i) => <button type="button" key={s.name} aria-pressed={i === k} onClick={() => { setK(i); setAuto(false); }}>{t(s.name)}</button>)}</div>
      <div class="stageset" key={k}><div class="say"><h3>{t(name)}</h3><p>{t(sub)}</p></div><Scene /></div>
    </div>
  );
}
const Facts = () => <div class="facts">{([["0", "factNet"], ["0", "factSent"], [mb(CATALOG[0].bytes), "factSize"]] as const).map(([n, k]) => <p key={k}><b>{n}</b><span>{t(k)}</span></p>)}</div>;
export const Tour = () => <Page title={t("tour")} up="settings" wide><Showcase /><Facts /></Page>;

/** The first thing anyone sees, and where the language is downloaded. */
export function Setup() {
  return (
    <div class="landing">
      <div class="hero">
        <header><strong>ድምፅ</strong><UiLang /></header>
        <div class="cols">
          <div class="pitch"><h1>{t("slogan")}</h1><p>{t("tagline")}</p><Typing /></div>
          <div class="start"><h2>{t("setupTitle")}</h2><p class="meta">{t("setupText")}</p><Packs /></div>
        </div>
        <Weave n={72} />
      </div>
      <section><h2>{t("showTitle")}</h2><Showcase /></section>
      <section><Facts /></section>
      <footer><div class="tibeb" /><p>{t("privacy")}</p></footer>
    </div>
  );
}
