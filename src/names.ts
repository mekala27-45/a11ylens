import { ancestors, attr, descendants, hasAttr, textContent, type Document, type ElementNode } from "./parse.ts";

export interface NameResult { name: string; source: string; }

export function labelledByText(el: ElementNode, doc: Document, attribute = "aria-labelledby"): { text: string; missing: string[] } {
  const refs = (attr(el, attribute) ?? "").split(/\s+/).filter(Boolean);
  const missing: string[] = [];
  const parts: string[] = [];
  for (const ref of refs) {
    const target = doc.byId.get(ref)?.[0];
    if (!target) missing.push(ref);
    else parts.push(textContent(target));
  }
  return { text: parts.join(" ").replace(/\s+/g, " ").trim(), missing };
}

export function accessibleName(el: ElementNode, doc: Document): NameResult {
  const ariaLabel = (attr(el, "aria-label") ?? "").trim();
  if (ariaLabel) return { name: ariaLabel, source: "aria-label" };
  if (hasAttr(el, "aria-labelledby")) {
    const { text } = labelledByText(el, doc);
    if (text) return { name: text, source: "aria-labelledby" };
  }
  if (el.tag === "img" || (el.tag === "input" && attr(el, "type") === "image")) {
    const alt = attr(el, "alt");
    if (alt !== null && alt.trim()) return { name: alt.trim(), source: "alt" };
  }
  if (el.tag === "input") {
    const type = (attr(el, "type") ?? "text").toLowerCase();
    if (["submit", "button", "reset"].includes(type)) {
      const value = (attr(el, "value") ?? "").trim();
      if (value) return { name: value, source: "value" };
      if (type === "submit") return { name: "Submit", source: "default value" };
      if (type === "reset") return { name: "Reset", source: "default value" };
    }
  }
  if (el.tag === "svg") {
    const title = descendants(el).find((d) => d.tag === "title");
    if (title && textContent(title)) return { name: textContent(title), source: "svg title" };
  }
  if (el.tag === "fieldset") {
    const legend = el.children.find((c) => c.kind === "element" && c.tag === "legend");
    if (legend && legend.kind === "element" && textContent(legend)) return { name: textContent(legend), source: "legend" };
  }
  if (el.tag === "table") {
    const caption = el.children.find((c) => c.kind === "element" && c.tag === "caption");
    if (caption && caption.kind === "element" && textContent(caption)) return { name: textContent(caption), source: "caption" };
  }
  if (el.tag === "figure") {
    const cap = descendants(el).find((d) => d.tag === "figcaption");
    if (cap && textContent(cap)) return { name: textContent(cap), source: "figcaption" };
  }
  const text = textContent(el, true);
  if (text) return { name: text, source: "content" };
  const title = (attr(el, "title") ?? "").trim();
  if (title) return { name: title, source: "title" };
  return { name: "", source: "none" };
}

export function labelsFor(el: ElementNode, doc: Document): ElementNode[] {
  const out: ElementNode[] = [];
  const id = attr(el, "id");
  if (id) for (const cand of doc.elements) if (cand.tag === "label" && attr(cand, "for") === id) out.push(cand);
  const wrapping = ancestors(el).find((a) => a.tag === "label");
  if (wrapping) out.push(wrapping);
  return out;
}

export function controlName(el: ElementNode, doc: Document): NameResult {
  const ariaLabel = (attr(el, "aria-label") ?? "").trim();
  if (ariaLabel) return { name: ariaLabel, source: "aria-label" };
  if (hasAttr(el, "aria-labelledby")) {
    const { text } = labelledByText(el, doc);
    if (text) return { name: text, source: "aria-labelledby" };
  }
  const labels = labelsFor(el, doc);
  for (const label of labels) {
    const text = textContent(label);
    if (text) return { name: text, source: "label" };
  }
  const type = (attr(el, "type") ?? "").toLowerCase();
  if (["submit", "button", "reset", "image"].includes(type)) return accessibleName(el, doc);
  const title = (attr(el, "title") ?? "").trim();
  if (title) return { name: title, source: "title" };
  return { name: "", source: "none" };
}

export const INTERACTIVE_ROLES = new Set([
  "button", "link", "checkbox", "radio", "switch", "tab", "menuitem", "menuitemcheckbox",
  "menuitemradio", "option", "slider", "spinbutton", "textbox", "combobox", "searchbox", "treeitem",
]);

export function roleOf(el: ElementNode): string | null {
  const explicit = (attr(el, "role") ?? "").trim().toLowerCase().split(/\s+/)[0];
  if (explicit) return explicit;
  switch (el.tag) {
    case "a": return hasAttr(el, "href") ? "link" : null;
    case "button": return "button";
    case "nav": return "navigation";
    case "main": return "main";
    case "header": return ancestors(el).some((a) => ["article", "section", "main"].includes(a.tag)) ? null : "banner";
    case "footer": return ancestors(el).some((a) => ["article", "section", "main"].includes(a.tag)) ? null : "contentinfo";
    case "aside": return "complementary";
    case "form": return "form";
    case "search": return "search";
    case "ul": case "ol": return "list";
    case "li": return "listitem";
    case "table": return "table";
    case "img": return (attr(el, "alt") ?? null) === "" ? "presentation" : "img";
    case "h1": case "h2": case "h3": case "h4": case "h5": case "h6": return "heading";
    case "select": return "combobox";
    case "textarea": return "textbox";
    case "input": {
      const t = (attr(el, "type") ?? "text").toLowerCase();
      if (t === "checkbox") return "checkbox";
      if (t === "radio") return "radio";
      if (t === "range") return "slider";
      if (t === "number") return "spinbutton";
      if (t === "search") return "searchbox";
      if (["submit", "button", "reset", "image"].includes(t)) return "button";
      if (t === "hidden") return null;
      return "textbox";
    }
    default: return null;
  }
}

export function isNativelyFocusable(el: ElementNode): boolean {
  if (hasAttr(el, "disabled")) return false;
  switch (el.tag) {
    case "a": case "area": return hasAttr(el, "href");
    case "button": case "select": case "textarea": case "summary": case "iframe": return true;
    case "input": return (attr(el, "type") ?? "text").toLowerCase() !== "hidden";
    case "audio": case "video": return hasAttr(el, "controls");
    default: return attr(el, "contenteditable") === "true" || attr(el, "contenteditable") === "";
  }
}

export function tabindexOf(el: ElementNode): number | null {
  const raw = attr(el, "tabindex");
  if (raw === null) return null;
  const n = parseInt(raw.trim(), 10);
  return Number.isFinite(n) && String(n) === raw.trim().replace(/^\+/, "") ? n : Number.isFinite(n) ? n : null;
}
