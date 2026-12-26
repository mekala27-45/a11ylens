# Architecture

a11ylens is a pipeline of small modules with no dependencies. Each stage
has one job and a plain data shape between stages, so rules can be added
without touching the parser.

## Pipeline

1. `parse.ts` turns source text into a document: element tree, flat
   element list in document order, and an id index. It refuses input it
   cannot parse honestly (empty, binary, unterminated tag, quote, or
   comment) instead of guessing, because a wrong tree produces confident
   wrong findings.
2. `contrast.ts` builds a style resolver over the document. It parses
   style blocks into rules, matches tag, class, and id selectors by
   specificity then source order, layers inline styles on top, and
   answers inherited values, effective background, and hidden state.
3. `names.ts` computes accessible names, implicit roles, and label
   association. Rules ask it questions instead of re-deriving semantics.
4. `focus.ts` derives focusability and tab order from native behavior,
   tabindex, and hidden state.
5. `rules.ts` runs the rule groups over those views and emits issues
   sorted by severity, then line.
6. `analyze.ts` scores, `report.ts` renders Markdown, HTML, and JSON,
   `cli.ts` owns arguments, files, and exit codes.

## Decisions

- Refuse rather than repair. Browsers repair broken markup silently, but
  a checker that repairs differently from the browser invents findings.
  Unterminated constructs are named and the run stops.
- Exact rule sets in evaluation. Each labeled page asserts the precise
  set of rules that fire, so a new rule that over-fires on clean markup
  fails the gate instead of shipping noise.
- Contrast only where colors are declared. Reporting every default black
  on white line would bury the pairs the author actually chose. A
  background image makes the pair unmeasurable and it is skipped, never
  approximated.
- Score with a per rule cap and a diminishing curve. One repeated
  mistake should not zero a page, and the first critical issues should
  cost more than the twentieth minor one.
- Fix text on every issue. A finding without a next step is a complaint.
  Each rule writes the concrete change, with the attribute or element to
  add.
- Fragment support. Pages without an html element skip document level
  rules, so component markup can be checked in isolation.

## Tradeoffs

- The CSS slice is deliberately small. Full cascade, media queries, and
  external sheets would need a browser engine. The slice covers the
  common authoring patterns and says so in the README limits.
- Accessible name computation follows the spirit of accName, not every
  corner. Title attribute names are reported as weak rather than absent,
  matching how inconsistently they are exposed.
- Keyboard trap detection is heuristic: unreachable click targets,
  missing key handlers, aria-hidden focusables, and positive tabindex
  are the traps static markup can prove. Runtime focus management in
  dialogs needs a live page.
