import assert from "node:assert/strict";
import test from "node:test";
import { analyze } from "../src/analyze.ts";
import { SAMPLE_BAD, SAMPLE_CLEAN } from "../src/sample.ts";

const rulesOf = (html: string) => new Set(analyze(html).issues.map((i) => i.rule));
const page = (body: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>T</title></head>
<body><main><h1>Heading</h1>${body}</main></body></html>`;

test("clean sample passes every rule", () => {
  const report = analyze(SAMPLE_CLEAN);
  assert.equal(report.issueCount, 0);
  assert.equal(report.score, 100);
  assert.equal(report.grade, "A");
});

test("bad sample trips the core rule groups", () => {
  const rules = rulesOf(SAMPLE_BAD);
  for (const rule of ["document-lang", "img-alt", "form-label", "contrast", "keyboard-unreachable",
    "tabindex-positive", "aria-hidden-focusable", "duplicate-id", "table-headers", "media-captions"]) {
    assert.ok(rules.has(rule), rule);
  }
  assert.ok(analyze(SAMPLE_BAD).score < 60);
});

test("accessible names come from labels, aria, and content", () => {
  assert.equal(rulesOf(page('<label for="q">Search</label><input id="q" type="text">')).has("form-label"), false);
  assert.equal(rulesOf(page('<input type="text" aria-label="Search">')).has("form-label"), false);
  assert.equal(rulesOf(page('<span id="lbl">Search</span><input type="text" aria-labelledby="lbl">')).has("form-label"), false);
  assert.equal(rulesOf(page('<button aria-label="Close dialog"></button>')).has("button-name"), false);
  assert.equal(rulesOf(page('<a href="/x"><img src="i.png" alt="Settings"></a>')).has("link-name"), false);
});

test("landmark and heading structure rules fire", () => {
  const noMain = rulesOf('<!doctype html><html lang="en"><head><meta charset="utf-8"><title>T</title></head><body><h1>Hi</h1><p>Copy</p></body></html>');
  assert.ok(noMain.has("landmark-main"));
  assert.ok(rulesOf(page("<h1>Second</h1>")).has("heading-h1"));
  assert.ok(rulesOf(page("<h2></h2>")).has("heading-empty"));
  const twoNavs = rulesOf(page('<nav><a href="/a">A</a></nav><nav aria-label="Footer"><a href="/b">B</a></nav>'));
  assert.ok(twoNavs.has("landmark-nav-label"));
});

test("aria misuse is caught", () => {
  assert.ok(rulesOf(page('<div role="buton">Go</div>')).has("aria-role"));
  assert.ok(rulesOf(page('<button role="button">Go</button>')).has("aria-redundant-role"));
  assert.ok(rulesOf(page('<div aria-labeledby="x">Panel</div>')).has("aria-attribute"));
  assert.ok(rulesOf(page('<div role="slider" tabindex="0" aria-label="Volume"></div>')).has("aria-required-attr"));
  assert.ok(rulesOf(page('<div role="dialog"><p>Hi</p></div>')).has("dialog-label"));
});

test("keyboard traps and dead stops are caught", () => {
  assert.ok(rulesOf(page('<div tabindex="0">Static text</div>')).has("tabindex-noninteractive"));
  assert.ok(rulesOf(page('<div role="button" tabindex="0" onclick="go()">Go</div>')).has("keyboard-handler"));
  assert.ok(rulesOf(page('<a href="/a" accesskey="h">Home</a><a href="/b" accesskey="h">Help</a>')).has("accesskey-duplicate"));
  assert.ok(rulesOf(page("<marquee>Sale ends soon</marquee>")).has("moving-content"));
});

test("every issue carries severity, standard, and fix guidance", () => {
  for (const issue of analyze(SAMPLE_BAD).issues) {
    assert.ok(["critical", "serious", "moderate", "minor"].includes(issue.severity));
    assert.ok(issue.wcag.length > 3);
    assert.ok(issue.fix.length > 10);
    assert.ok(issue.line >= 1);
  }
});
