import { ancestors, attr, describe, descendants, hasAttr, textContent, type Document, type ElementNode } from "./parse.ts";
import { accessibleName, controlName, isNativelyFocusable, labelledByText, roleOf, tabindexOf, INTERACTIVE_ROLES } from "./names.ts";
import { collectContrast, fontSizePx, type StyleResolver } from "./contrast.ts";
import { inAriaHidden, isFocusable, looksInteractive } from "./focus.ts";
import type { Issue, Severity } from "./types.ts";

export const RULE_COUNT = 46;

const VALID_ROLES = new Set(("alert alertdialog application article banner button cell checkbox columnheader combobox complementary contentinfo definition deletion dialog directory document feed figure form grid gridcell group heading img insertion link list listbox listitem log main marquee math menu menubar menuitem menuitemcheckbox menuitemradio navigation none note option presentation progressbar radio radiogroup region row rowgroup rowheader scrollbar search searchbox separator slider spinbutton status switch tab table tablist tabpanel term textbox timer toolbar tooltip tree treegrid treeitem").split(" "));
const VALID_ARIA = new Set(("activedescendant atomic autocomplete busy checked colcount colindex colspan controls current describedby details disabled dropeffect errormessage expanded flowto grabbed haspopup hidden invalid keyshortcuts label labelledby level live modal multiline multiselectable orientation owns placeholder posinset pressed readonly relevant required roledescription rowcount rowindex rowspan selected setsize sort valuemax valuemin valuenow valuetext").split(" ").map((s) => `aria-${s}`));
const REQUIRED_ARIA: Record<string, string[]> = {
  checkbox: ["aria-checked"], switch: ["aria-checked"], radio: ["aria-checked"],
  slider: ["aria-valuenow"], spinbutton: ["aria-valuenow"], combobox: ["aria-expanded"],
  tab: ["aria-selected"], option: ["aria-selected"], scrollbar: ["aria-valuenow"],
};
const VAGUE_LINK = new Set(["click here", "here", "more", "read more", "learn more", "link", "this", "go", "info", "details", "see more"]);
const REDUNDANT_ALT = /^(image|picture|photo|graphic|icon|logo image|img)\b/i;

