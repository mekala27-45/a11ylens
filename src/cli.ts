import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { analyze } from "./analyze.ts";
import { runEval } from "./eval.ts";
import { toHtml, toJson, toMarkdown } from "./report.ts";
import { SAMPLE_BAD, SAMPLE_CLEAN } from "./sample.ts";
import { Refusal } from "./types.ts";

const [command, ...rest] = process.argv.slice(2);
function flag(name: string): string | null {
  const i = rest.indexOf(name);
  return i >= 0 ? rest[i + 1] ?? null : null;
}
try {
  if (command === "demo") {
    console.log(toMarkdown(analyze(SAMPLE_BAD)));
    const clean = analyze(SAMPLE_CLEAN);
    console.log(`Clean sample page: score ${clean.score}, ${clean.issueCount} issues.`);
  } else if (command === "eval") {
    const r = runEval();
    console.log(`eval ${r.passed}/${r.total} gates passed`);
    for (const f of r.failures) console.log(`FAIL ${f}`);
    if (r.failures.length) process.exit(1);
  } else if (command === "check") {
    const file = rest.find((a) => !a.startsWith("--") && a !== flag("--format") && a !== flag("--out") && a !== flag("--min-score"));
    if (!file) throw new Refusal(["usage: check <html-file> [--format md|html|json] [--out dir] [--min-score n]"]);
    const report = analyze(readFileSync(file, "utf8"));
    const format = flag("--format") ?? "md";
    const out = flag("--out");
    if (out) {
      mkdirSync(out, { recursive: true });
      writeFileSync(join(out, "report.md"), toMarkdown(report));
      writeFileSync(join(out, "report.html"), toHtml(report));
      writeFileSync(join(out, "report.json"), toJson(report));
      console.log(`wrote report.md report.html report.json to ${out}`);
    } else {
      console.log(format === "json" ? toJson(report) : format === "html" ? toHtml(report) : toMarkdown(report));
    }
    const min = flag("--min-score");
    if (min !== null && report.score < Number(min)) {
      console.error(`score ${report.score} is below the minimum ${min}`);
      process.exit(1);
    }
  } else {
    console.log("usage: a11ylens demo | eval | check <html-file> [--format md|html|json] [--out dir] [--min-score n]");
    process.exit(command ? 2 : 0);
  }
} catch (e) {
  if (e instanceof Refusal) { console.error(`refused: ${e.problems.join("; ")}`); process.exit(2); }
  throw e;
}
