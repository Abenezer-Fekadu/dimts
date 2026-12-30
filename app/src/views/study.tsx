import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { get, parts, put, type Item } from "../store/db";
import { wav } from "../audio/adpcm";
import { cards, graded, type Card } from "../text/study";
import { segments } from "../text/words";
import { toText } from "../text/markdown";
import { day, t } from "../i18n";
import { shown } from "../lock";
import { useApp } from "../state";
import { back, leave } from "../nav";
import { Empty, Icon, Page } from "../ui";
import { Locked } from "./private";

/** Cards from a lecture: a key sentence with a gap, think, look, say how it went. What was hard comes back first. */
export function Study({ id }: { id: string }) {
  useApp();
  const [item, setItem] = useState<Item | null>(null), [queue, setQueue] = useState<Card[] | null>(null), [open, setOpen] = useState(false), [url, setUrl] = useState("");
  const [knew, setKnew] = useState(0), total = useRef(0), missed = useRef(new Set<string>()), audio = useRef<HTMLAudioElement>(null), stop = useRef(0), fresh = useRef<Item | null>(null);
  const segs = useMemo(() => (item ? segments(item.words) : []), [item?.words]);
  const all = useMemo(() => {
    if (!item) return [];
    const said = segs.map((s) => s.text);
    return cards(item.dur ? said : toText(item.note ?? "").split(/\n+|(?<=[።.?!])\s+/).map((s) => s.trim()).filter(Boolean));
  }, [item?.id, segs]);
  const start = (every: boolean) => {
    const known = fresh.current?.known ?? {}, now = Date.now(), due = every ? all : all.filter((c) => (known[c.s]?.due ?? 0) <= now);
    const l = [...due].sort((a, b) => (known[a.s]?.box ?? 0) - (known[b.s]?.box ?? 0));
    total.current = l.length; missed.current.clear(); setKnew(0); setOpen(false); setQueue(l);
  };
  useEffect(() => { get<Item>("items", id).then((i) => { if (i) { fresh.current = i; setItem(i); } else leave("library"); }); }, [id]);
  useEffect(() => { if (item) start(false); }, [all]);
  useEffect(() => {
    if (!item?.dur) return;
    let u = "", on = true;
    parts<Uint8Array>("audio", id).then((p) => { if (on && p.length) setUrl((u = URL.createObjectURL(wav(p)))); });
    return () => { on = false; URL.revokeObjectURL(u); };
  }, [item?.id]);
  if (!item || !queue) return null;
  if (!shown(item)) return <Locked />;
  const [card] = queue, name = item.title || t("study");
  const hear = () => { const a = audio.current, s = segs[card.k]; if (!a || !s) return; stop.current = s.end + 0.2; a.currentTime = Math.max(0, s.start - 0.15); a.play().catch(() => {}); };
  const grade = async (ok: boolean) => {
    audio.current?.pause();
    // a card missed today starts again from the first box, even if it is known a minute later
    const known = { ...fresh.current!.known, [card.s]: graded(missed.current.has(card.s) ? undefined : fresh.current!.known?.[card.s], ok) };
    if (!ok) missed.current.add(card.s);
    fresh.current = { ...fresh.current!, known };
    setOpen(false);
    if (ok) setKnew((n) => n + 1);
    setQueue((q) => (ok ? q!.slice(1) : [...q!.slice(1), q![0]]));
    const now = await get<Item>("items", id);
    if (now) await put("items", { ...now, known: fresh.current.known });
  };
  const next = Math.min(...all.map((c) => fresh.current?.known?.[c.s]?.due ?? 0));
  return (
    <Page title={t("study")} sub={name} up={"item/" + id} tone="record">
      {all.length < 3 ? <Empty art="file" title={t("studyFew")} text={t("studyFewSub")} />
        : !card ? <div class="empty"><span class="disc"><Icon n="check" /></span><h2>{total.current ? t("studyDone", { n: total.current }) : t("studyNone")}</h2>
          {next > Date.now() && <p>{t("studyNext", { t: day(next) })}</p>}
          <div class="row"><button type="button" class="main big" onClick={() => start(true)}>{t("studyAll")}</button><button type="button" onClick={() => back()}>{t("done")}</button></div></div>
          : <>
            <div class="bead" style={{ "--part": (100 * knew) / total.current + "%" }}><i /></div>
            <p class="meta">{t("studyLeft", { n: queue.length })}</p>
            <div class="flash" aria-live="polite"><p>{card.s.slice(0, card.from)}{open ? <mark>{card.s.slice(card.from, card.to)}</mark> : <span class="gap" aria-label={t("studyGap")}>{" ".repeat(8)}</span>}{card.s.slice(card.to)}</p>
              {open && url && <button type="button" class="small" onClick={hear}><Icon n="play" s={18} />{t("studyHear")}</button>}</div>
            {open ? <div class="grade"><button type="button" class="big" onClick={() => grade(false)}>{t("studyAgain")}</button><button type="button" class="main big" onClick={() => grade(true)}>{t("studyKnew")}</button></div>
              : <div class="grade one"><button type="button" class="main big" onClick={() => setOpen(true)}>{t("studyShow")}</button></div>}
          </>}
      {url && <audio ref={audio} src={url} preload="auto" onTimeUpdate={(e) => { if (e.currentTarget.currentTime >= stop.current) e.currentTarget.pause(); }} />}
    </Page>
  );
}
