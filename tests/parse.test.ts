import assert from "node:assert/strict";
import test from "node:test";
import { attr, decodeEntities, parseHtml, textContent } from "../src/parse.ts";
import { Refusal } from "../src/types.ts";

test("parses nested elements, attributes, and text", () => {
  const doc = parseHtml('<div id="a" class="x y"><p>Hello <strong>world</strong></p><br><img src="i.png" alt="Dot"></div>');
  assert.equal(doc.elements.length, 5);
  assert.equal(attr(doc.elements[0], "id"), "a");
  assert.equal(textContent(doc.elements[0]), "Hello world Dot");
  assert.equal(doc.byId.get("a")?.length, 1);
});

test("handles quoted, unquoted, and boolean attributes", () => {
  const doc = parseHtml("<input type=text disabled value='a b' data-note=\"x>y\">");
  const input = doc.elements[0];
  assert.equal(attr(input, "type"), "text");
  assert.equal(attr(input, "disabled"), "");
  assert.equal(attr(input, "value"), "a b");
  assert.equal(attr(input, "data-note"), "x>y");
});

test("script and style bodies stay raw text", () => {
  const doc = parseHtml("<style>.a > .b { color: red; }</style><script>if (a < b) { go(); }</script><p>After</p>");
  assert.deepEqual(doc.elements.map((e) => e.tag), ["style", "script", "p"]);
});

test("implied closes keep list items as siblings", () => {
  const doc = parseHtml("<ul><li>One<li>Two<li>Three</ul>");
  const items = doc.elements.filter((e) => e.tag === "li");
  assert.equal(items.length, 3);
  assert.ok(items.every((li) => li.parent?.tag === "ul"));
});

test("entities decode in text and attributes", () => {
  assert.equal(decodeEntities("Fish &amp; chips &#8212; &#x2014; &nbsp;now"), "Fish & chips \u2014 \u2014  now");
  const doc = parseHtml('<a href="/?a=1&amp;b=2">Go</a>');
  assert.equal(attr(doc.elements[0], "href"), "/?a=1&b=2");
});

test("line and column track element positions", () => {
  const doc = parseHtml("<p>one</p>\n  <p>two</p>");
  assert.equal(doc.elements[1].line, 2);
  assert.equal(doc.elements[1].column, 3);
});

test("refuses empty, binary, and unterminated input", () => {
  for (const bad of ["", "   ", "a\0b", '<div class="open>text', "<!-- never closed", "plain text only"]) {
    assert.throws(() => parseHtml(bad), Refusal, JSON.stringify(bad));
  }
});
