import { Refusal } from "./types.ts";

export interface ElementNode {
  kind: "element";
  tag: string;
  attrs: Map<string, string>;
  children: Node[];
  parent: ElementNode | null;
  line: number;
  column: number;
  raw: string;
}
export interface TextNode { kind: "text"; text: string; parent: ElementNode | null; }
export type Node = ElementNode | TextNode;

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
const RAW = new Set(["script", "style", "textarea", "title"]);
const IMPLIED_CLOSE: Record<string, string[]> = {
  p: ["p", "div", "section", "article", "ul", "ol", "table", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "pre", "form", "header", "footer", "main", "nav"],
  li: ["li"], dt: ["dt", "dd"], dd: ["dt", "dd"], tr: ["tr"], td: ["td", "th", "tr"], th: ["td", "th", "tr"],
  option: ["option", "optgroup"], thead: ["tbody", "tfoot"], tbody: ["tbody", "tfoot"],
};

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", copy: "(c)", reg: "(r)",
  hellip: "...", mdash: "-", ndash: "-", lsquo: "'", rsquo: "'", ldquo: '"', rdquo: '"',
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z][a-zA-Z0-9]+);/g, (whole, body: string) => {
    if (body.startsWith("#x") || body.startsWith("#X")) {
      const n = parseInt(body.slice(2), 16);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : whole;
    }
    if (body.startsWith("#")) {
      const n = parseInt(body.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : whole;
    }
    return ENTITIES[body.toLowerCase()] ?? whole;
  });
}

function lineCol(src: string, index: number): { line: number; column: number } {
  let line = 1, last = -1;
  for (let i = 0; i < index; i++) if (src[i] === "\n") { line++; last = i; }
  return { line, column: index - last };
}

export interface Document {
  root: ElementNode;
  elements: ElementNode[];
  byId: Map<string, ElementNode[]>;
  source: string;
}

