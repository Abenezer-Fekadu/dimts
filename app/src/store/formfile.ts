import { all, get, put, type Entry, type Form } from "./db";

/** What may stand in a photo or a place: nothing that could fetch from elsewhere. */
export const PHOTO = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
const PLACE = /^-?\d{1,3}(?:\.\d+)?, -?\d{1,3}(?:\.\d+)?(?: \(±\d+ m\))?$/;

/** A form that travels: first empty, to everyone who helps; then back with their entries. Entries come together by their ids, however often a file is added. */
export const formFile = (form: Form, entries: Entry[], by = "") => new File([JSON.stringify({ dimts: "form", form, entries: entries.map((e) => ({ ...e, by: e.by ?? (by || undefined) })) })], `${form.name.replace(/[\\/:*?"<>|\n]/g, " ").slice(0, 60)}${entries.length && by ? " - " + by.replace(/[\\/:*?"<>|\n]/g, " ").slice(0, 30) : ""}.dimtsform`, { type: "application/octet-stream" });

const str = (x: unknown, n = 4000): x is string => typeof x === "string" && x.length <= n, id = (x: unknown): x is string => str(x, 40) && /^[\w-]+$/.test(x), num = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
/** Only what a form is made of is taken from a file: it comes from somewhere else. */
export function readForm(text: string): { form: Form; entries: Entry[] } {
  let j: any;
  try { j = JSON.parse(text); } catch { throw new Error("formfile"); }
  const f = j?.form, types = ["text", "number", "choice", "date", "photo", "place"];
  if (j?.dimts !== "form" || !id(f?.id) || !str(f?.name, 200) || !Array.isArray(f?.fields) || !f.fields.length || f.fields.some((x: any) => !id(x?.id) || !str(x?.label, 500) || !types.includes(x?.type))) throw new Error("formfile");
  const form: Form = { id: f.id, name: f.name, created: num(f.created) ? f.created : Date.now(), ...(str(f.from, 20) ? { from: f.from } : {}),
    fields: f.fields.map((x: any) => ({ id: x.id, label: x.label, type: x.type, ...(Array.isArray(x.options) ? { options: x.options.filter((o: unknown) => str(o, 200)) } : {}), ...(str(x.hints) ? { hints: x.hints } : {}) })) };
  const known = new Map(form.fields.map((x) => [x.id, x.type]));
  const entries = (Array.isArray(j.entries) ? j.entries : []).filter((e: any) => id(e?.id) && num(e?.created) && e.values && typeof e.values === "object").map((e: any): Entry => ({
    id: e.id, form: form.id, created: e.created, ...(num(e.edited) ? { edited: e.edited } : {}), ...(str(e.by, 80) ? { by: e.by } : {}),
    values: Object.fromEntries(Object.entries(e.values).filter(([k, v]) => known.has(k) && str(v, 3e6) && (known.get(k) !== "photo" || PHOTO.test(v)) && (known.get(k) !== "place" || PLACE.test(v)))) as Record<string, string> }));
  return { form, entries };
}
export async function addForm(file: Blob): Promise<{ id: string; name: string; added: number }> {
  if (file.size > 3e8) throw new Error("formfile");
  const { form, entries } = readForm(await file.text()), has = new Map((await all<Entry>("entries")).map((e) => [e.id, e]));
  // the form on this device stays as it is
  if (!await get<Form>("forms", form.id)) await put("forms", form);
  let added = 0;
  for (const e of entries) { const old = has.get(e.id); if (old && (old.form !== form.id || (old.edited ?? old.created) >= (e.edited ?? e.created))) continue; await put("entries", e); if (!old) added++; }
  return { id: form.id, name: form.name, added };
}