export function runRules(doc: Document, styles: StyleResolver): Issue[] {
  const issues: Issue[] = [];
  const add = (rule: string, severity: Severity, wcag: string, el: ElementNode | null, message: string, fix: string) => {
    issues.push({
      rule, severity, wcag, message, fix,
      element: el ? describe(el) : "document",
      line: el?.line ?? 1, column: el?.column ?? 1,
      snippet: el?.raw ?? "",
    });
  };
  const els = doc.elements;
  const byTag = (tag: string) => els.filter((e) => e.tag === tag);
  const html = byTag("html")[0] ?? null;
  const body = byTag("body")[0] ?? null;
  const isFragment = !html;

  // Document level
  if (!isFragment) {
    const lang = (attr(html, "lang") ?? "").trim();
    if (!lang) add("document-lang", "serious", "3.1.1 Language of Page", html, "The html element has no lang attribute, so screen readers cannot pick the right pronunciation.", 'Add a language tag such as lang="en" to the html element.');
    else if (!/^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/.test(lang)) add("document-lang", "moderate", "3.1.1 Language of Page", html, `The lang value "${lang}" is not a valid language tag.`, "Use a valid BCP 47 tag such as en, en-US, or te.");
    const titles = byTag("title");
    if (!titles.length || !textContent(titles[0])) add("document-title", "serious", "2.4.2 Page Titled", byTag("head")[0] ?? html, "The page has no title or the title is empty.", "Add a short descriptive title element in the head.");
    const viewport = els.find((e) => e.tag === "meta" && (attr(e, "name") ?? "").toLowerCase() === "viewport");
    if (viewport) {
      const content = (attr(viewport, "content") ?? "").toLowerCase();
      const maxScale = /maximum-scale\s*=\s*([\d.]+)/.exec(content);
      if (/user-scalable\s*=\s*(no|0)/.test(content) || (maxScale && parseFloat(maxScale[1]) < 2)) {
        add("meta-viewport-zoom", "serious", "1.4.4 Resize Text", viewport, "The viewport meta blocks pinch zoom, which low vision users need to read the page.", "Remove user-scalable=no and any maximum-scale below 2.");
      }
    }
    if (!els.some((e) => e.tag === "meta" && (hasAttr(e, "charset") || /charset/i.test(attr(e, "content") ?? "")))) {
      add("document-charset", "minor", "Best practice", byTag("head")[0] ?? html, "No character encoding is declared.", 'Add <meta charset="utf-8"> as the first element in the head.');
    }
  }

  // Headings
  const headings = els.filter((e) => /^h[1-6]$/.test(e.tag) && !inAriaHidden(e));
  let prevLevel = 0;
  for (const h of headings) {
    const level = parseInt(h.tag[1], 10);
    if (!textContent(h) && !accessibleName(h, doc).name) add("heading-empty", "moderate", "2.4.6 Headings and Labels", h, `This ${h.tag} heading has no text.`, "Give the heading text or remove the empty heading element.");
    if (prevLevel && level > prevLevel + 1) add("heading-order", "moderate", "1.3.1 Info and Relationships", h, `Heading level jumps from h${prevLevel} to h${level}, skipping a level in the outline.`, `Use h${prevLevel + 1} here or add the missing level above.`);
    prevLevel = level;
  }
  const h1s = headings.filter((h) => h.tag === "h1");
  if (!isFragment && body && !h1s.length) add("heading-h1", "moderate", "2.4.6 Headings and Labels", body, "The page has no h1 heading.", "Add one h1 that names the page or its main topic.");
  for (const extra of h1s.slice(1)) add("heading-h1", "minor", "2.4.6 Headings and Labels", extra, "The page has more than one h1 heading.", "Keep one h1 for the page topic and demote the rest.");

  // Landmarks
  const mains = els.filter((e) => e.tag === "main" || roleOf(e) === "main");
  if (!isFragment && body && !mains.length) add("landmark-main", "moderate", "1.3.1 Info and Relationships", body, "The page has no main landmark, so keyboard and screen reader users cannot jump to the content.", "Wrap the primary content in a main element.");
  for (const extra of mains.slice(1)) add("landmark-main", "moderate", "1.3.1 Info and Relationships", extra, "The page has more than one main landmark.", "Keep exactly one main element per page.");
  for (const role of ["banner", "contentinfo"]) {
    const found = els.filter((e) => roleOf(e) === role);
    for (const extra of found.slice(1)) add("landmark-duplicate", "moderate", "1.3.1 Info and Relationships", extra, `The page has more than one ${role} landmark.`, `Keep one ${role} landmark, usually the page ${role === "banner" ? "header" : "footer"}.`);
  }
  const navs = els.filter((e) => roleOf(e) === "navigation");
  if (navs.length > 1) {
    for (const nav of navs) {
      if (!accessibleName(nav, doc).name || accessibleName(nav, doc).source === "content") {
        add("landmark-nav-label", "moderate", "2.4.6 Headings and Labels", nav, "Several navigation landmarks exist and this one has no distinguishing label.", "Add an aria-label such as Primary or Breadcrumb to each nav.");
      }
    }
  }
  const linkCount = els.filter((e) => e.tag === "a" && hasAttr(e, "href")).length;
  const hasSkip = els.some((e) => e.tag === "a" && /^#/.test(attr(e, "href") ?? "") && /skip/i.test(textContent(e)));
  if (!isFragment && linkCount >= 8 && !hasSkip) {
    add("skip-link", "moderate", "2.4.1 Bypass Blocks", body ?? html, "The page has many links but no skip link to bypass repeated navigation.", "Add a skip to main content link as the first focusable element.");
  }

  // Duplicate ids and references
  for (const [id, list] of doc.byId) {
    for (const extra of list.slice(1)) add("duplicate-id", "serious", "4.1.1 Parsing", extra, `The id "${id}" is used ${list.length} times, so labels and ARIA references point at the first match only.`, "Make every id unique.");
  }
  for (const el of els) {
    for (const attribute of ["aria-labelledby", "aria-describedby"]) {
      if (!hasAttr(el, attribute)) continue;
      const { missing } = labelledByText(el, doc, attribute);
      for (const ref of missing) add("aria-reference", "serious", "1.3.1 Info and Relationships", el, `${attribute} points at id "${ref}", which does not exist.`, "Fix the reference or add the missing element.");
    }
    const controls = (attr(el, "aria-controls") ?? "").split(/\s+/).filter(Boolean);
    for (const ref of controls) if (!doc.byId.has(ref)) add("aria-reference", "moderate", "1.3.1 Info and Relationships", el, `aria-controls points at id "${ref}", which does not exist.`, "Fix the reference or add the missing element.");
    const labelFor = el.tag === "label" ? attr(el, "for") : null;
    if (labelFor && !doc.byId.has(labelFor)) add("label-reference", "serious", "1.3.1 Info and Relationships", el, `This label points at id "${labelFor}", which does not exist.`, "Point the for attribute at the control id.");
  }

  // Images and media
  for (const img of byTag("img")) {
    const alt = attr(img, "alt");
    const decorative = roleOf(img) === "presentation" || roleOf(img) === "none" || attr(img, "aria-hidden") === "true";
    if (alt === null && !accessibleName(img, doc).name && !decorative) {
      add("img-alt", "critical", "1.1.1 Non-text Content", img, "This image has no alt attribute, so its content is lost to screen reader users.", "Add alt text that carries the same information, or alt=\"\" if the image is purely decorative.");
    } else if (alt !== null && alt.trim()) {
      if (REDUNDANT_ALT.test(alt.trim())) add("img-alt-quality", "minor", "1.1.1 Non-text Content", img, "The alt text starts with a redundant word such as image or photo.", "Drop the redundant prefix and describe the content directly.");
      if (/\.(png|jpe?g|gif|svg|webp|bmp)$/i.test(alt.trim())) add("img-alt-quality", "moderate", "1.1.1 Non-text Content", img, "The alt text is a file name, which tells the user nothing.", "Replace the file name with a description of the image content.");
      if (alt.trim().length > 250) add("img-alt-quality", "minor", "1.1.1 Non-text Content", img, "The alt text is very long.", "Shorten the alt text and move detail into nearby copy or a long description.");
    }
  }
  for (const svg of byTag("svg")) {
    const role = roleOf(svg);
    if ((role === "img" || hasAttr(svg, "aria-label")) && !accessibleName(svg, doc).name) {
      add("svg-name", "serious", "1.1.1 Non-text Content", svg, "This svg is exposed as an image but has no accessible name.", "Add a title element inside the svg or an aria-label.");
    }
  }
  for (const canvas of byTag("canvas")) {
    if (!textContent(canvas) && !accessibleName(canvas, doc).name) {
      add("canvas-fallback", "serious", "1.1.1 Non-text Content", canvas, "This canvas has no fallback text or accessible name.", "Put fallback text inside the canvas element and an aria-label describing the graphic.");
    }
  }
  for (const video of byTag("video")) {
    const tracks = descendants(video).filter((d) => d.tag === "track");
    const hasCaptions = tracks.some((t) => ["captions", "subtitles"].includes((attr(t, "kind") ?? "subtitles").toLowerCase()));
    if (!hasCaptions) add("media-captions", "serious", "1.2.2 Captions", video, "This video has no captions or subtitles track.", 'Add a <track kind="captions"> with a caption file.');
    if (hasAttr(video, "autoplay") && !hasAttr(video, "muted")) add("media-autoplay", "serious", "1.4.2 Audio Control", video, "This video autoplays with sound.", "Remove autoplay or mute it and provide a pause control.");
  }
  for (const audio of byTag("audio")) {
    if (hasAttr(audio, "autoplay")) add("media-autoplay", "serious", "1.4.2 Audio Control", audio, "This audio autoplays, which fights with screen reader speech.", "Remove autoplay and let the user start playback.");
  }
  for (const frame of byTag("iframe")) {
    if (!accessibleName(frame, doc).name) add("iframe-title", "serious", "2.4.1 Bypass Blocks", frame, "This iframe has no title, so users cannot tell what it contains before entering it.", "Add a title attribute naming the embedded content.");
  }

  // Forms
  const controls = els.filter((e) => ["input", "select", "textarea"].includes(e.tag)
    && (attr(e, "type") ?? "text").toLowerCase() !== "hidden");
  for (const control of controls) {
    const type = (attr(control, "type") ?? "text").toLowerCase();
    const name = controlName(control, doc);
    if (!name.name) {
      const placeholder = (attr(control, "placeholder") ?? "").trim();
      add("form-label", "critical", "3.3.2 Labels or Instructions", control,
        placeholder ? "This field relies on placeholder text as its only label, and placeholders vanish while typing." : "This form field has no label.",
        "Add a visible label element tied with for and id, or an aria-label.");
    } else if (name.source === "title") {
      add("form-label", "moderate", "3.3.2 Labels or Instructions", control, "This field is labelled only by its title attribute, which many users never see.", "Add a visible label element.");
    }
    const purpose = `${attr(control, "name") ?? ""} ${attr(control, "id") ?? ""} ${name.name}`.toLowerCase();
    const expectedAutocomplete: [RegExp, string][] = [
      [/e-?mail/, "email"], [/password/, "current-password"], [/first.?name/, "given-name"],
      [/last.?name/, "family-name"], [/full.?name|^name\b/, "name"], [/phone|tel/, "tel"],
      [/street|address/, "street-address"], [/postal|zip/, "postal-code"], [/country/, "country-name"],
      [/username|user.?name/, "username"], [/card.?number|cc-?num/, "cc-number"],
    ];
    if (control.tag === "input" && !hasAttr(control, "autocomplete")) {
      for (const [re, token] of expectedAutocomplete) {
        if (re.test(purpose)) {
          add("form-autocomplete", "moderate", "1.3.5 Identify Input Purpose", control, `This field collects a known personal detail but has no autocomplete token.`, `Add autocomplete="${token}" so browsers can fill it correctly.`);
          break;
        }
      }
    }
    if ((hasAttr(control, "required") && attr(control, "aria-required") === "false")
      || (!hasAttr(control, "required") && attr(control, "aria-required") === "true")) {
      add("form-required-mismatch", "moderate", "3.3.2 Labels or Instructions", control, "The required attribute and aria-required disagree.", "Make required and aria-required match, or drop aria-required.");
    }
    void type;
  }
  const radioGroups = new Map<string, ElementNode[]>();
  for (const r of els.filter((e) => e.tag === "input" && (attr(e, "type") ?? "").toLowerCase() === "radio" && attr(e, "name"))) {
    const key = attr(r, "name") as string;
    radioGroups.set(key, [...(radioGroups.get(key) ?? []), r]);
  }
  for (const [groupName, radios] of radioGroups) {
    if (radios.length < 2) continue;
    const grouped = radios.some((r) => ancestors(r).some((a) => a.tag === "fieldset" && descendants(a).some((d) => d.tag === "legend" && textContent(d))));
    if (!grouped) add("form-group-label", "moderate", "1.3.1 Info and Relationships", radios[0], `The radio group "${groupName}" is not wrapped in a fieldset with a legend, so the question is not announced with each choice.`, "Wrap the group in a fieldset and put the question in a legend.");
  }
  for (const fieldset of byTag("fieldset")) {
    const legend = fieldset.children.find((c) => c.kind === "element" && c.tag === "legend");
    if (!legend || (legend.kind === "element" && !textContent(legend))) {
      add("form-group-label", "moderate", "1.3.1 Info and Relationships", fieldset, "This fieldset has no legend naming the group.", "Add a legend as the first child of the fieldset.");
    }
  }

  // Buttons and links
  for (const button of els.filter((e) => e.tag === "button" || (e.tag === "input" && ["button", "submit", "reset", "image"].includes((attr(e, "type") ?? "").toLowerCase())))) {
    const name = accessibleName(button, doc);
    if (!name.name) add("button-name", "critical", "4.1.2 Name Role Value", button, "This button has no accessible name.", "Add visible text, or an aria-label for icon only buttons.");
    else if (name.source === "title") add("button-name", "moderate", "4.1.2 Name Role Value", button, "This button is named only by its title attribute.", "Give the button visible text or an aria-label.");
  }
  const linkTexts = new Map<string, Set<string>>();
  for (const link of els.filter((e) => e.tag === "a" && hasAttr(e, "href"))) {
    const name = accessibleName(link, doc);
    if (!name.name) add("link-name", "critical", "2.4.4 Link Purpose", link, "This link has no accessible name, so its destination is a mystery.", "Add link text, or alt text on the image inside the link.");
    else {
      if (VAGUE_LINK.has(name.name.toLowerCase().replace(/[.!]+$/, ""))) {
        add("link-purpose", "moderate", "2.4.4 Link Purpose", link, `The link text "${name.name}" does not say where the link goes.`, "Rewrite the link text to name the destination.");
      }
      if (name.source === "title") add("link-name", "moderate", "2.4.4 Link Purpose", link, "This link is named only by its title attribute.", "Put the name in the link text itself.");
      const key = name.name.toLowerCase();
      linkTexts.set(key, new Set([...(linkTexts.get(key) ?? []), attr(link, "href") ?? ""]));
    }
    if ((attr(link, "target") ?? "").toLowerCase() === "_blank") {
      const rel = (attr(link, "rel") ?? "").toLowerCase();
      if (!rel.includes("noopener")) add("link-new-window", "minor", "3.2.5 Change on Request", link, "This link opens a new window without warning and without rel noopener.", "Warn users in the link text and add rel=\"noopener\".");
    }
    const href = (attr(link, "href") ?? "").trim();
    if (/^javascript:/i.test(href)) add("link-purpose", "serious", "4.1.2 Name Role Value", link, "This link uses a javascript href, which breaks keyboard and assistive flows.", "Use a button for actions and a real URL for navigation.");
  }
  for (const link of els.filter((e) => e.tag === "a" && hasAttr(e, "href"))) {
    const name = accessibleName(link, doc).name.toLowerCase();
    if (name && (linkTexts.get(name)?.size ?? 0) > 1 && !VAGUE_LINK.has(name)) {
      add("link-purpose", "minor", "2.4.4 Link Purpose", link, `Links named "${accessibleName(link, doc).name}" point at different destinations.`, "Give each destination its own link text.");
    }
  }

  // ARIA correctness
  for (const el of els) {
    const explicit = (attr(el, "role") ?? "").trim().toLowerCase();
    if (explicit) {
      const first = explicit.split(/\s+/)[0];
      if (!VALID_ROLES.has(first)) add("aria-role", "serious", "4.1.2 Name Role Value", el, `The role "${first}" is not a valid ARIA role and will be ignored.`, "Use a valid role or a native element with the right semantics.");
      const implicit: Record<string, string> = { button: "button", a: "link", nav: "navigation", main: "main", ul: "list", ol: "list", li: "listitem", table: "table", img: "img" };
      if (implicit[el.tag] === first && (el.tag !== "a" || hasAttr(el, "href"))) {
        add("aria-redundant-role", "minor", "Best practice", el, `role="${first}" repeats what the ${el.tag} element already means.`, "Remove the redundant role.");
      }
      for (const needed of REQUIRED_ARIA[first] ?? []) {
        if (!hasAttr(el, needed) && !isNativelyFocusable(el)) {
          add("aria-required-attr", "serious", "4.1.2 Name Role Value", el, `A ${first} must expose ${needed} so its state is announced.`, `Add ${needed} and keep it in sync with the visual state.`);
        }
      }
      if (INTERACTIVE_ROLES.has(first) && !accessibleName(el, doc).name && !["textbox", "searchbox", "combobox", "slider", "spinbutton"].includes(first)) {
        add("aria-name", "serious", "4.1.2 Name Role Value", el, `This ${first} widget has no accessible name.`, "Add visible text or an aria-label.");
      }
      const dialogName = accessibleName(el, doc);
      if (["dialog", "alertdialog"].includes(first) && (!dialogName.name || dialogName.source === "content")) {
        add("dialog-label", "serious", "4.1.2 Name Role Value", el, "This dialog has no accessible name.", "Label the dialog with aria-labelledby pointing at its heading.");
      }
    }
    for (const name of el.attrs.keys()) {
      if (name.startsWith("aria-") && !VALID_ARIA.has(name)) {
        add("aria-attribute", "moderate", "4.1.2 Name Role Value", el, `The attribute ${name} is not a real ARIA attribute and will be ignored.`, "Fix the spelling or remove the attribute.");
      }
    }
    if (attr(el, "aria-hidden") === "true" && isFocusable(el, styles)) {
      add("aria-hidden-focusable", "critical", "4.1.2 Name Role Value", el, "This element is focusable but hidden from assistive technology, so keyboard users land on something unannounced.", "Remove aria-hidden or take the element out of the tab order.");
    }
  }
  for (const el of els) {
    if (inAriaHidden(el) && el.tag !== "body" && isFocusable(el, styles) && attr(el, "aria-hidden") !== "true") {
      add("aria-hidden-focusable", "critical", "4.1.2 Name Role Value", el, "This focusable element sits inside an aria-hidden container.", "Remove aria-hidden from the container or make the element unfocusable while hidden.");
    }
  }
  for (const dialog of byTag("dialog")) {
    const nativeDialogName = accessibleName(dialog, doc);
    if (!nativeDialogName.name || nativeDialogName.source === "content") add("dialog-label", "serious", "4.1.2 Name Role Value", dialog, "This dialog element has no accessible name.", "Label the dialog with aria-labelledby pointing at its heading.");
  }

  // Nested interactive content
  for (const el of els) {
    const role = roleOf(el);
    const interactive = el.tag === "button" || (el.tag === "a" && hasAttr(el, "href")) || (role !== null && INTERACTIVE_ROLES.has(role));
    if (!interactive) continue;
    const nested = descendants(el).find((d) => d.tag === "button" || (d.tag === "a" && hasAttr(d, "href")) || ["input", "select", "textarea"].includes(d.tag));
    if (nested) add("nested-interactive", "serious", "4.1.2 Name Role Value", el, `Interactive content is nested inside this ${el.tag}, which confuses keyboard and screen reader navigation.`, "Split the controls into siblings instead of nesting them.");
  }

  // Keyboard and focus
  const accesskeys = new Map<string, ElementNode[]>();
  for (const el of els) {
    const ti = tabindexOf(el);
    if (ti !== null && ti > 0) {
      add("tabindex-positive", "serious", "2.4.3 Focus Order", el, `tabindex="${ti}" forces this element ahead of the natural tab order and usually strands keyboard users.`, "Remove the positive tabindex and fix the document order instead.");
    }
    if (ti !== null && ti >= 0 && !isNativelyFocusable(el)) {
      const role = roleOf(el);
      if (!role || !INTERACTIVE_ROLES.has(role)) {
        add("tabindex-noninteractive", "moderate", "2.4.3 Focus Order", el, "This element is in the tab order but is not interactive, so it is a dead stop for keyboard users.", "Remove the tabindex, or give the element a widget role and keyboard handling.");
      }
    }
    if (looksInteractive(el) && !isFocusable(el, styles) && tabindexOf(el) === null && !styles.isHidden(el)) {
      add("keyboard-unreachable", "critical", "2.1.1 Keyboard", el, "This element acts interactive but cannot be reached or operated with a keyboard.", "Use a native button or link, or add tabindex=\"0\" plus Enter and Space key handling.");
    }
    if (hasAttr(el, "onclick") && !hasAttr(el, "onkeydown") && !hasAttr(el, "onkeyup") && !isNativelyFocusable(el) && tabindexOf(el) !== null) {
      add("keyboard-handler", "serious", "2.1.1 Keyboard", el, "This element handles clicks but has no keyboard handler.", "Add key handling for Enter and Space, or switch to a native button.");
    }
    const decls = styles.declared(el);
    const outline = (decls.get("outline") ?? "").toLowerCase();
    if ((outline === "none" || outline === "0" || (decls.get("outline-style") ?? "").toLowerCase() === "none")
      && (isFocusable(el, styles) || ["a", "button", "input", "select", "textarea"].includes(el.tag))) {
      add("focus-outline", "serious", "2.4.7 Focus Visible", el, "The focus outline is removed with no visible replacement, so keyboard users cannot see where they are.", "Style a clear focus indicator instead of removing the outline.");
    }
    const key = (attr(el, "accesskey") ?? "").trim().toLowerCase();
    if (key) accesskeys.set(key, [...(accesskeys.get(key) ?? []), el]);
  }
  for (const [key, list] of accesskeys) {
    for (const extra of list.slice(1)) add("accesskey-duplicate", "moderate", "2.1.1 Keyboard", extra, `The accesskey "${key}" is assigned more than once.`, "Give each shortcut a unique key or drop accesskey.");
  }
  for (const el of els.filter((e) => ["marquee", "blink"].includes(e.tag))) {
    add("moving-content", "serious", "2.2.2 Pause Stop Hide", el, `The ${el.tag} element moves content with no way to pause it.`, "Replace it with static content or a pausable animation.");
  }
  const refresh = els.find((e) => e.tag === "meta" && (attr(e, "http-equiv") ?? "").toLowerCase() === "refresh");
  if (refresh) add("meta-refresh", "serious", "2.2.1 Timing Adjustable", refresh, "This page refreshes or redirects on a timer, which can yank users away mid task.", "Remove the timed refresh and let users navigate themselves.");

  // Tables
  for (const table of byTag("table")) {
    const role = roleOf(table);
    const rows = descendants(table).filter((d) => d.tag === "tr");
    const cells = descendants(table).filter((d) => d.tag === "td" || d.tag === "th");
    if (role === "presentation" || role === "none") {
      if (descendants(table).some((d) => d.tag === "th" || d.tag === "caption")) {
        add("table-presentation", "moderate", "1.3.1 Info and Relationships", table, "This table is marked as presentation but still carries header cells or a caption.", "Remove the presentation role or rebuild the layout without a table.");
      }
      continue;
    }
    if (rows.length >= 2 && cells.length >= 4) {
      const caption = table.children.find((c) => c.kind === "element" && c.tag === "caption");
      const tableName = accessibleName(table, doc);
      const named = tableName.source === "content" ? "" : tableName.name;
      if (!caption && !named) add("table-caption", "moderate", "1.3.1 Info and Relationships", table, "This data table has no caption naming what it shows.", "Add a caption element as the first child of the table.");
      const headers = descendants(table).filter((d) => d.tag === "th");
      if (!headers.length) add("table-headers", "serious", "1.3.1 Info and Relationships", table, "This data table has no header cells, so values are announced without their labels.", "Mark header cells with th and a scope of col or row.");
      for (const th of headers) {
        if (!hasAttr(th, "scope") && !hasAttr(th, "id")) {
          add("table-headers", "minor", "1.3.1 Info and Relationships", th, "This header cell has no scope, so its direction is guessed.", 'Add scope="col" or scope="row".');
        }
        if (!textContent(th)) add("table-headers", "moderate", "1.3.1 Info and Relationships", th, "This header cell is empty.", "Give the header cell text naming its column or row.");
      }
    }
  }

  // Lists and structure
  for (const li of byTag("li")) {
    const parent = li.parent?.tag;
    if (parent && !["ul", "ol", "menu"].includes(parent)) {
      add("list-structure", "moderate", "1.3.1 Info and Relationships", li, "This list item is not inside a ul, ol, or menu element.", "Wrap list items in a list element.");
    }
  }
  for (const list of els.filter((e) => ["ul", "ol"].includes(e.tag))) {
    for (const child of list.children) {
      if (child.kind === "element" && !["li", "script", "template"].includes(child.tag)) {
        add("list-structure", "moderate", "1.3.1 Info and Relationships", child, `A ${child.tag} element sits directly inside a ${list.tag}, where only li belongs.`, "Move the content inside an li or out of the list.");
      }
    }
  }
  for (const details of byTag("details")) {
    if (!descendants(details).some((d) => d.tag === "summary")) {
      add("details-summary", "moderate", "4.1.2 Name Role Value", details, "This details element has no summary, so its toggle has a generic name.", "Add a summary element naming the disclosed content.");
    }
  }
  for (const el of els.filter((e) => ["center", "font", "strike", "big", "tt"].includes(e.tag))) {
    add("deprecated-element", "minor", "Best practice", el, `The ${el.tag} element is presentational and deprecated.`, "Use semantic markup with CSS for presentation.");
  }

  // Contrast and text sizing
  for (const pair of collectContrast(doc, styles)) {
    if (pair.passes) continue;
    const el = els.find((e) => e.line === pair.line && describe(e) === pair.element) ?? body ?? html;
    add("contrast", "serious", "1.4.3 Contrast Minimum", el,
      `Text "${pair.text}" sits at ${pair.ratio.toFixed(2)} to 1 (${pair.foreground} on ${pair.background}), below the ${pair.required} to 1 minimum${pair.largeText ? " for large text" : ""}.`,
      "Darken the text or lighten the background until the ratio clears the minimum.");
  }
  for (const el of els) {
    const ownText = el.children.some((c) => c.kind === "text" && c.text.trim());
    if (!ownText || styles.isHidden(el)) continue;
    if (ancestors(el).some((a) => a.tag === "head")) continue;
    const size = fontSizePx(el, styles);
    if (styles.inherited(el, "font-size") && size < 12) {
      add("text-size", "minor", "1.4.4 Resize Text", el, `This text is set at about ${Math.round(size)}px, which is hard to read and resists zoom.`, "Use at least 12px, ideally 16px for body copy.");
    }
  }

  issues.sort((a, b) => {
    const rank: Record<Severity, number> = { critical: 0, serious: 1, moderate: 2, minor: 3 };
    return rank[a.severity] - rank[b.severity] || a.line - b.line || a.rule.localeCompare(b.rule);
  });
  return issues;
}
