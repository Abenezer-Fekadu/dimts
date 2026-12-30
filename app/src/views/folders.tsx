import { useState } from "preact/hooks";
import { items, put, type Item } from "../store/db";
import { t } from "../i18n";
import { set, setPrefs, state } from "../state";
import { back, useSheet } from "../nav";
import { ask, Icon, Sheet } from "../ui";

export const folders = (list: Pick<Item, "folder">[]) => [...new Set([...state.prefs.folders, ...list.flatMap((i) => i.folder ?? [])])];
export async function moveTo(list: Item[], folder: string) {
  if (folder && !state.prefs.folders.includes(folder)) setPrefs({ folders: [...state.prefs.folders, folder] });
  for (const i of list) await put("items", { ...i, folder: folder || undefined });
  set({ library: state.library + 1 });
}
const NewFolder = ({ done, old = "" }: { done: (name: string) => void; old?: string }) => {
  const [s, setS] = useState(old);
  return <form class="newfolder" onSubmit={(e) => { e.preventDefault(); if (s.trim()) { done(s.trim().slice(0, 40)); setS(""); } }}><input value={s} placeholder={t("folderHint")} aria-label={t("folderName")} onInput={(e) => setS(e.currentTarget.value)} /><button type="submit" class="main" disabled={!s.trim() || s.trim() === old}>{t(old ? "save" : "add")}</button></form>;
};
/** Where one or several texts go. */
export function FolderSheet({ all, now, pick }: { all: string[]; now?: string; pick: (name: string) => void }) {
  const go = async (name: string) => { await back(); pick(name); };
  return <Sheet name="folder" title={t("folderMove")}>
    <div class="choose" role="radiogroup">{["", ...all].map((f) => <button type="button" role="radio" key={f} aria-checked={(now ?? "") === f} onClick={() => go(f)}><span class="disc"><Icon n={f ? "folder" : "list"} s={20} /></span><strong>{f || t("folderNone")}</strong>{(now ?? "") === f && <Icon n="check" />}</button>)}</div>
    <NewFolder done={go} /></Sheet>;
}
/** Above the list: all, each folder, and one more. */
export function FolderBar({ all, at, go }: { all: string[]; at: string; go: (f: string) => void }) {
  const edit = useSheet("folderedit"), add = useSheet("foldernew");
  const rename = async (name: string) => {
    await back();
    for (const i of await items()) if (i.folder === at) await put("items", { ...i, folder: name || undefined });
    setPrefs({ folders: [...new Set(state.prefs.folders.flatMap((f) => (f === at ? (name ? [name] : []) : [f])))] });
    set({ library: state.library + 1 });
    go(name);
  };
  return <div class="folders">
    {all.length > 0 && <button type="button" aria-pressed={!at} onClick={() => go("")}>{t("folderAll")}</button>}
    {all.map((f) => <button type="button" key={f} aria-pressed={at === f} onClick={() => (at === f ? edit.show() : go(f))}><Icon n="folder" s={17} />{f}{at === f && <Icon n="pen" s={14} />}</button>)}
    <button type="button" class="quiet" onClick={add.show}><Icon n="plus" s={17} />{t("folderNew")}</button>
    <Sheet name="foldernew" title={t("folderNew")}><NewFolder done={async (n) => { await back(); setPrefs({ folders: [...new Set([...state.prefs.folders, n])] }); go(n); }} /></Sheet>
    <Sheet name="folderedit" title={at}><NewFolder key={at} old={at} done={rename} />
      <button type="button" class="act danger" onClick={async () => { const old = at; await back(); if (await ask({ text: t("folderDrop", { t: old }), more: t("folderDropSub"), yes: t("remove") })) { for (const i of await items()) if (i.folder === old) await put("items", { ...i, folder: undefined }); setPrefs({ folders: state.prefs.folders.filter((f) => f !== old) }); set({ library: state.library + 1 }); go(""); } }}><Icon n="trash" /><span>{t("folderRemove")}</span></button></Sheet>
  </div>;
}
