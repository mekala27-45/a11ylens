import type { Report } from "./types.ts";

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function toJson(report: Report): string {
  return JSON.stringify(report, null, 2) + "\n";
}

export function toMarkdown(r: Report): string {
  const lines: string[] = [];
  lines.push(`# a11ylens report${r.title ? `: ${r.title}` : ""}`);
  lines.push("");
  lines.push(`Score ${r.score} of 100, grade ${r.grade}. ${r.issueCount} issues across ${r.elementCount} elements, ${r.checksRun} rule groups run.`);
  lines.push("");
  lines.push(`Critical ${r.bySeverity.critical}, serious ${r.bySeverity.serious}, moderate ${r.bySeverity.moderate}, minor ${r.bySeverity.minor}.`);
  lines.push("");
  if (!r.issues.length) lines.push("No issues found. Keep the checks in CI so it stays that way.", "");
  for (const issue of r.issues) {
    lines.push(`## [${issue.severity}] ${issue.rule} at line ${issue.line}`);
    lines.push("");
    lines.push(`- Element: ${issue.element}`);
    lines.push(`- Standard: WCAG ${issue.wcag}`);
    lines.push(`- Problem: ${issue.message}`);
    lines.push(`- Fix: ${issue.fix}`);
    if (issue.snippet) lines.push(`- Markup: \`${issue.snippet.replace(/`/g, "'")}\``);
    lines.push("");
  }
  if (r.contrast.length) {
    lines.push("## Contrast pairs", "");
    lines.push("| Element | Text | Foreground | Background | Ratio | Needed | Result |");
    lines.push("| --- | --- | --- | --- | --- | --- | --- |");
    for (const p of r.contrast) {
      lines.push(`| ${p.element} | ${p.text.replace(/\|/g, "/")} | ${p.foreground} | ${p.background} | ${p.ratio.toFixed(2)} | ${p.required} | ${p.passes ? "pass" : "fail"} |`);
    }
    lines.push("");
  }
  if (r.focusOrder.length) {
    lines.push("## Focus order", "");
    for (const stop of r.focusOrder) {
      lines.push(`${stop.order}. ${stop.element} line ${stop.line}${stop.name ? `, "${stop.name}"` : ", no name"}${stop.tabindex !== null ? `, tabindex ${stop.tabindex}` : ""}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

export function toHtml(r: Report): string {
  const cards = r.issues.map((i) => `
    <article class="card ${i.severity}">
      <header><span class="pill">${escapeHtml(i.severity)}</span><h2>${escapeHtml(i.rule)}</h2><span class="loc">line ${i.line}</span></header>
      <p>${escapeHtml(i.message)}</p>
      <p class="fix"><strong>Fix:</strong> ${escapeHtml(i.fix)}</p>
      <p class="meta">${escapeHtml(i.element)} · WCAG ${escapeHtml(i.wcag)}</p>
      ${i.snippet ? `<code>${escapeHtml(i.snippet)}</code>` : ""}
    </article>`).join("");
  const pairs = r.contrast.map((p) => `<tr class="${p.passes ? "pass" : "fail"}"><td>${escapeHtml(p.element)}</td><td>${escapeHtml(p.text)}</td><td><span class="sw" style="background:${p.foreground}"></span>${p.foreground}</td><td><span class="sw" style="background:${p.background}"></span>${p.background}</td><td>${p.ratio.toFixed(2)}</td><td>${p.required}</td><td>${p.passes ? "pass" : "fail"}</td></tr>`).join("");
  const stops = r.focusOrder.map((s) => `<li>${escapeHtml(s.element)} line ${s.line}${s.name ? `, ${escapeHtml(s.name)}` : ", no name"}</li>`).join("");
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>a11ylens report${r.title ? `: ${escapeHtml(r.title)}` : ""}</title>
<style>
body{font-family:system-ui,sans-serif;margin:0;background:#0f172a;color:#e2e8f0}
main{max-width:880px;margin:0 auto;padding:32px 20px 64px}
.hero{background:linear-gradient(135deg,#0e7490,#6d28d9);border-radius:20px;padding:28px}
.score{font-size:56px;font-weight:800;line-height:1}
.card{background:#1e293b;border-radius:14px;padding:18px;margin:14px 0;border-left:6px solid #64748b}
.card.critical{border-color:#f43f5e}.card.serious{border-color:#f59e0b}.card.moderate{border-color:#38bdf8}.card.minor{border-color:#94a3b8}
.pill{text-transform:uppercase;font-size:11px;letter-spacing:.08em;background:#334155;padding:3px 8px;border-radius:999px}
header{display:flex;gap:10px;align-items:center}h2{margin:0;font-size:18px}.loc{margin-left:auto;color:#94a3b8}
code{display:block;background:#0b1220;padding:10px;border-radius:8px;overflow-x:auto}
table{width:100%;border-collapse:collapse;background:#1e293b;border-radius:12px;overflow:hidden}
td,th{padding:8px 10px;text-align:left}tr.fail td{color:#fda4af}.sw{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:6px;border:1px solid #475569}
.meta{color:#94a3b8}.fix{color:#a5f3fc}
</style></head>
<body><main>
<section class="hero"><div class="score">${r.score}</div>
<p>Grade ${r.grade}. ${r.issueCount} issues across ${r.elementCount} elements. Critical ${r.bySeverity.critical}, serious ${r.bySeverity.serious}, moderate ${r.bySeverity.moderate}, minor ${r.bySeverity.minor}.</p></section>
${cards || "<p>No issues found.</p>"}
${pairs ? `<h2>Contrast pairs</h2><table><thead><tr><th>Element</th><th>Text</th><th>Foreground</th><th>Background</th><th>Ratio</th><th>Needed</th><th>Result</th></tr></thead><tbody>${pairs}</tbody></table>` : ""}
${stops ? `<h2>Focus order</h2><ol>${stops}</ol>` : ""}
</main></body></html>
`;
}
