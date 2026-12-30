import { useEffect, useRef, useState } from "preact/hooks";
import { CATALOG, packInfo } from "../store/catalog";
import { download, installed, installFile, packFile, partial, removePack } from "../store/packs";
import { persist } from "../store/db";
import { native } from "../engine/native";
import { unload } from "../engine/engine";
import { explain, t, pick } from "../i18n";
import { setPacks, state, toast, useApp } from "../state";
import { ask, FileButton, giveFile, Icon } from "../ui";

export const mb = (n: number) => (n / 1e6).toFixed(n < 1e7 ? 1 : 0);

// a download goes on while the person looks around the app
interface Run { got: number; stop: AbortController }
const running = new Map<string, Run>(), listeners = new Set<() => void>();
const tell = () => listeners.forEach((f) => f());
async function start(id: string) {
  if (running.has(id)) return;
  const r: Run = { got: await partial(id), stop: new AbortController() };
  running.set(id, r);
  tell();
  persist();
  try {
    await download(id, (n) => { r.got = n; tell(); }, r.stop.signal);
    setPacks(await installed());
    toast(t("ready", { n: packInfo(id)!.name }));
  } catch (e) { if ((e as Error).name !== "AbortError") toast(explain(e)); }
  running.delete(id);
  tell();
}
/** A drop in the connection is not the person's problem: go on when it is back. */
addEventListener("online", () => { for (const p of CATALOG) partial(p.id).then((n) => { if (n && !state.packs?.includes(p.id)) start(p.id); }); });

export function Pack({ id }: { id: string }) {
  const { packs } = useApp(), p = packInfo(id)!, has = packs?.includes(id), run = running.get(id);
  const [kept, setKept] = useState(0), [, draw] = useState(0), alive = useRef(true);
  useEffect(() => { partial(id).then((n) => alive.current && setKept(n)); }, [!!run]);
  useEffect(() => { const f = () => draw((n) => n + 1); listeners.add(f); return () => { alive.current = false; listeners.delete(f); }; }, []);
  const got = run?.got ?? kept, part = Math.min(100, (100 * got) / p.bytes);
  const share = async () => { if (native) return native.sharePack(id).catch((e) => toast(explain(e))); const f = await packFile(id); if (f) giveFile(f); };
  const remove = async () => {
    if (!await ask({ text: t("removeLang", { n: p.name }), more: t("removeLangSub", { n: mb(p.bytes) }), yes: t("remove"), danger: true })) return;
    await removePack(id); unload(); setKept(0); setPacks(await installed());
  };
  return (
    <div class={"pack" + (has ? " has" : "")}>
      <span class="disc">{[...p.name][0]}</span>
      <div class="what"><strong>{p.name}</strong><small>{has ? t("installed") : got ? `${mb(got)} ${t("of")} ${mb(p.bytes)} MB · ${Math.floor(part)}%` : `${mb(p.bytes)} MB · ${(p.sub && pick(p.sub)) ?? ""}`}</small></div>
      {has ? <Icon n="check" /> : run ? <button type="button" onClick={() => run.stop.abort()}><Icon n="pause" s={18} />{t("pause")}</button>
        : <button type="button" class="main" onClick={() => start(id)}><Icon n="get" s={20} />{t(got ? "resume" : "download")}</button>}
      {(run || got > 0) && !has && <div class="bead" role="progressbar" aria-valuenow={Math.floor(part)} style={{ "--part": part + "%" }}><i /></div>}
      {has && <div class="row"><button type="button" class="small" onClick={share}><Icon n="share" s={18} />{t("shareFile")}</button>
        {!native && <button type="button" class="small quiet" onClick={remove}>{t("remove")}</button>}</div>}
    </div>
  );
}
export function FromFile() {
  const [got, setGot] = useState(0);
  const take = async ([f]: File[]) => {
    try { const id = await installFile(f, setGot); persist(); setPacks(await installed()); toast(t("ready", { n: packInfo(id)!.name })); } catch (e) { toast(explain(e)); }
    setGot(0);
  };
  return <FileButton class="act" onFiles={take}><Icon n="box" /><span>{got ? mb(got) + " MB…" : t("fromFile")}<small>{t("fromFileSub")}</small></span></FileButton>;
}
export function Packs({ only }: { only?: "missing" }) {
  const { packs } = useApp(), list = CATALOG.filter((p) => !only || !packs?.includes(p.id)), missing = CATALOG.some((p) => !packs?.includes(p.id));
  if (!list.length) return null;
  return <div class="packs">{only && <h3>{t("moreLangs")}</h3>}{list.map((p) => <Pack key={p.id} id={p.id} />)}{missing && <FromFile />}</div>;
}
