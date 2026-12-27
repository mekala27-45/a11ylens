import { ancestors, attr, describe, textContent, type Document, type ElementNode } from "./parse.ts";
import type { ContrastPair } from "./types.ts";

export interface Rgb { r: number; g: number; b: number; a: number; }

const NAMED: Record<string, [number, number, number]> = {
  black: [0, 0, 0], white: [255, 255, 255], red: [255, 0, 0], green: [0, 128, 0], blue: [0, 0, 255],
  gray: [128, 128, 128], grey: [128, 128, 128], silver: [192, 192, 192], maroon: [128, 0, 0],
  purple: [128, 0, 128], fuchsia: [255, 0, 255], lime: [0, 255, 0], olive: [128, 128, 0],
  yellow: [255, 255, 0], navy: [0, 0, 128], teal: [0, 128, 128], aqua: [0, 255, 255],
  orange: [255, 165, 0], pink: [255, 192, 203], brown: [165, 42, 42], gold: [255, 215, 0],
  coral: [255, 127, 80], salmon: [250, 128, 114], khaki: [240, 230, 140], beige: [245, 245, 220],
  ivory: [255, 255, 240], lavender: [230, 230, 250], skyblue: [135, 206, 235], steelblue: [70, 130, 180],
  darkblue: [0, 0, 139], darkgray: [169, 169, 169], darkgrey: [169, 169, 169], lightgray: [211, 211, 211],
  lightgrey: [211, 211, 211], dimgray: [105, 105, 105], slategray: [112, 128, 144], crimson: [220, 20, 60],
  indigo: [75, 0, 130], violet: [238, 130, 238], magenta: [255, 0, 255], cyan: [0, 255, 255],
  darkgreen: [0, 100, 0], forestgreen: [34, 139, 34], seagreen: [46, 139, 87], royalblue: [65, 105, 225],
  midnightblue: [25, 25, 112], rebeccapurple: [102, 51, 153], transparent: [0, 0, 0],
};

export function parseColor(value: string): Rgb | null {
  const v = value.trim().toLowerCase();
  if (v === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
  if (NAMED[v]) { const [r, g, b] = NAMED[v]; return { r, g, b, a: 1 }; }
  const hex = /^#([0-9a-f]{3,8})$/.exec(v);
  if (hex) {
    const h = hex[1];
    if (h.length === 3 || h.length === 4) {
      return { r: parseInt(h[0] + h[0], 16), g: parseInt(h[1] + h[1], 16), b: parseInt(h[2] + h[2], 16), a: h.length === 4 ? parseInt(h[3] + h[3], 16) / 255 : 1 };
    }
    if (h.length === 6 || h.length === 8) {
      return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1 };
    }
    return null;
  }
  const fn = /^rgba?\(([^)]+)\)$/.exec(v);
  if (fn) {
    const parts = fn[1].split(/[\s,\/]+/).filter(Boolean);
    if (parts.length < 3) return null;
    const chan = (s: string) => s.endsWith("%") ? Math.round(parseFloat(s) * 2.55) : parseFloat(s);
    const r = chan(parts[0]), g = chan(parts[1]), b = chan(parts[2]);
    const a = parts[3] === undefined ? 1 : parts[3].endsWith("%") ? parseFloat(parts[3]) / 100 : parseFloat(parts[3]);
    if ([r, g, b, a].some((x) => !Number.isFinite(x))) return null;
    return { r, g, b, a };
  }
  const hsl = /^hsla?\(([^)]+)\)$/.exec(v);
  if (hsl) {
    const parts = hsl[1].split(/[\s,\/]+/).filter(Boolean);
    if (parts.length < 3) return null;
    const h = ((parseFloat(parts[0]) % 360) + 360) % 360 / 360;
    const s = parseFloat(parts[1]) / 100, l = parseFloat(parts[2]) / 100;
    const a = parts[3] === undefined ? 1 : parseFloat(parts[3]);
    if ([h, s, l, a].some((x) => !Number.isFinite(x))) return null;
    const f = (p: number, q: number, t: number) => {
      if (t < 0) t += 1; if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    if (s === 0) { const v2 = Math.round(l * 255); return { r: v2, g: v2, b: v2, a }; }
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    return { r: Math.round(f(p, q, h + 1 / 3) * 255), g: Math.round(f(p, q, h) * 255), b: Math.round(f(p, q, h - 1 / 3) * 255), a };
  }
  return null;
}

