import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { get, parts, put, type Item } from "../store/db";
import { wav } from "../audio/adpcm";
import { label } from "../voices/group";
import { listen, tell } from "../voices/voices";
import { segments } from "../text/words";
import { explain, t } from "../i18n";
import { set, state, toast, useApp } from "../state";
import { shown } from "../lock";
import { back, leave, openSheet, replace, useSheet } from "../nav";
import { Empty, Icon, Page, Seg, Sheet, Weave } from "../ui";
import { Locked } from "./private";

/** What someone is called: their name, or a number until there is one. */
export const nameOf = (i: Pick<Item, "names">, who: number) => i.names?.[who]?.trim() || t("person", { n: who + 1 });
export const persons = (i: Pick<Item, "words">) => [...new Set(i.words.flatMap((w) => (w.who === undefined ? [] : [w.who])))].sort((a, b) => a - b);

/** Names stay with their voices when the recording is divided again. */
function carry(old: Item, words: Item["words"]): string[] {
  const names: string[] = [], share = new Map<string, number>();
  old.words.forEach((w, i) => { const a = w.who, b = words[i]?.who; if (a !== undefined && b !== undefined && old.names?.[a]) share.set(b + ":" + a, (share.get(b + ":" + a) ?? 0) + 1); });
  const given = new Set<number>(), taken = new Set<number>();
  for (const [k] of [...share].sort((x, y) => y[1] - x[1])) { const [b, a] = k.split(":").map(Number); if (given.has(b) || taken.has(a)) continue; given.add(b); taken.add(a); names[b] = old.names![a]; }
  return Array.from(names, (n) => n ?? "");
}

/** Tells the people of a recording apart, then asks who they are. */
export function Voices({ id }: { id: string }) {
  const { library } = useApp(), [item, setItem] = useState<Item | null>(null), [count, setCount] = useState(0), [part, setPart] = useState(-1), [one, setOne] = useState(false), [url, setUrl] = useState(""), [on, setOn] = useState(-1);
  const fresh = useRef<Item | null>(null), stop = useRef<AbortController | null>(null), audio = useRef<HTMLAudioElement>(null), end = useRef(0);
  useEffect(() => { let live = true; get<Item>("items", id).then((i) => { if (!live) return; if (i) { fresh.current = i; setItem(i); } else leave("library"); }); return () => { live = false; }; }, [id, library]);
  useEffect(() => { let u = "", live = true; parts<Uint8Array>("audio", id).then((p) => { if (live && p.length) setUrl((u = URL.createObjectURL(wav(p)))); }); return () => { live = false; URL.revokeObjectURL(u); }; }, [id]);
  useEffect(() => () => stop.current?.abort(), []);
  const save = async (p: Partial<Item>) => { const n = { ...fresh.current!, ...p }; fresh.current = n; setItem(n); await put("items", n); set({ library: state.library + 1 }); };
  const divide = async (n: number) => {
    const i = fresh.current;
    if (!i || part >= 0) return;
    setCount(n); setPart(0); setOne(false);
    const c = (stop.current = new AbortController());
    try {
      await listen(i, setPart, c.signal);
      const now = await get<Item>("items", id);
      if (!now) return;
      fresh.current = now;
      const words = label(now.words, tell(id, n)), several = persons({ words }).length > 1;
      // one voice only: nothing to tell apart, so nothing is marked
      await save(several ? { words, names: carry(now, words) } : { words: words.map(({ who: _, ...w }) => w), names: undefined });
      setOne(!several);
    } catch (e) { if ((e as Error).name !== "AbortError") toast(explain(e)); }
    setPart(-1);
  };
  const ready = !!item, can = !!item && item.dur > 0 && item.done && item.words.length > 0 && shown(item), done = item ? persons(item) : [];
  // coming here is asking for it
  useEffect(() => { if (can && !done.length) divide(0); }, [ready, can]);
  const segs = useMemo(() => (item ? segments(item.words) : []), [item?.words]);
  if (!item) return null;
  if (!shown(item)) return <Locked />;
  const time = done.map((p) => segs.reduce((a, s) => a + (s.who === p ? s.end - s.start : 0), 0)), all = time.reduce((a, b) => a + b, 0) || 1;
  const hear = (p: number) => {
    const a = audio.current;
    if (!a) return;
    if (on === p && !a.paused) { a.pause(); return; }
    // the longest thing they said, or its first seconds
    const s = segs.filter((x) => x.who === p).sort((x, y) => y.end - y.start - (x.end - x.start))[0];
    a.currentTime = Math.max(0, s.start - 0.1); end.current = Math.min(s.end + 0.1, s.start + 9); setOn(p);
    a.play().catch(() => setOn(-1));
  };
  return (
    <Page title={t("whoSaid")} sub={item.title} up={"item/" + id} tone="forms">
      {url && <audio ref={audio} src={url} preload="metadata" onPause={() => setOn(-1)} onTimeUpdate={(e) => { if (e.currentTarget.currentTime >= end.current) e.currentTarget.pause(); }} />}
      {!can ? <Empty art="forms" title={t("whoSaid")} text={t(item.dur ? "unfinished" : "voNoSound")} /> : <>
        <div class="howmany"><h2>{t("voHow")}</h2><Seg label={t("voHow")} value={count} set={divide} of={[[0, t("voAuto")], ...[2, 3, 4, 5, 6].map((n) => [n, String(n)] as const)]} /></div>
        {part >= 0 ? <div class="waits" data-tone="forms"><Weave n={21} /><p>{t("voWork")}</p><div class="bead" role="progressbar" aria-valuenow={Math.round(part * 100)} style={{ "--part": Math.max(3, part * 100) + "%" }}><i /></div><button type="button" class="small quiet" onClick={() => stop.current?.abort()}>{t("voStop")}</button></div>
          : done.length > 1 ? <>
            <p class="lead">{t("voFound", { n: done.length })}</p>
            <div class="voices">{done.map((p, k) => <div class="voice" key={p} data-who={p % 6}>
              <button type="button" class="hear" onClick={() => hear(p)} aria-label={t("voHear")} aria-pressed={on === p}><Icon n={on === p ? "pause" : "play"} s={20} fill={on !== p} /></button>
              <label><Name n={p + 1} now={item.names?.[p] ?? ""} save={(v) => { const names = Array.from({ length: Math.max(p + 1, fresh.current!.names?.length ?? 0) }, (_, i) => fresh.current!.names?.[i] ?? ""); names[p] = v; save({ names }); }} /><small>{t("voShare", { n: Math.round((100 * time[k]) / all) })}</small></label>
              <div class="bead" style={{ "--part": (100 * time[k]) / all + "%" }}><i /></div></div>)}</div>
            <button type="button" class="main big" onClick={() => leaveTo(id)}>{t("voSee")}</button>
          </> : one ? <Empty art="forms" title={t("whoSaid")} text={t("voOne")} /> : <button type="button" class="main big" onClick={() => divide(count)}>{t("voStart")}</button>}
        <p class="meta">{t("voLimit")}</p>
      </>}
    </Page>
  );
}
/** What is being typed is kept here: a sample that ends, or another name being saved, must not wipe it. */
function Name({ n, now, save }: { n: number; now: string; save: (v: string) => void }) {
  const [v, setV] = useState(now);
  useEffect(() => setV(now), [now]);
  return <input value={v} placeholder={t("person", { n })} aria-label={t("voName") + " " + n} onInput={(e) => setV(e.currentTarget.value)} onBlur={() => { if (v.trim() !== now) save(v.trim()); }} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />;
}
/** To the text: back where the person came from there, else in place of this page. */
async function leaveTo(id: string) { if (cameFrom === id) { cameFrom = ""; await back(); } else replace("item/" + id); }
let cameFrom = "";
export const fromItem = (id: string) => { cameFrom = id; };

