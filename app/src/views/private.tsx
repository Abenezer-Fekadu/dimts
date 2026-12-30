import { useEffect, useRef, useState } from "preact/hooks";
import { native } from "../engine/native";
import { items, removeItem, type Item } from "../store/db";
import { t } from "../i18n";
import { set, setPrefs, state, toast } from "../state";
import { finger, rightPin, setPin, unlock, wait } from "../lock";
import { dropDeals } from "../store/money";
import { ask, Icon, Page, Sheet } from "../ui";
import { back, useSheet } from "../nav";

/** Four digits, on keys large enough for any thumb. A new PIN is asked for twice. */
export function PinSheet() {
  const s = useSheet("pin"), [pin, setP] = useState(""), [first, setFirst] = useState(""), [bad, setBad] = useState(false), [left, setLeft] = useState(0), [print, setPrint] = useState(false);
  const [renew, setRenew] = useState(false), making = renew || !state.prefs.pin, busy = useRef(false);
  const opened = async () => { set({ open: true, library: state.library + 1 }); await back(); };
  const byFinger = async () => { if (await native!.finger(t("privateOpen"), t("pinUse")).catch(() => false)) opened(); };
  useEffect(() => {
    if (!s.open) return;
    setP(""); setFirst(""); setBad(false); setRenew(false); setLeft(wait());
    if (state.prefs.pin) finger().then((ok) => { setPrint(ok); if (ok) byFinger(); });
    const timer = setInterval(() => setLeft(wait()), 500);
    return () => clearInterval(timer);
  }, [s.open]);
  const press = async (d: string) => {
    if (busy.current || left) return;
    const now = d === "<" ? pin.slice(0, -1) : (pin + d).slice(0, 4);
    setP(now); setBad(false);
    if (now.length < 4 || d === "<") return;
    busy.current = true;
    try {
      if (!making) { if (await rightPin(now)) await opened(); else { setBad(true); setP(""); setLeft(wait()); } }
      else if (!first) { setFirst(now); setP(""); }
      else if (first === now) { await setPin(now); await opened(); toast(t("pinSet")); }
      else { setBad(true); setFirst(""); setP(""); }
    } finally { busy.current = false; }
  };
  useEffect(() => {
    if (!s.open) return;
    const f = (e: KeyboardEvent) => { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === "Backspace") press("<"); };
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  });
  const forgot = async () => {
    if (native) { if (await native.owner(t("privateOpen")).catch(() => false)) { localStorage.removeItem("dimts-tries"); setRenew(true); setP(""); setLeft(0); } else toast(t("pinNoOwner")); return; }
    await back();
    if (!await ask({ text: t("pinReset"), more: t("pinResetSub"), yes: t("pinResetYes"), danger: true })) return;
    for (const i of await items()) if (i.locked) await removeItem(i.id);
    localStorage.removeItem("dimts-tries");
    if (state.prefs.moneyLock) await dropDeals();
    setPrefs({ pin: undefined, moneyLock: false });
    set({ library: state.library + 1 });
  };
  return (
    <Sheet name="pin" title={t(making ? (first ? "pinAgain" : "pinNew") : "pinAsk")}>
      <p class="meta">{left ? t("pinWait", { n: left }) : bad ? t(making ? "pinDiffer" : "pinWrong") : making ? t(native ? "pinNewSub" : "pinNewWeb") : ""}</p>
      <div class={"dots" + (bad ? " bad" : "")} role="status" aria-label={pin.length + " / 4"}>{[0, 1, 2, 3].map((k) => <i key={k} class={k < pin.length ? "on" : ""} />)}</div>
      <div class="pad">{["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => <button type="button" key={d} disabled={!!left} onClick={() => press(d)}>{d}</button>)}
        {print && !making ? <button type="button" class="quiet" onClick={byFinger} aria-label={t("finger")}><Icon n="finger" /></button> : <span />}
        <button type="button" disabled={!!left} onClick={() => press("0")}>0</button><button type="button" class="quiet" onClick={() => press("<")} aria-label={t("delete")}><Icon n="back" /></button></div>
      {!making && <button type="button" class="quiet small" onClick={forgot}>{t("pinForgot")}</button>}
    </Sheet>
  );
}

/** In place of a private text, until it is opened. */
export function Locked({ up = "library" }: { up?: string }) {
  useEffect(() => { unlock(); }, []);
  return <Page title={t("private")} up={up}><div class="empty"><span class="disc"><Icon n="lock" /></span><h2>{t("private")}</h2><p>{t("privateSub")}</p><button type="button" class="main big" onClick={() => unlock()}>{t("privateOpen")}</button></div></Page>;
}

/** Everything that decides who sees an item. */
export async function setLocked(list: Item[], locked: boolean, save: (i: Item) => Promise<unknown>) {
  if (!await unlock()) return;
  for (const i of list) await save({ ...i, locked: locked || undefined });
  set({ library: state.library + 1 });
  toast(t(locked ? "privateOn" : "privateOff"));
}
