import type { Key } from "../i18n";
import { t } from "../i18n";
import { Empty, FileButton, Icon, Page, type Tone } from "../ui";
import { ACCEPT, open, Row, useItems } from "./library";
import { shown } from "../lock";
import { useApp } from "../state";
import type { Item } from "../store/db";
import { segments } from "../text/words";

const GROUPS: [Key, [string, Key, Key, string, Tone][]][] = [
  ["toolsCount", [["money", "money", "moneySub", "bag", "dictate"], ["forms", "forms", "formsOwn", "form", "forms"]]],
  ["toolsWrite", [["letters", "letters", "lettersShort", "pen", "file"], ["minutes", "minutes", "minutesShort", "people", "record"]]],
  ["toolsListen", [["who", "whoSaid", "whoSub", "voices", "forms"], ["study", "study", "studyShort", "cards", "file"], ["captions", "captions", "captionsSub", "cap", "captions"]]],
];
/** Everything beyond talking and recording, each with one line that says what it is for. */
export const Tools = () => (
  <Page title={t("tools")} wide>
    <div class="toolbox">{GROUPS.map(([name, list]) => <section key={name}><h2>{t(name)}</h2>
      <div class="panel">{list.map(([to, title, sub, icon, tone]) => <a class="tool" key={to} data-tone={tone} href={"#/" + to}><span class="disc"><Icon n={icon} s={24} /></span><span><strong>{t(title)}</strong><small>{t(sub)}</small></span><Icon n="next" s={18} /></a>)}</div></section>)}</div>
  </Page>
);

const FIT = {
  who: { title: "whoSaid", text: "whoText", tone: "record", fits: (i: Item) => i.dur > 4 && i.done && !i.song && segments(i.words).length > 1 },
  study: { title: "study", text: "studySub", tone: "file", fits: (i: Item) => i.done && i.words.length > 40 },
} satisfies Record<string, { title: Key; text: Key; tone: Tone; fits: (i: Item) => boolean }>;
/** For the tools that work on a recording: which one? */
export function Pick({ tool }: { tool: "who" | "study" }) {
  useApp();
  const { title, text, tone, fits } = FIT[tool], list = useItems()?.filter((i) => shown(i) && fits(i));
  return (
    <Page title={t(title)} up="tools" tone={tone} wide>
      <p class="lead">{t(text)}</p>
      {list && (list.length ? <section><h2>{t("pickOne")}</h2><div class="list">{list.map((i) => <Row key={i.id} i={i} to={tool + "/" + i.id} />)}</div></section>
        : <Empty art={tone} title={t("pickNone")} text={t("pickNoneSub")}><div class="row"><a class="btn main" href="#/record">{t("record")}</a><FileButton class="btn" accept={ACCEPT} onFiles={open}>{t("import")}</FileButton></div></Empty>)}
    </Page>
  );
}
