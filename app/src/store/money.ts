import { all, del, put, uid, type Entry } from "./db";
import { KINDS, type Deal, type MoneyKind } from "../text/money";

/** The notebook lives among the form entries, so backups hold it as well. */
const FORM = "money";
const read = (e: Entry): Deal => {
  const v = e.values;
  return { id: e.id, at: e.created, kind: KINDS.includes(v.kind as MoneyKind) ? (v.kind as MoneyKind) : "in", amount: +v.amount || 0, what: v.what ?? "", qty: v.qty ?? "", who: v.who ?? "" };
};
export const deals = async (): Promise<Deal[]> => (await all<Entry>("entries")).filter((e) => e.form === FORM).map(read).sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : -1));
export async function saveDeal(d: Omit<Deal, "id"> & { id?: string }): Promise<Deal> {
  const id = d.id ?? uid(), values: Record<string, string> = { kind: d.kind, amount: String(d.amount) };
  for (const k of ["what", "qty", "who"] as const) if (d[k].trim()) values[k] = d[k].trim();
  await put("entries", { id, form: FORM, created: d.at, ...(d.id ? { edited: Date.now() } : {}), values } satisfies Entry);
  return { ...d, id };
}
export const dropDeal = (id: string) => del("entries", id);
export async function dropDeals() { for (const d of await deals()) await dropDeal(d.id); }
