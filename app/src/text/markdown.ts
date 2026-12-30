/**
 * Notes are kept as Markdown: readable anywhere, a few bytes, and shown and edited here as a formatted page.
 * Known: # ## ### headings, - and 1. lists, - [ ] tasks, > quotes, --- lines, **bold**, *italic*, ==marked==.
 */
import { BELL, readStamp } from "./when";
/** How the time of a reminder is written for people; set by the app (src/i18n.ts). */
export const say = { when: (at: number, repeat: string) => new Date(at).toLocaleString() + (repeat ? " ↻" : "") };
const bell = new RegExp(BELL.source, "g");
export type Block =
  | { t: "h"; level: 1 | 2 | 3; s: string } | { t: "p" | "q"; s: string } | { t: "hr" }
  | { t: "ul" | "ol"; items: string[] } | { t: "task"; items: { s: string; done: boolean }[] };

const LIST = /^\s*(?:([-*•])|(\d+)[.)])\s+(.*)$/;
export function parse(md: string): Block[] {
  const out: Block[] = [];
  let open = false; // the last block still takes lines
  for (const line of md.replace(/\r/g, "").split("\n")) {
    const s = line.trim(), last = out[out.length - 1];
    let m: RegExpMatchArray | null;
    if (!s) { open = false; continue; }
    if ((m = s.match(/^(#{1,3})\s+(.*)$/))) { out.push({ t: "h", level: m[1].length as 1 | 2 | 3, s: m[2] }); open = false; }
    else if (/^(-{3,}|\*{3,})$/.test(s)) { out.push({ t: "hr" }); open = false; }
    else if ((m = s.match(/^>\s?(.*)$/))) { if (open && last.t === "q") last.s += "\n" + m[1]; else out.push({ t: "q", s: m[1] }); open = true; }
    else if ((m = s.match(/^[-*]\s+\[([ xX])\]\s*(.*)$/))) {
      const item = { s: m[2], done: m[1] !== " " };
      if (last?.t === "task") last.items.push(item); else out.push({ t: "task", items: [item] });
      open = false;
    } else if ((m = s.match(LIST))) {
      const t = m[1] ? "ul" : "ol";
      if (last?.t === t) (last as { items: string[] }).items.push(m[3]); else out.push({ t, items: [m[3]] });
      open = false;
    } else { if (open && last.t === "p") last.s += "\n" + s; else out.push({ t: "p", s }); open = true; }
  }
  return out;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** Text is escaped first: nothing in a note can become a tag of its own. */
export const inline = (s: string) => esc(s)
  .replace(/\*\*(\S(?:.*?\S)?)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*\w])\*([^\s*](?:[^*]*[^\s*])?)\*(?!\w)/g, "$1<em>$2</em>")
  .replace(/==(\S(?:.*?\S)?)==/g, "<mark>$1</mark>").replace(/\n/g, "<br>")
  .replace(bell, (_, d: string, r = "") => ` <time contenteditable="false" data-at="${(d + " " + r).trim()}">⏰ ${esc(say.when(readStamp(d), r))}</time>`);

export function toHtml(md: string): string {
  return parse(md).map((b) => {
    switch (b.t) {
      case "h": return `<h${b.level}>${inline(b.s)}</h${b.level}>`;
      case "p": return `<p>${inline(b.s)}</p>`;
      case "q": return `<blockquote>${inline(b.s)}</blockquote>`;
      case "hr": return "<hr>";
      case "task": return `<ul class="tasks">${b.items.map((i) => `<li${i.done ? ' class="done"' : ""}>${inline(i.s) || "<br>"}</li>`).join("")}</ul>`;
      default: return `<${b.t}>${b.items.map((i) => `<li>${inline(i) || "<br>"}</li>`).join("")}</${b.t}>`;
    }
  }).join("");
}

/** What the edited page says, back as Markdown. */
export function fromDom(root: Node): string {
  const wrap = (s: string, m: string) => { const [, a, b, c] = s.match(/^(\s*)([\s\S]*?)(\s*)$/)!; return b ? a + m + b + m + c : s; };
  const text = (n: Node): string => {
    if (n.nodeType === 3) return (n.nodeValue ?? "").replace(/[\u200b\n]/g, "").replace(/\u00a0/g, " ");
    if (n.nodeType !== 1) return "";
    const e = n as HTMLElement, inner = [...n.childNodes].map(text).join("");
    switch (e.tagName) {
      case "BR": return "\n";
      case "TIME": return e.dataset.at ? "⏰ " + e.dataset.at : inner;
      case "B": case "STRONG": return wrap(inner, "**");
      case "I": case "EM": return wrap(inner, "*");
      case "MARK": return wrap(inner, "==");
      case "SPAN": return +e.style.fontWeight >= 600 || e.style.fontWeight === "bold" ? wrap(inner, "**") : e.style.fontStyle === "italic" ? wrap(inner, "*") : inner;
      default: return inner;
    }
  };
  const flat = (n: Node) => text(n).replace(/\s*\n\s*/g, " ").trim();
  const out: string[] = [];
  let loose = "";
  const flush = () => { if (loose.trim()) out.push(loose.trim()); loose = ""; };
  const block = (n: Node) => {
    const tag = n.nodeType === 1 ? (n as HTMLElement).tagName : "";
    if (/^H[1-6]$/.test(tag)) { flush(); const s = flat(n); if (s) out.push("#".repeat(Math.min(3, +tag[1])) + " " + s); }
    else if (tag === "UL" || tag === "OL") {
      flush();
      const tasks = (n as HTMLElement).classList.contains("tasks");
      const items = [...n.childNodes].filter((c) => c.nodeType === 1).map((li, i) =>
        (tasks ? `- [${(li as HTMLElement).classList.contains("done") ? "x" : " "}] ` : tag === "OL" ? `${i + 1}. ` : "- ") + flat(li));
      if (items.length) out.push(items.join("\n"));
    } else if (tag === "BLOCKQUOTE") { flush(); const s = [...n.childNodes].map((c) => text(c) + (/^(P|DIV)$/.test((c as HTMLElement).tagName ?? "") ? "\n" : "")).join("").trim(); if (s) out.push(s.split("\n").map((l) => "> " + l).join("\n")); }
    else if (tag === "HR") { flush(); out.push("---"); }
    else if (tag === "P" || tag === "DIV") {
      flush();
      if ([...n.childNodes].some((c) => /^(H\d|UL|OL|BLOCKQUOTE|HR|P|DIV)$/.test((c as HTMLElement).tagName ?? ""))) { n.childNodes.forEach(block); flush(); }
      else { const s = text(n).trim(); if (s) out.push(s); }
    } else loose += text(n);
  };
  root.childNodes.forEach(block);
  flush();
  return out.join("\n\n");
}

/** Times of reminders in words. */
export const bells = (s: string) => s.replace(bell, (_, d: string, r = "") => ` (${say.when(readStamp(d), r)})`);
const bare = (s: string) => bells(s).replace(/\*\*(\S(?:.*?\S)?)\*\*/g, "$1").replace(/(^|[^*\w])\*([^\s*](?:[^*]*[^\s*])?)\*(?!\w)/g, "$1$2").replace(/==(\S(?:.*?\S)?)==/g, "$1");
/** For places without formatting (SMS), and with `chat` for WhatsApp and Telegram, where *stars* make bold. */
export function toText(md: string, chat = false): string {
  const line = (s: string) => (chat ? bells(s).replace(/\*\*(\S(?:.*?\S)?)\*\*/g, "\u0001$1\u0001").replace(/(^|[^*\w])\*([^\s*](?:[^*]*[^\s*])?)\*(?!\w)/g, "$1_$2_").replace(/\u0001/g, "*").replace(/==(\S(?:.*?\S)?)==/g, "*$1*") : bare(s));
  return parse(md).map((b) => {
    switch (b.t) {
      case "h": return chat ? `*${bare(b.s)}*` : bare(b.s);
      case "p": return line(b.s);
      case "q": return b.s.split("\n").map((s) => (chat ? "> " : "“") + line(s) + (chat ? "" : "”")).join("\n");
      case "hr": return "———";
      case "task": return b.items.map((i) => (i.done ? "✓ " : "☐ ") + line(i.s)).join("\n");
      case "ol": return b.items.map((s, i) => `${i + 1}. ${line(s)}`).join("\n");
      default: return b.items.map((s) => "• " + line(s)).join("\n");
    }
  }).join("\n\n");
}
/** A page of its own, to print, save as PDF or open in Word. */
export const toPage = (md: string, title: string, lang: string) => `<!doctype html><html lang="${lang}"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}</title>
<style>body{font:17px/1.75 "Noto Sans Ethiopic",Nyala,Kefa,Ebrima,sans-serif;max-width:42rem;margin:3rem auto;padding:0 1.25rem;color:#14231d}h1{font-size:2rem;line-height:1.3}h2{color:#00684a;border-bottom:3px solid #ffc629;padding-bottom:.2rem;margin-top:2rem}blockquote{margin:1rem 0;padding:.6rem 1rem;background:#eef6f2;border-radius:10px}mark{background:#ffe08a}.tasks{list-style:"☐  "}.done{list-style:"✓  "}</style><body>${toHtml(md)}</body></html>`;