function channelLuminance(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}
export function luminance(c: Rgb): number {
  return 0.2126 * channelLuminance(c.r) + 0.7152 * channelLuminance(c.g) + 0.0722 * channelLuminance(c.b);
}
export function contrastRatio(fg: Rgb, bg: Rgb): number {
  const flat: Rgb = fg.a >= 1 ? fg : {
    r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1,
  };
  const l1 = luminance(flat), l2 = luminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
export function toHex(c: Rgb): string {
  const h = (x: number) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, "0");
  return `#${h(c.r)}${h(c.g)}${h(c.b)}`;
}

export interface CssRule { selector: string; decls: Map<string, string>; order: number; }

export function parseStyleBlock(css: string, startOrder: number): CssRule[] {
  const rules: CssRule[] = [];
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m: RegExpExecArray | null, order = startOrder;
  while ((m = re.exec(clean)) !== null) {
    const decls = parseDeclarations(m[2]);
    for (const sel of m[1].split(",")) {
      const s = sel.trim();
      if (s && !s.startsWith("@")) rules.push({ selector: s, decls, order: order++ });
    }
  }
  return rules;
}

export function parseDeclarations(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const part of text.split(";")) {
    const idx = part.indexOf(":");
    if (idx < 1) continue;
    const prop = part.slice(0, idx).trim().toLowerCase();
    const value = part.slice(idx + 1).trim().replace(/!important\s*$/, "").trim();
    if (prop && value) out.set(prop, value);
  }
  return out;
}

