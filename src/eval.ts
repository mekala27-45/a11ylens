import { analyze } from "./analyze.ts";
import { contrastRatio, parseColor } from "./contrast.ts";
import { SAMPLE_BAD, SAMPLE_CLEAN } from "./sample.ts";
import { Refusal } from "./types.ts";

function page(body: string, head = "", htmlAttrs = 'lang="en"'): string {
  return `<!doctype html><html ${htmlAttrs}><head><meta charset="utf-8"><title>Test page</title>${head}</head>
<body><header><nav aria-label="Primary"><a href="/">Home</a></nav></header>
<main><h1>Heading</h1>${body}</main><footer><p>Footer</p></footer></body></html>`;
}

interface Case { name: string; html: string; rules: string[]; }

const CASES: Case[] = [
  { name: "clean page", html: page("<p>Readable copy with a <a href=\"/guide\">sizing guide</a>.</p>"), rules: [] },
  { name: "image without alt", html: page('<img src="shoe.jpg">'), rules: ["img-alt"] },
  { name: "decorative image", html: page('<img src="divider.png" alt="">'), rules: [] },
  { name: "alt is a file name", html: page('<img src="shoe.jpg" alt="shoe.jpg">'), rules: ["img-alt-quality"] },
  { name: "placeholder only label", html: page('<input type="text" name="q" placeholder="Search shoes">'), rules: ["form-label"] },
  { name: "labelled field", html: page('<label for="q">Search shoes</label><input type="text" id="q" name="q">'), rules: [] },
  { name: "heading skip", html: page("<h3>Deep section</h3>"), rules: ["heading-order"] },
  { name: "duplicate id", html: page('<p id="x">One</p><p id="x">Two</p>'), rules: ["duplicate-id"] },
  { name: "positive tabindex", html: page('<button tabindex="4">Pay</button>'), rules: ["tabindex-positive"] },
  { name: "clickable div", html: page('<div onclick="pay()">Pay now</div>'), rules: ["keyboard-unreachable"] },
  { name: "checkbox role without state", html: page('<span role="checkbox" tabindex="0">Save card</span>'), rules: ["aria-required-attr"] },
  { name: "low contrast text", html: page('<p style="color:#9ca3af;background:#ffffff">Faint returns note.</p>'), rules: ["contrast"] },
  { name: "strong contrast text", html: page('<p style="color:#111827;background:#ffffff">Clear returns note.</p>'), rules: [] },
  { name: "bare data table", html: page("<table><tr><td>Item</td><td>Price</td></tr><tr><td>Shoes</td><td>89</td></tr></table>"), rules: ["table-caption", "table-headers"] },
  { name: "video without captions", html: page('<video src="promo.mp4" controls></video>'), rules: ["media-captions"] },
  { name: "vague link text", html: page('<a href="/help">click here</a>'), rules: ["link-purpose"] },
  { name: "empty button", html: page("<button></button>"), rules: ["button-name"] },
  { name: "broken aria reference", html: page('<div role="region" aria-labelledby="nope"><p>Panel</p></div>'), rules: ["aria-reference"] },
  { name: "invalid role", html: page('<div role="banana">Panel</div>'), rules: ["aria-role"] },
  { name: "focusable inside aria-hidden", html: page('<div aria-hidden="true"><a href="/deal">Deal</a></div>'), rules: ["aria-hidden-focusable"] },
  { name: "missing language", html: page("<p>Copy</p>", "", ""), rules: ["document-lang"] },
  { name: "zoom blocked", html: page("<p>Copy</p>", '<meta name="viewport" content="width=device-width, user-scalable=no">'), rules: ["meta-viewport-zoom"] },
  { name: "nested interactive", html: page('<a href="/buy"><button>Buy</button></a>'), rules: ["nested-interactive"] },
  { name: "radio group without fieldset", html: page('<label><input type="radio" name="fit" value="a"> Snug</label><label><input type="radio" name="fit" value="b"> Roomy</label>'), rules: ["form-group-label"] },
  { name: "list item outside list", html: page("<div><li>Orphan</li></div>"), rules: ["list-structure"] },
  { name: "iframe without title", html: page('<iframe src="/chat"></iframe>'), rules: ["iframe-title"] },
  { name: "outline removed", html: page('<button style="outline:none">Pay</button>'), rules: ["focus-outline"] },
  { name: "email without autocomplete", html: page('<label for="em">Email</label><input type="email" id="em" name="email">'), rules: ["form-autocomplete"] },
];

export function runEval(): { passed: number; total: number; failures: string[] } {
  const failures: string[] = [];
  let passed = 0, total = 0;
  const gate = (name: string, ok: boolean, detail = "") => {
    total++;
    if (ok) passed++;
    else failures.push(`${name}${detail ? `: ${detail}` : ""}`);
  };
  for (const c of CASES) {
    const found = [...new Set(analyze(c.html).issues.map((i) => i.rule))].sort();
    const expected = [...c.rules].sort();
    gate(c.name, JSON.stringify(found) === JSON.stringify(expected), `expected [${expected}] got [${found}]`);
  }
  const clean = analyze(SAMPLE_CLEAN);
  gate("clean sample scores 100", clean.score === 100 && clean.issueCount === 0, `score ${clean.score}, issues ${JSON.stringify(clean.byRule)}`);
  const bad = analyze(SAMPLE_BAD);
  const badRules = new Set(bad.issues.map((i) => i.rule));
  const mustHave = ["document-lang", "document-title", "meta-viewport-zoom", "heading-order", "img-alt", "contrast", "form-label", "keyboard-unreachable", "tabindex-positive", "link-purpose", "aria-required-attr", "aria-hidden-focusable", "table-caption", "media-captions", "iframe-title", "duplicate-id"];
  gate("bad sample trips core rules", mustHave.every((r) => badRules.has(r)), `missing ${mustHave.filter((r) => !badRules.has(r)).join(",")}`);
  gate("bad sample scores low", bad.score < 60, `score ${bad.score}`);
  const black = parseColor("#000000") as NonNullable<ReturnType<typeof parseColor>>;
  const white = parseColor("#ffffff") as NonNullable<ReturnType<typeof parseColor>>;
  gate("contrast black on white is 21", Math.abs(contrastRatio(black, white) - 21) < 0.01, String(contrastRatio(black, white)));
  const gray = parseColor("#767676") as NonNullable<ReturnType<typeof parseColor>>;
  gate("contrast gray 767676 on white near 4.54", Math.abs(contrastRatio(gray, white) - 4.54) < 0.02, String(contrastRatio(gray, white)));
  for (const [name, input] of [["empty input refused", ""], ["binary input refused", "a\0b"], ["unterminated quote refused", '<div class="open>text']] as const) {
    let refused = false;
    try { analyze(input); } catch (e) { refused = e instanceof Refusal; }
    gate(name, refused);
  }
  const order = analyze(page('<a href="/a">First link</a><button tabindex="2">Jumped</button><button>Last</button>'));
  gate("positive tabindex leads focus order", order.focusOrder[1]?.name === "Jumped" || order.focusOrder[0]?.name === "Jumped",
    JSON.stringify(order.focusOrder.map((s) => s.name)));
  return { passed, total, failures };
}
