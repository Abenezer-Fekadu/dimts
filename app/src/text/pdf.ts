import { parse } from "./markdown";

/**
 * A note as an A4 PDF, made on the device. The pages are drawn as pictures with the phone's own letters: fidel looks right
 * on every reader and printer, without a font of a megabyte in the file. (The text can't be selected; that is what .html is for.)
 */
const W = 1488, H = 2105, X = 170, TOP = 170, LOW = 180; // 180 dots per inch
type Run = { s: string; bold?: boolean; it?: boolean; mark?: boolean };
/** **bold**, *italic* and ==marked== pieces of a line. */
export function runs(s: string): Run[] {
  const out: Run[] = [];
  let at = 0;
  for (const m of s.matchAll(/\*\*(\S(?:.*?\S)?)\*\*|==(\S(?:.*?\S)?)==|(?<![*\w])\*([^\s*](?:[^*]*[^\s*])?)\*(?!\w)/g)) {
    if (m.index! > at) out.push({ s: s.slice(at, m.index) });
    out.push(m[1] ? { s: m[1], bold: true } : m[2] ? { s: m[2], mark: true } : { s: m[3], it: true });
    at = m.index! + m[0].length;
  }
  if (at < s.length) out.push({ s: s.slice(at) });
  return out;
}

export async function toPdf(md: string, title: string, clean: (s: string) => string = (s) => s): Promise<File> {
  const pages: HTMLCanvasElement[] = [], font = getComputedStyle(document.documentElement).getPropertyValue("--font");
  let c!: CanvasRenderingContext2D, y = 0;
  const page = () => {
    const e = document.createElement("canvas");
    e.width = W; e.height = H;
    c = e.getContext("2d")!;
    c.fillStyle = "#fff"; c.fillRect(0, 0, W, H);
    c.textBaseline = "alphabetic";
    pages.push(e);
    y = TOP;
  };
  const need = (h: number) => { if (y + h > H - LOW) page(); };
  /** Text over as many lines as it takes; `lead` is put before the first. */
  const write = (text: string, o: { size?: number; bold?: boolean; color?: string; x?: number; lead?: string; done?: boolean } = {}) => {
    const { size = 32, bold = false, color = "#14231d", x = X, lead = "" } = o, high = size * 1.72, wide = W - X - x;
    const set = (r: Run) => { c.font = `${r.it ? "italic " : ""}${bold || r.bold ? 700 : 400} ${size}px ${font}`; };
    for (const [n, part] of text.split("\n").entries()) {
      const words = runs(clean(part)).flatMap((r) => r.s.split(/(?<=\s)/).map((s) => ({ ...r, s })));
      let row: Run[] = [], used = 0, first = n === 0;
      const flush = () => {
        need(high);
        const base = y + size * 1.15;
        if (first && lead) { c.fillStyle = "#c8402a"; c.font = `700 ${size}px ${font}`; c.fillText(lead, x - 46, base); }
        let at = x;
        for (const r of row) {
          set(r);
          const w = c.measureText(r.s).width;
          if (r.mark) { c.fillStyle = "#ffe08a"; c.fillRect(at - 3, y + size * 0.2, w + 6, size * 1.3); }
          c.fillStyle = o.done ? "#6b7a73" : color;
          c.fillText(r.s, at, base);
          at += w;
        }
        y += high; row = []; used = 0; first = false;
      };
      for (let w of words) {
        set(w);
        let wide1 = c.measureText(w.s.trimEnd()).width;
        if (row.length && used + wide1 > wide) flush();
        // a word longer than the line
        while (wide1 > wide) { let k = w.s.length; while (k > 1 && c.measureText(w.s.slice(0, k)).width > wide) k--; row.push({ ...w, s: w.s.slice(0, k) }); flush(); w = { ...w, s: w.s.slice(k) }; set(w); wide1 = c.measureText(w.s).width; }
        row.push(w); used += c.measureText(w.s).width;
      }
      flush();
    }
  };
  page();
  for (const b of parse(md)) {
    if (b.t === "h") { const size = [52, 40, 35][b.level - 1]; if (y > TOP) y += size * 0.5; need(size * 1.72 + 80); write(b.s, { size, bold: true, color: b.level > 1 ? "#00684a" : undefined }); y += 10; }
    else if (b.t === "p") { write(b.s); y += 20; }
    else if (b.t === "q") { const from = y, on = pages.length; write(b.s, { x: X + 40 }); if (pages.length === on) { c.fillStyle = "#ffc629"; c.fillRect(X, from + 6, 8, y - from - 6); } y += 20; }
    else if (b.t === "hr") { need(60); y += 24; c.fillStyle = "#c9d5cf"; c.fillRect(X, y, W - 2 * X, 2); y += 30; }
    else if (b.t === "task") { b.items.forEach((i) => write(i.s, { x: X + 50, lead: i.done ? "✓" : "☐", done: i.done })); y += 20; }
    else if ("items" in b) { b.items.forEach((s, k) => write(s, { x: X + 50, lead: b.t === "ol" ? k + 1 + "." : "•" })); y += 20; }
  }
  if (pages.length > 1) pages.forEach((e, k) => { const p = e.getContext("2d")!; p.font = `400 24px ${font}`; p.fillStyle = "#6b7a73"; p.textAlign = "center"; p.fillText(`${k + 1} / ${pages.length}`, W / 2, H - 80); });
  const jpegs: Uint8Array[] = [];
  for (const e of pages) jpegs.push(new Uint8Array(await (await new Promise<Blob>((r, no) => e.toBlob((x) => (x ? r(x) : no(new Error("full"))), "image/jpeg", 0.82))).arrayBuffer()));
  return new File([build(jpegs) as BlobPart], title.replace(/[\\/:*?"<>|\n]/g, " ").trim().slice(0, 80) + ".pdf", { type: "application/pdf" });
}

/** The file around the pictures. */
export function build(jpegs: Uint8Array[], w = W, h = H): Uint8Array {
  const enc = new TextEncoder(), parts: Uint8Array[] = [], at: number[] = [];
  let size = 0;
  const add = (x: string | Uint8Array) => { const b = typeof x === "string" ? enc.encode(x) : x; parts.push(b); size += b.length; };
  const obj = (n: number, body: () => void) => { at[n] = size; add(`${n} 0 obj\n`); body(); add("\nendobj\n"); };
  add("%PDF-1.4\n"); add(new Uint8Array([37, 226, 227, 207, 211, 10]));
  obj(1, () => add("<< /Type /Catalog /Pages 2 0 R >>"));
  obj(2, () => add(`<< /Type /Pages /Count ${jpegs.length} /Kids [${jpegs.map((_, k) => `${3 + k * 3} 0 R`).join(" ")}] >>`));
  jpegs.forEach((j, k) => {
    const n = 3 + k * 3, draw = "q 595 0 0 842 0 0 cm /I Do Q";
    obj(n, () => add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${n + 1} 0 R /Resources << /XObject << /I ${n + 2} 0 R >> >> >>`));
    obj(n + 1, () => add(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`));
    obj(n + 2, () => { add(`<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${j.length} >>\nstream\n`); add(j); add("\nendstream"); });
  });
  const start = size, count = 3 + jpegs.length * 3;
  add(`xref\n0 ${count}\n0000000000 65535 f \n${Array.from({ length: count - 1 }, (_, k) => String(at[k + 1]).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  const out = new Uint8Array(size);
  parts.reduce((p, b) => (out.set(b, p), p + b.length), 0);
  return out;
}