function selectorSpecificity(sel: string): number {
  const ids = (sel.match(/#/g) ?? []).length;
  const classes = (sel.match(/\.|\[/g) ?? []).length;
  const tags = sel.split(/[\s>+~]+/).filter((c) => /^[a-zA-Z]/.test(c)).length;
  return ids * 100 + classes * 10 + tags;
}
function matchesCompound(el: ElementNode, compound: string): boolean {
  if (compound.includes("::")) return false;
  if (compound === ":root") return el.tag === "html";
  // Focus state rules count, since removing the focus outline is a
  // finding. Hover and other states do not describe resting text.
  const pseudos = [...compound.matchAll(/:([a-z-]+)/gi)].map((m) => m[1].toLowerCase());
  if (pseudos.some((p) => p !== "focus" && p !== "focus-visible")) return false;
  for (const m of compound.matchAll(/\[([\w-]+)(?:\s*([~|^$*]?=)\s*"?([^"\]]*)"?)?\]/g)) {
    const actual = attr(el, m[1].toLowerCase());
    if (actual === null) return false;
    if (m[2] === "=" && actual !== m[3]) return false;
    if (m[2] === "~=" && !actual.split(/\s+/).includes(m[3])) return false;
    if (m[2] && m[2] !== "=" && m[2] !== "~=") return false;
  }
  const clean = compound.replace(/:[a-z-]+(\([^)]*\))?/gi, "").replace(/\[[^\]]*\]/g, "");
  if (!clean || clean === "*") return clean === "*";
  const idMatch = /#([\w-]+)/.exec(clean);
  if (idMatch && attr(el, "id") !== idMatch[1]) return false;
  const classes = [...clean.matchAll(/\.([\w-]+)/g)].map((x) => x[1]);
  const elClasses = new Set((attr(el, "class") ?? "").split(/\s+/).filter(Boolean));
  if (!classes.every((c) => elClasses.has(c))) return false;
  const tag = /^[a-zA-Z][\w-]*/.exec(clean)?.[0].toLowerCase();
  if (tag && el.tag !== tag) return false;
  return Boolean(tag || classes.length || idMatch);
}
function matchesSelector(el: ElementNode, sel: string): boolean {
  const compounds = sel.trim().split(/\s*[>+~]\s*|\s+/).filter(Boolean);
  if (!compounds.length) return false;
  if (!matchesCompound(el, compounds[compounds.length - 1])) return false;
  let ancestor: ElementNode | null = el.parent;
  for (let i = compounds.length - 2; i >= 0; i--) {
    let found: ElementNode | null = null;
    while (ancestor && ancestor.tag !== "#root") {
      if (matchesCompound(ancestor, compounds[i])) { found = ancestor; break; }
      ancestor = ancestor.parent;
    }
    if (!found) return false;
    ancestor = found.parent;
  }
  return true;
}

export class StyleResolver {
  private rules: CssRule[];
  private vars = new Map<string, string>();
  private cache = new Map<ElementNode, Map<string, string>>();
  constructor(doc: Document) {
    this.rules = [];
    for (const el of doc.elements) {
      if (el.tag === "style") this.rules.push(...parseStyleBlock(textContent(el) || el.children.map((c) => c.kind === "text" ? c.text : "").join(""), this.rules.length));
    }
    for (const rule of this.rules) {
      if (rule.selector.trim() === ":root") {
        for (const [k, v] of rule.decls) if (k.startsWith("--")) this.vars.set(k, v);
      }
    }
  }
  private resolveVars(value: string): string {
    return value.replace(/var\(\s*(--[\w-]+)\s*(?:,([^)]*))?\)/g,
      (_whole, name: string, fallback?: string) => this.vars.get(name) ?? (fallback ?? "").trim());
  }
  declared(el: ElementNode): Map<string, string> {
    const hit = this.cache.get(el);
    if (hit) return hit;
    const matched = this.rules.filter((r) => matchesSelector(el, r.selector))
      .sort((a, b) => selectorSpecificity(a.selector) - selectorSpecificity(b.selector) || a.order - b.order);
    const out = new Map<string, string>();
    for (const r of matched) for (const [k, v] of r.decls) out.set(k, this.resolveVars(v));
    const inline = attr(el, "style");
    if (inline) for (const [k, v] of parseDeclarations(inline)) out.set(k, this.resolveVars(v));
    this.cache.set(el, out);
    return out;
  }
  inherited(el: ElementNode, prop: string): string | null {
    let cur: ElementNode | null = el;
    while (cur && cur.tag !== "#root") {
      const v = this.declared(cur).get(prop);
      if (v) return v;
      cur = cur.parent;
    }
    return null;
  }
  background(el: ElementNode): Rgb | null {
    return this.backgroundCandidates(el)?.[0] ?? null;
  }
  // Every color the text might sit on. A gradient contributes each stop
  // so the caller can judge the worst one instead of an average.
  backgroundCandidates(el: ElementNode): Rgb[] | null {
    return this.candidatesFrom(el);
  }
  private candidatesFrom(start: ElementNode | null): Rgb[] | null {
    let cur: ElementNode | null = start;
    while (cur && cur.tag !== "#root") {
      const decls = this.declared(cur);
      const shorthand = decls.get("background") ?? "";
      const image = decls.get("background-image") ?? "";
      if (image.includes("url(") || shorthand.includes("url(")) return null;
      const gradient = /gradient\((.*)\)/.exec(shorthand) ?? /gradient\((.*)\)/.exec(image);
      if (gradient) {
        const stops = [...gradient[1].matchAll(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]+\)/g)]
          .map((m) => parseColor(m[0])).filter((c): c is Rgb => c !== null && c.a > 0);
        if (stops.length) return stops;
      }
      const bg = decls.get("background-color") ?? extractColorToken(shorthand);
      if (bg) {
        const parsed = parseColor(bg);
        if (parsed && parsed.a >= 1) return [parsed];
        if (parsed && parsed.a > 0) {
          // Translucent layer: blend it over whatever sits beneath.
          const beneath = this.candidatesFrom(cur.parent);
          if (!beneath) return null;
          return beneath.map((base) => ({
            r: parsed.r * parsed.a + base.r * (1 - parsed.a),
            g: parsed.g * parsed.a + base.g * (1 - parsed.a),
            b: parsed.b * parsed.a + base.b * (1 - parsed.a),
            a: 1,
          }));
        }
      }
      cur = cur.parent;
    }
    return [{ r: 255, g: 255, b: 255, a: 1 }];
  }
  isHidden(el: ElementNode): boolean {
    let cur: ElementNode | null = el;
    while (cur && cur.tag !== "#root") {
      if (cur.attrs.has("hidden")) return true;
      const d = this.declared(cur);
      if ((d.get("display") ?? "").toLowerCase() === "none") return true;
      if ((d.get("visibility") ?? "").toLowerCase() === "hidden") return true;
      cur = cur.parent;
    }
    return false;
  }
}

