import { ancestors, attr, describe, hasAttr, type Document, type ElementNode } from "./parse.ts";
import { accessibleName, controlName, isNativelyFocusable, roleOf, tabindexOf, INTERACTIVE_ROLES } from "./names.ts";
import type { StyleResolver } from "./contrast.ts";
import type { FocusStop } from "./types.ts";

export function isFocusable(el: ElementNode, styles: StyleResolver): boolean {
  if (styles.isHidden(el)) return false;
  const ti = tabindexOf(el);
  if (ti !== null) return ti >= 0 && !hasAttr(el, "disabled");
  return isNativelyFocusable(el);
}

export function focusOrder(doc: Document, styles: StyleResolver): FocusStop[] {
  const stops = doc.elements.filter((el) => isFocusable(el, styles));
  const positive = stops.filter((el) => (tabindexOf(el) ?? 0) > 0)
    .sort((a, b) => (tabindexOf(a) as number) - (tabindexOf(b) as number));
  const natural = stops.filter((el) => (tabindexOf(el) ?? 0) <= 0);
  return [...positive, ...natural].map((el, i) => {
    const role = roleOf(el);
    const name = ["input", "select", "textarea"].includes(el.tag)
      ? controlName(el, doc).name
      : accessibleName(el, doc).name;
    return {
      order: i + 1,
      element: describe(el) + (role ? ` [${role}]` : ""),
      name: name.slice(0, 60),
      line: el.line,
      tabindex: tabindexOf(el),
    };
  });
}

export function inAriaHidden(el: ElementNode): boolean {
  return attr(el, "aria-hidden") === "true" || ancestors(el).some((a) => attr(a, "aria-hidden") === "true");
}

export function looksInteractive(el: ElementNode): boolean {
  if (hasAttr(el, "onclick") || hasAttr(el, "onmousedown") || hasAttr(el, "onmouseup")) return true;
  const role = roleOf(el);
  return role !== null && INTERACTIVE_ROLES.has(role) && !isNativelyFocusable(el);
}