export function parseHtml(source: string): Document {
  const problems: string[] = [];
  if (!source || !source.trim()) problems.push("input is empty");
  if (source.includes("\0")) problems.push("input contains NUL bytes and looks binary");
  if (problems.length) throw new Refusal(problems);

  const root: ElementNode = { kind: "element", tag: "#root", attrs: new Map(), children: [], parent: null, line: 1, column: 1, raw: "" };
  const stack: ElementNode[] = [root];
  const top = () => stack[stack.length - 1];
  let i = 0;
  const n = source.length;

  const pushText = (raw: string) => {
    if (raw) top().children.push({ kind: "text", text: decodeEntities(raw), parent: top() });
  };

  while (i < n) {
    const lt = source.indexOf("<", i);
    if (lt === -1) { pushText(source.slice(i)); break; }
    if (lt > i) pushText(source.slice(i, lt));
    if (source.startsWith("<!--", lt)) {
      const end = source.indexOf("-->", lt + 4);
      if (end === -1) { problems.push(`unterminated comment at line ${lineCol(source, lt).line}`); break; }
      i = end + 3; continue;
    }
    if (source.startsWith("<!", lt) || source.startsWith("<?", lt)) {
      const end = source.indexOf(">", lt);
      if (end === -1) { problems.push(`unterminated declaration at line ${lineCol(source, lt).line}`); break; }
      i = end + 1; continue;
    }
    const close = source.startsWith("</", lt);
    const nameMatch = /^<\/?\s*([a-zA-Z][a-zA-Z0-9-]*)/.exec(source.slice(lt, lt + 80));
    if (!nameMatch) { pushText("<"); i = lt + 1; continue; }
    const tag = nameMatch[1].toLowerCase();
    // find end of tag, respecting quotes
    let j = lt + nameMatch[0].length, quote: string | null = null;
    while (j < n) {
      const c = source[j];
      if (quote) { if (c === quote) quote = null; }
      else if (c === '"' || c === "'") quote = c;
      else if (c === ">") break;
      j++;
    }
    if (j >= n) {
      problems.push(quote ? `unterminated quoted attribute in <${tag}> at line ${lineCol(source, lt).line}` : `unterminated <${tag}> tag at line ${lineCol(source, lt).line}`);
      break;
    }
    const rawTag = source.slice(lt, j + 1);
    const inner = source.slice(lt + nameMatch[0].length, j);
    i = j + 1;
    if (close) {
      for (let k = stack.length - 1; k > 0; k--) {
        if (stack[k].tag === tag) { stack.length = k; break; }
      }
      continue;
    }
    const selfClosing = /\/\s*$/.test(inner);
    const attrs = new Map<string, string>();
    const attrRe = /([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>\/]+)))?/g;
    let m: RegExpExecArray | null;
    const attrSrc = selfClosing ? inner.replace(/\/\s*$/, "") : inner;
    while ((m = attrRe.exec(attrSrc)) !== null) {
      const name = m[1].toLowerCase();
      if (!attrs.has(name)) attrs.set(name, decodeEntities(m[2] ?? m[3] ?? m[4] ?? ""));
    }
    while (stack.length > 1 && IMPLIED_CLOSE[top().tag]?.includes(tag)) stack.pop();
    const pos = lineCol(source, lt);
    const el: ElementNode = { kind: "element", tag, attrs, children: [], parent: top(), line: pos.line, column: pos.column, raw: rawTag.replace(/\s+/g, " ").slice(0, 160) };
    top().children.push(el);
    if (VOID.has(tag) || selfClosing) continue;
    if (RAW.has(tag)) {
      const closeRe = new RegExp(`</${tag}\\s*>`, "i");
      const rest = source.slice(i);
      const cm = closeRe.exec(rest);
      if (!cm) { problems.push(`unterminated <${tag}> element at line ${pos.line}`); el.children.push({ kind: "text", text: rest, parent: el }); i = n; break; }
      const rawText = rest.slice(0, cm.index);
      el.children.push({ kind: "text", text: tag === "title" || tag === "textarea" ? decodeEntities(rawText) : rawText, parent: el });
      i += cm.index + cm[0].length;
      continue;
    }
    stack.push(el);
  }
  if (problems.length) throw new Refusal(problems);

  const elements: ElementNode[] = [];
  const byId = new Map<string, ElementNode[]>();
  const walk = (el: ElementNode) => {
    for (const child of el.children) {
      if (child.kind !== "element") continue;
      elements.push(child);
      const id = child.attrs.get("id");
      if (id) { const list = byId.get(id) ?? []; list.push(child); byId.set(id, list); }
      walk(child);
    }
  };
  walk(root);
  if (!elements.length) throw new Refusal(["input contains no HTML elements"]);
  return { root, elements, byId, source };
}

export function attr(el: ElementNode, name: string): string | null {
  return el.attrs.has(name) ? (el.attrs.get(name) as string) : null;
}
export function hasAttr(el: ElementNode, name: string): boolean { return el.attrs.has(name); }

export function textContent(el: ElementNode, skipHidden = false): string {
  let out = "";
  for (const child of el.children) {
    if (child.kind === "text") out += child.text;
    else {
      if (child.tag === "script" || child.tag === "style") continue;
      if (skipHidden && (attr(child, "aria-hidden") === "true" || hasAttr(child, "hidden"))) continue;
      if (child.tag === "img") out += " " + (attr(child, "alt") ?? "") + " ";
      else if (child.tag === "br") out += " ";
      else out += textContent(child, skipHidden);
    }
  }
  return out.replace(/\s+/g, " ").trim();
}

export function ancestors(el: ElementNode): ElementNode[] {
  const out: ElementNode[] = [];
  let cur = el.parent;
  while (cur && cur.tag !== "#root") { out.push(cur); cur = cur.parent; }
  return out;
}
export function descendants(el: ElementNode): ElementNode[] {
  const out: ElementNode[] = [];
  const walk = (e: ElementNode) => { for (const c of e.children) if (c.kind === "element") { out.push(c); walk(c); } };
  walk(el);
  return out;
}
export function describe(el: ElementNode): string {
  const id = attr(el, "id");
  const cls = (attr(el, "class") ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 2).join(".");
  return el.tag + (id ? `#${id}` : "") + (cls ? `.${cls}` : "");
}
