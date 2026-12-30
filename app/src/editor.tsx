import { useEffect, useRef, useState } from "preact/hooks";
import { t, type Key } from "./i18n";
import { fromDom, toHtml } from "./text/markdown";
import { Icon } from "./ui";

/** What a page can do with the text from outside: put in speech and punctuation where the cursor was last. */
export interface EditorApi {
  /** Speech so far, shown at the cursor: settled words and those that may still change. */
  live(settled: string, open: string): void;
  /** The speech is over: it becomes ordinary text. */
  settle(text: string): void;
  insert(s: string): void;
  load(md: string): void;
}
type Cmd = "h2" | "strong" | "em" | "mark" | "ul" | "tasks" | "blockquote" | "undo";
const TOOLS: [Cmd, string, Key][] = [["h2", "head", "mHead"], ["strong", "", "mBold"], ["em", "", "mItalic"], ["mark", "mark", "mMark"], ["ul", "ul", "mList"], ["tasks", "task", "mTask"], ["blockquote", "quote", "mQuote"], ["undo", "undo", "mUndo"]];
const SHORT: [RegExp, Cmd | "h1" | "h3" | "ol"][] = [[/^#\s$/, "h1"], [/^##\s$/, "h2"], [/^###\s$/, "h3"], [/^[-*]\s$/, "ul"], [/^1[.)]\s$/, "ol"], [/^\[\s?\]\s$/, "tasks"], [/^>\s$/, "blockquote"]];
const BLANK = "<p><br></p>";

/**
 * A formatted page that is Markdown underneath. Typing "# ", "- ", "[] " or "> " at the start of a line works too.
 */
export function Editor({ value, onChange, hint, label, busy, api, children }: {
  value: string; onChange: (md: string) => void; hint: string; label: string; busy?: boolean; api?: { current: EditorApi | null }; children?: preact.ComponentChildren;
}) {
  const box = useRef<HTMLDivElement>(null), caret = useRef<Range | null>(null), span = useRef<HTMLElement | null>(null);
  const [on, setOn] = useState<string[]>([]), [empty, setEmpty] = useState(!value.trim());
  const timer = useRef(0), change = useRef(onChange);
  change.current = onChange;
  const tell = () => { clearTimeout(timer.current); timer.current = 0; change.current(fromDom(box.current!)); };
  const touched = () => {
    const b = box.current!;
    if (!b.firstChild) b.innerHTML = BLANK;
    setEmpty(!b.textContent!.trim() && !b.querySelector("li,h1,h2,h3,hr,blockquote"));
    clearTimeout(timer.current);
    timer.current = window.setTimeout(tell, 250);
  };
  const up = (sel: string) => { const n = getSelection()?.anchorNode, e = n?.nodeType === 1 ? (n as Element) : n?.parentElement, f = e?.closest(sel); return f && box.current!.contains(f) && f !== box.current ? f : null; };

  useEffect(() => {
    const b = box.current!;
    b.innerHTML = toHtml(value) || BLANK;
    try { document.execCommand("defaultParagraphSeparator", false, "p"); } catch { /* an old browser: it uses <div>, which is understood too */ }
    const look = () => {
      const s = getSelection();
      if (!s?.rangeCount || !b.contains(s.anchorNode)) return;
      caret.current = s.getRangeAt(0).cloneRange();
      setOn(["h1", "h2", "h3", "strong", "em", "mark", "ul", "blockquote"].filter((x) => up(x + (x === "strong" ? ",b" : x === "em" ? ",i" : x === "ul" ? ":not(.tasks)" : ""))).concat(up("ul.tasks") ? "tasks" : []));
    };
    document.addEventListener("selectionchange", look);
    return () => { document.removeEventListener("selectionchange", look); if (timer.current) { clearTimeout(timer.current); change.current(fromDom(b)); } };
  }, []);

  const run = (c: Cmd | "h1" | "h3" | "ol") => {
    const b = box.current!, s = getSelection()!, exec = (n: string, v?: string) => document.execCommand(n, false, v);
    if (!b.contains(s.anchorNode)) {
      b.focus();
      if (caret.current && b.contains(caret.current.startContainer)) { s.removeAllRanges(); s.addRange(caret.current); } else { s.selectAllChildren(b); s.collapseToEnd(); }
    }
    if (c === "undo") exec("undo");
    else if (c === "strong") exec("bold");
    else if (c === "em") exec("italic");
    else if (c === "mark") {
      const m = up("mark"), text = m ? m.textContent! : s.toString();
      if (m) s.getRangeAt(0).selectNode(m);
      const d = document.createElement("i");
      d.textContent = text;
      if (text) exec("insertHTML", m ? d.innerHTML : `<mark>${d.innerHTML}</mark>`);
    } else if (/^(h\d|blockquote)$/.test(c)) exec("formatBlock", up(c) ? "p" : c);
    else {
      const list = up("ul,ol"), tasks = !!list?.classList.contains("tasks");
      if (c === "tasks" && list?.tagName === "UL" && !tasks) list.className = "tasks";
      else if (c === "ul" && tasks) list!.className = "";
      else {
        exec(c === "ol" ? "insertOrderedList" : "insertUnorderedList");
        const now = up("ul,ol");
        if (now) { now.className = c === "tasks" ? "tasks" : ""; const p = now.parentElement; if (p?.tagName === "P") p.replaceWith(...p.childNodes); }
      }
    }
    touched();
  };
  const input = (e: InputEvent) => {
    if (e.data === " ") {
      const s = getSelection()!, n = s.anchorNode, block = up("p,div");
      if (n?.nodeType === 3 && block && !up("li") && block.firstChild === n) {
        const typed = n.nodeValue!.slice(0, s.anchorOffset).replace(/\u00a0/g, " "), hit = SHORT.find(([re]) => re.test(typed));
        if (hit) { s.setBaseAndExtent(n, 0, n, s.anchorOffset); document.execCommand("delete"); run(hit[1]); return; }
      }
    }
    const item = up("li");
    if (e.data === " " && item && item.parentElement!.tagName === "UL" && /^\[[ x]?\][ \u00a0]$/.test(item.textContent!)) {
      // "- [ ] " typed one after the other: the list becomes one to tick off
      item.classList.toggle("done", item.textContent!.includes("x"));
      item.textContent = "";
      item.append(document.createElement("br"));
      item.parentElement!.className = "tasks";
      getSelection()!.setPosition(item, 0);
    }
    if (e.inputType === "insertParagraph") { const li = up("li"); if (li && !li.textContent) li.className = ""; }
    touched();
  };
  const paste = (e: ClipboardEvent) => {
    e.preventDefault();
    const s = e.clipboardData?.getData("text/plain") ?? "";
    if (/\n/.test(s.trim())) document.execCommand("insertHTML", false, toHtml(s)); else document.execCommand("insertText", false, s);
  };
  const press = (e: MouseEvent) => {
    // the time of a reminder is one piece: writing goes on after it
    const bell = (e.target as Element).closest?.("time");
    if (bell) { const r = document.createRange(), s = getSelection()!; r.setStartAfter(bell); r.collapse(true); s.removeAllRanges(); s.addRange(r); return; }
    const li = (e.target as Element).closest?.(".tasks > li");
    if (li && !busy && e.clientX - li.getBoundingClientRect().left < 34) { e.preventDefault(); li.classList.toggle("done"); touched(); }
  };

  /** Where the cursor was last, or the end. */
  const place = (): Range => {
    const b = box.current!, r = caret.current;
    if (r && b.contains(r.startContainer) && r.startContainer !== b) { const c = r.cloneRange(); c.collapse(false); return c; }
    const last = (b.lastElementChild ?? b.appendChild(document.createElement("p"))) as Element, end = document.createRange();
    const at = /^(UL|OL)$/.test(last.tagName) && last.lastElementChild ? last.lastElementChild : last.tagName === "HR" ? b.appendChild(document.createElement("p")) : last;
    if (at.childNodes.length === 1 && at.firstChild!.nodeName === "BR") at.textContent = "";
    end.selectNodeContents(at);
    end.collapse(false);
    return end;
  };
  const around = (n: Node): [string, string] => {
    const block = blockOf(n), a = document.createRange(), z = document.createRange();
    a.selectNodeContents(block); a.setEndBefore(n); z.selectNodeContents(block); z.setStartAfter(n);
    return [a.toString(), z.toString()];
  };
  const blockOf = (n: Node): Element => { let e = n.parentElement!; while (e !== box.current && !/^(P|DIV|LI|H\d|BLOCKQUOTE)$/.test(e.tagName)) e = e.parentElement!; return e; };
  const after = (n: Node) => { const r = document.createRange(); r.setStartAfter(n); r.collapse(true); caret.current = r; };

  if (api) api.current = {
    live(settled, open) {
      const b = box.current!;
      if (!span.current || !b.contains(span.current)) {
        const s = (span.current = document.createElement("span"));
        s.className = "live";
        place().insertNode(s);
      }
      const s = span.current, o = document.createElement("span"), pre = /\S$/.test(around(s)[0]) ? " " : "";
      o.className = "open";
      o.textContent = open ? (settled ? " " : "") + open : "";
      s.replaceChildren(pre + settled, o);
      if (settled || open) setEmpty(false);
      s.scrollIntoView({ block: "nearest" });
    },
    settle(text) {
      const s = span.current;
      span.current = null;
      if (!s) return;
      const parts = text.split(/\n+/).map((x) => x.trim()).filter(Boolean), block = blockOf(s), [pre, post] = around(s);
      if (!parts.length) { s.remove(); if (!block.firstChild) block.append(document.createElement("br")); touched(); return; }
      const rest = document.createRange();
      rest.selectNodeContents(block);
      rest.setStartAfter(s);
      const tail = rest.extractContents();
      let node: Text = document.createTextNode((/\S$/.test(pre) ? " " : "") + parts[0]), last: Element = block;
      s.replaceWith(node);
      for (const x of parts.slice(1)) {
        const p = document.createElement(block.tagName === "LI" ? "li" : "p");
        p.append((node = document.createTextNode(x)));
        last.after(p);
        last = p;
      }
      after(node);
      if (/^\S/.test(post) && !/^[።፣፤?!.,]/.test(post)) last.append(" ");
      last.append(tail);
      touched();
    },
    insert(x) {
      const r = place();
      if (r.startContainer.nodeType === 3 && r.startOffset && /\s/.test(r.startContainer.nodeValue![r.startOffset - 1])) (r.startContainer as Text).deleteData(r.startOffset - 1, 1);
      const n = document.createTextNode(x);
      r.insertNode(n);
      after(n);
      touched();
    },
    load(md) { box.current!.innerHTML = toHtml(md) || BLANK; caret.current = null; touched(); tell(); },
  };

  return (
    <div class="editor">
      <div class="tools" role="toolbar" aria-label={t("mTools")}>{TOOLS.map(([c, icon, name]) => (
        // kept from taking the cursor out of the text
        <button type="button" key={c} disabled={busy} title={t(name)} aria-label={t(name)} aria-pressed={c === "undo" ? undefined : on.includes(c)} onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()} onClick={() => run(c)}>
          {icon ? <Icon n={icon} s={21} /> : c === "strong" ? <b>B</b> : <i>I</i>}</button>))}{children}</div>
      <div ref={box} class={"doc" + (empty ? " blank" : "")} contentEditable={!busy} role="textbox" aria-multiline="true" aria-label={label} data-hint={hint} spellcheck={false}
        onInput={(e) => input(e as unknown as InputEvent)} onPaste={paste} onClick={press} onBlur={() => { if (timer.current) tell(); }} />
    </div>
  );
}
