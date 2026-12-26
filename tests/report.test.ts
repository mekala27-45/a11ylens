import assert from "node:assert/strict";
import test from "node:test";
import { analyze, gradeFor, scoreIssues } from "../src/analyze.ts";
import { toHtml, toJson, toMarkdown } from "../src/report.ts";
import { runEval } from "../src/eval.ts";
import { SAMPLE_BAD, SAMPLE_CLEAN } from "../src/sample.ts";

test("markdown report carries score, issues, contrast, and focus order", () => {
  const md = toMarkdown(analyze(SAMPLE_BAD));
  assert.match(md, /Score \d+ of 100/);
  assert.match(md, /img-alt/);
  assert.match(md, /Contrast pairs/);
  assert.match(md, /Focus order/);
  assert.match(toMarkdown(analyze(SAMPLE_CLEAN)), /No issues found/);
});

test("html report escapes markup from the checked page", () => {
  const report = analyze('<!doctype html><html lang="en"><head><meta charset="utf-8"><title><b>T</b></title></head><body><main><h1>Hi</h1><img src="x.png" alt="a &quot;quoted&quot; thing"></main></body></html>');
  const html = toHtml(report);
  assert.ok(!html.includes("<b>T</b>"));
  assert.match(html, /a11ylens report/);
});

test("json report round trips", () => {
  const parsed = JSON.parse(toJson(analyze(SAMPLE_BAD)));
  assert.equal(typeof parsed.score, "number");
  assert.ok(Array.isArray(parsed.issues));
  assert.ok(Array.isArray(parsed.focusOrder));
  assert.ok(parsed.focusOrder[0].tabindex > 0);
});

test("scoring is monotonic and graded", () => {
  assert.equal(scoreIssues([]), 100);
  const one = scoreIssues([{ rule: "x", severity: "critical", wcag: "", message: "", fix: "", element: "", line: 1, column: 1, snippet: "" }]);
  assert.ok(one < 100 && one > 80);
  assert.equal(gradeFor(100), "A");
  assert.equal(gradeFor(18), "F");
});

test("evaluation gates all pass", () => {
  const r = runEval();
  assert.deepEqual(r.failures, []);
  assert.equal(r.passed, r.total);
});
