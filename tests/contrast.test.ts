import assert from "node:assert/strict";
import test from "node:test";
import { contrastRatio, parseColor, toHex } from "../src/contrast.ts";
import { analyze } from "../src/analyze.ts";

const must = (s: string) => {
  const c = parseColor(s);
  assert.ok(c, s);
  return c;
};

test("parses hex, rgb, rgba, hsl, and named colors", () => {
  assert.equal(toHex(must("#fff")), "#ffffff");
  assert.equal(toHex(must("#1d4ed8")), "#1d4ed8");
  assert.equal(toHex(must("rgb(29, 78, 216)")), "#1d4ed8");
  assert.equal(must("rgba(0,0,0,0.5)").a, 0.5);
  assert.equal(toHex(must("hsl(0, 100%, 50%)")), "#ff0000");
  assert.equal(toHex(must("rebeccapurple")), "#663399");
  assert.equal(parseColor("not-a-color"), null);
});

test("contrast ratio matches known WCAG values", () => {
  assert.ok(Math.abs(contrastRatio(must("#000"), must("#fff")) - 21) < 0.01);
  assert.ok(Math.abs(contrastRatio(must("#767676"), must("#fff")) - 4.54) < 0.02);
  assert.ok(Math.abs(contrastRatio(must("#777777"), must("#fff")) - 4.48) < 0.02);
  assert.equal(contrastRatio(must("#123456"), must("#123456")), 1);
});

test("alpha foreground blends over the background", () => {
  const ratio = contrastRatio(must("rgba(0,0,0,0.5)"), must("#ffffff"));
  assert.ok(ratio > 3.9 && ratio < 4.1, String(ratio));
});

test("style block rules and inheritance feed contrast pairs", () => {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>T</title>
  <style>.panel { background: #111827; } .panel p { color: #f9fafb; } .faint { color: #9ca3af; }</style></head>
  <body><main><h1>Title</h1><div class="panel"><p>Bright on dark</p></div>
  <p class="faint">Gray on white</p></main></body></html>`;
  const report = analyze(html);
  const bright = report.contrast.find((p) => p.text.includes("Bright"));
  const faint = report.contrast.find((p) => p.text.includes("Gray"));
  assert.ok(bright?.passes);
  assert.equal(faint?.passes, false);
  assert.ok(report.issues.some((i) => i.rule === "contrast"));
});

test("large text uses the 3 to 1 threshold", () => {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>T</title></head>
  <body><main><h1 style="color:#8a8a8a;background:#ffffff">Big heading</h1>
  <p style="color:#8a8a8a;background:#ffffff">Small copy</p></main></body></html>`;
  const report = analyze(html);
  const heading = report.contrast.find((p) => p.element === "h1");
  const copy = report.contrast.find((p) => p.element === "p");
  assert.equal(heading?.required, 3);
  assert.equal(heading?.passes, true);
  assert.equal(copy?.required, 4.5);
  assert.equal(copy?.passes, false);
});
