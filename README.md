# a11ylens

An accessibility checker for web pages, written in TypeScript with no
dependencies. Point it at an HTML file and it parses the markup, runs 46
WCAG mapped rule groups, computes real contrast ratios from inline styles
and style blocks, reconstructs the keyboard focus order, and scores the
page from 0 to 100 with a fix written for every issue.

Live demo: https://mekala27-45.github.io/a11ylens/

## Run it

Requires Node 22 or newer. There is nothing to install.

```bash
node src/cli.ts demo
node src/cli.ts eval
node src/cli.ts check examples/broken-checkout.html
node src/cli.ts check examples/clean-product.html --min-score 90
node src/cli.ts check page.html --format json
node src/cli.ts check page.html --out reports
node --test
```

Exit codes: 0 when the check runs and any minimum score is met, 1 when the
score falls below `--min-score` or an evaluation gate fails, 2 when the
input is refused. Empty, binary, or malformed input with unterminated tags,
quotes, or comments is refused with every problem named instead of a
half parsed report.

Use one input file and specify each option once. The `--min-score` gate
accepts a decimal number from 0 to 100, inclusive. A score equal to that
threshold passes. A missing value, an unknown option or an invalid threshold
exits with code 2 before any report is written.

`--out` refreshes `report.md`, `report.html` and `report.json`. It checks
all three paths before writing. Use separate regular files for the input
and each output. Keep the report directory private when checking pages
with sensitive text or attributes, since reports include source snippets.

## What it checks

- Document: language tag validity, page title, viewport zoom blocking,
  character encoding, timed refresh.
- Structure: heading order and empty headings, single h1, main and
  duplicate landmarks, unlabelled navigation landmarks, skip link on
  link heavy pages, list structure, details without summary.
- Images and media: missing or low quality alt text, unnamed svg and
  canvas, video captions tracks, autoplaying media, iframe titles.
- Forms: labels from label elements, aria-label, and aria-labelledby,
  placeholder only labels, broken label references, radio groups without
  fieldset and legend, autocomplete tokens for personal data fields,
  required state mismatches.
- Names and purpose: empty buttons and links, vague link text such as
  click here, identical link text pointing at different places, new
  window links, javascript hrefs.
- ARIA: invalid roles, misspelled aria attributes, missing required
  state attributes on widgets, redundant roles, broken id references,
  unnamed dialogs, focusable content inside aria-hidden.
- Keyboard: positive tabindex, dead tab stops on static content,
  clickable elements with no keyboard path, click handlers without key
  handlers, removed focus outlines, duplicate accesskeys, marquee and
  blink.
- Tables: missing captions, missing header cells, header scope, empty
  headers, presentation tables that still carry headers.
- Contrast and text: WCAG relative luminance math over hex, rgb, rgba,
  hsl, and named colors, alpha blending, large text thresholds, tiny
  font sizes.

Every issue carries a severity, the WCAG criterion, the element, the line
and column, the offending markup, and a concrete fix.

## Scoring

Each rule group deducts by severity (critical 8, serious 5, moderate 3,
minor 1), capped per rule so one repeated mistake cannot zero the page,
then a diminishing curve maps the total to 0 to 100. The broken checkout
sample scores 18 with 26 issues. The clean product sample scores 100 with
none. A score is a triage signal, not a conformance claim. Automated
checks catch a slice of WCAG, and keyboard plus screen reader passes by a
person still matter.

## How it works

- `src/parse.ts` is a small HTML parser: elements, attributes, text,
  comments, raw script and style bodies, void elements, implied closing
  tags, entity decoding, and line and column tracking.
- `src/contrast.ts` resolves a practical slice of CSS (tag, class, and id
  selectors, inheritance, inline styles) and computes contrast pairs for
  styled text.
- `src/names.ts` computes accessible names and implicit roles the way
  assistive technology roughly does, including label association.
- `src/focus.ts` rebuilds tab order, positive tabindex first, then
  document order.
- `src/rules.ts` holds the 46 rule groups. `src/eval.ts` pins behavior
  with 28 labeled pages whose exact rule sets must match, plus contrast
  constants and refusal gates.

## Limits

- Static markup only. Content rendered by scripts after load is not seen,
  so check the server rendered or prerendered HTML.
- CSS support is a slice: no cascade layers, no media queries, no
  external stylesheets, and background images make a pair unmeasurable
  rather than guessed.
- Accessible name computation is a faithful subset, not the full
  accName algorithm.
- Contrast is checked where the page declares colors. Unstyled default
  text is assumed to be the browser default.

## Roadmap

- External stylesheet loading for same directory CSS files.
- Color pairs for placeholder text and focus indicators.
- A baseline file so teams can ratchet the minimum score up over time.
- Heading outline and landmark map exports for manual review.

See `docs/architecture.md` for design decisions and tradeoffs.
