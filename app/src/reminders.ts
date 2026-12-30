import { native } from "./engine/native";
import { items } from "./store/db";
import { t, whenText } from "./i18n";
import { set, state, toast } from "./state";
import { tasks, type Task } from "./text/tasks";
import { following } from "./text/when";
import { change } from "./views/home";
import { tick } from "./text/tasks";

export const keyOf = (k: Task) => k.id + "\n" + k.s;
let sent = "", last = Date.now(), ring: (Task & { text: string })[] = [];
/** Whoever reminds knows of every open task with a time: the phone itself in the Android app, this page elsewhere. */
export async function syncReminders() {
  const all = await items(), secret = new Set(all.filter((i) => i.locked).map((i) => i.id)), list = tasks(all).map((k) => ({ ...k, text: secret.has(k.id) ? t("private") : k.s })).filter((k) => k.at && !k.done);
  ring = list;
  if (!native) return;
  const o = { list: list.map((k) => ({ id: keyOf(k), text: k.text, at: k.at!, repeat: k.repeat ?? "" })), labels: { channel: t("reminder"), done: t("done"), later: t("snooze") } }, s = JSON.stringify(o);
  if (s !== sent) { sent = s; await native.remind(o).catch(() => { sent = ""; }); }
}
/** What was ticked on the notification itself while the app was closed. */
async function takeDone() {
  const done = await native!.remindDone().catch((): string[] => []);
  if (!done.length) return;
  for (const k of tasks(await items()).filter((x) => !x.done && done.includes(keyOf(x)))) await change(k.id, (n) => tick(n, k, true));
}
/** Asks the phone or browser for notifications, the first time one is needed. */
export async function allow(): Promise<boolean> {
  if (native) return native.remindAllow().catch(() => false);
  if (typeof Notification === "undefined") return false;
  try { return (Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission) === "granted"; } catch { return false; }
}
function look() {
  const now = Date.now();
  for (const k of ring) {
    // something that repeats rings at each of its times, also when the last was not ticked
    const at = k.repeat && k.at! <= last ? following(k.at!, k.repeat, last) : k.at!;
    if (at <= last || at > now) continue;
    toast("⏰ " + k.text);
    if (typeof Notification !== "undefined" && Notification.permission === "granted") navigator.serviceWorker?.getRegistration().then((r) => r?.showNotification(k.text, { body: whenText(at), icon: "icon-192.png", tag: keyOf(k), requireInteraction: true })).catch(() => {});
    set({ library: state.library + 1 });
  }
  last = now;
}
export function startReminders() {
  if (native) {
    takeDone();
    document.addEventListener("visibilitychange", () => { if (!document.hidden) takeDone(); });
  } else setInterval(look, 5000);
}