function extractColorToken(value: string): string | null {
  if (!value) return null;
  for (const token of value.split(/\s+/)) if (parseColor(token)) return token;
  const fn = /rgba?\([^)]+\)/.exec(value);
  return fn ? fn[0] : null;
}

const TEXT_TAGS = new Set(["p", "span", "a", "li", "td", "th", "h1", "h2", "h3", "h4", "h5", "h6", "button", "label", "legend", "caption", "figcaption", "dt", "dd", "strong", "em", "small", "div", "section", "article"]);
const HEADING_PX: Record<string, number> = { h1: 32, h2: 24, h3: 19, h4: 16, h5: 13, h6: 11 };

export function fontSizePx(el: ElementNode, styles: StyleResolver): number {
  const raw = styles.inherited(el, "font-size");
  if (raw) {
    const m = /^([\d.]+)(px|pt|em|rem|%)?$/.exec(raw.trim());
    if (m) {
      const v = parseFloat(m[1]);
      if (m[2] === "pt") return v * 1.333;
      if (m[2] === "em" || m[2] === "rem") return v * 16;
      if (m[2] === "%") return v * 0.16;
      return v;
    }
  }
  for (const a of [el, ...ancestors(el)]) if (HEADING_PX[a.tag]) return HEADING_PX[a.tag];
  return 16;
}
export function isBold(el: ElementNode, styles: StyleResolver): boolean {
  const raw = (styles.inherited(el, "font-weight") ?? "").toLowerCase();
  if (raw === "bold" || raw === "bolder" || parseInt(raw, 10) >= 600) return true;
  return [el, ...ancestors(el)].some((a) => ["strong", "b", "h1", "h2", "h3", "h4", "h5", "h6", "th"].includes(a.tag));
}

export function collectContrast(doc: Document, styles: StyleResolver): ContrastPair[] {
  const pairs: ContrastPair[] = [];
  for (const el of doc.elements) {
    if (!TEXT_TAGS.has(el.tag)) continue;
    const ownText = el.children.filter((c) => c.kind === "text").map((c) => c.kind === "text" ? c.text : "").join("").trim();
    if (!ownText) continue;
    if (styles.isHidden(el)) continue;
    if (ancestors(el).some((a) => a.tag === "head" || a.tag === "script" || a.tag === "style")) continue;
    const fgRaw = styles.inherited(el, "color");
    const candidates = styles.backgroundCandidates(el);
    if (!candidates?.length) continue;
    const fg = fgRaw ? parseColor(fgRaw) : { r: 0, g: 0, b: 0, a: 1 };
    if (!fg) continue;
    // Only report pairs where the page actually styled something, or every
    // default black on white line would flood the report.
    const styled = fgRaw !== null || styles.declared(el).has("background") || styles.declared(el).has("background-color")
      || ancestors(el).some((a) => styles.declared(a).has("background") || styles.declared(a).has("background-color") || styles.declared(a).has("color"));
    if (!styled) continue;
    const bg = candidates.reduce((worst, c) => contrastRatio(fg, c) < contrastRatio(fg, worst) ? c : worst, candidates[0]);
    const ratio = contrastRatio(fg, bg);
    const size = fontSizePx(el, styles);
    const large = size >= 24 || (size >= 18.66 && isBold(el, styles));
    const required = large ? 3 : 4.5;
    pairs.push({
      element: describe(el), line: el.line, text: textContent(el).slice(0, 60),
      foreground: toHex(fg), background: toHex(bg),
      ratio: Math.round(ratio * 100) / 100, required, largeText: large, passes: ratio >= required,
    });
  }
  return pairs;
}