/** A name was tapped in the text: who said this sentence, and what are they called? */
export function WhoSheet({ item, at, save }: { item: Item; /** The first and last word of the sentence. */ at: [number, number] | null; save: (p: Partial<Item>) => void }) {
  const s = useSheet("whois"), [name, setName] = useState(""), all = persons(item), who = at ? item.words.slice(...at).find((w) => w.who !== undefined)?.who : undefined;
  useEffect(() => { if (s.open && who !== undefined) setName(item.names?.[who] ?? ""); }, [s.open, who]);
  if (!at || who === undefined) return null;
  const give = async (p: number) => { await s.hide(); save({ words: item.words.map((w, i) => (i >= at[0] && i < at[1] && w.who !== undefined ? { ...w, who: p } : w)) }); };
  const rename = async () => {
    await s.hide();
    const n = name.trim(), same = n ? all.find((p) => p !== who && item.names?.[p]?.trim().toLowerCase() === n.toLowerCase()) : undefined;
    // the name of someone who is there already: they are one person
    if (same !== undefined) { save({ words: item.words.map((w) => (w.who === who ? { ...w, who: same } : w)) }); return; }
    const names = Array.from({ length: Math.max(who + 1, item.names?.length ?? 0) }, (_, i) => item.names?.[i] ?? "");
    names[who] = n;
    save({ names });
  };
  return (
    <Sheet name="whois" title={t("voWho")}>
      <div class="chips who">{all.map((p) => <button type="button" key={p} data-who={p % 6} aria-pressed={p === who} onClick={() => (p === who ? s.hide() : give(p))}><i />{nameOf(item, p)}</button>)}
        <button type="button" onClick={() => give(Math.max(...all) + 1)}><Icon n="plus" s={18} />{t("voNew")}</button></div>
      <form class="rename" onSubmit={(e) => { e.preventDefault(); rename(); }}><label class="field"><span>{t("voRename")}</span><input value={name} placeholder={t("person", { n: who + 1 })} onInput={(e) => setName(e.currentTarget.value)} /></label><button type="submit" class="main">{t("save")}</button></form>
    </Sheet>
  );
}
export const askWho = () => openSheet("whois");
