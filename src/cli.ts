import { lstatSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { analyze } from "./analyze.ts";
import { runEval } from "./eval.ts";
import { toHtml, toJson, toMarkdown } from "./report.ts";
import { SAMPLE_BAD, SAMPLE_CLEAN } from "./sample.ts";
import { Refusal } from "./types.ts";

const [command, ...rest] = process.argv.slice(2);

function checkOptions(args: string[]) {
  const { positionals, values, tokens } = parseArgs({
    args, allowPositionals: true, tokens: true,
    options: { format: { type: "string" }, out: { type: "string" }, "min-score": { type: "string" } },
  });
  const seen = new Set<string>();
  for (const token of tokens) {
    if (token.kind !== "option") continue;
    if (seen.has(token.name)) throw new Refusal([`duplicate option --${token.name}`]);
    seen.add(token.name);
  }
  if (positionals.length !== 1 || !positionals[0]) {
    throw new Refusal(["usage: check <html-file> [--format md|html|json] [--out dir] [--min-score n]"]);
  }
  const format = values.format ?? "md";
  if (!["md", "html", "json"].includes(format)) throw new Refusal(["--format must be md, html or json"]);
  if (values.out !== undefined && !values.out.trim()) throw new Refusal(["--out requires a directory"]);
  const raw = values["min-score"];
  if (raw !== undefined && (!/^\d+(?:\.\d+)?$/.test(raw) || Number(raw) > 100)) {
    throw new Refusal(["--min-score must be a number from 0 to 100"]);
  }
  return { file: positionals[0], format, out: values.out, min: raw === undefined ? null : Number(raw) };
}

function reportPaths(file: string, out: string) {
  // Check the whole bundle before replacing even its first file. Comparing
  // paths alone misses hard links and inputs reached through another name.
  const input = statSync(file, { bigint: true });
  const occupied = new Set([`${input.dev}:${input.ino}`]);
  const paths = ["report.md", "report.html", "report.json"].map((name) => join(out, name));
  for (const path of paths) {
    const target = lstatSync(path, { bigint: true, throwIfNoEntry: false });
    if (!target) continue;
    const key = `${target.dev}:${target.ino}`;
    if (!target.isFile() || occupied.has(key)) {
      throw new Refusal(["--out requires separate regular files for the input and all three reports"]);
    }
    occupied.add(key);
  }
  return paths;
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
    const { file, format, out, min } = checkOptions(rest);
    const report = analyze(readFileSync(file, "utf8"));
    if (out) {
      mkdirSync(out, { recursive: true });
      const [md, html, json] = reportPaths(file, out);
      writeFileSync(md, toMarkdown(report));
      writeFileSync(html, toHtml(report));
      writeFileSync(json, toJson(report));
      console.log(`wrote report.md report.html report.json to ${out}`);
    } else {
      console.log(format === "json" ? toJson(report) : format === "html" ? toHtml(report) : toMarkdown(report));
    }
    if (min !== null && report.score < min) {
      console.error(`score ${report.score} is below the minimum ${min}`);
      process.exit(1);
    }
  } else {
    console.log("usage: a11ylens demo | eval | check <html-file> [--format md|html|json] [--out dir] [--min-score n]");
    process.exit(command ? 2 : 0);
  }
} catch (e) {
  if (e instanceof Refusal) { console.error(`refused: ${e.problems.join("; ")}`); process.exit(2); }
  if (e instanceof Error && "code" in e && String(e.code).startsWith("ERR_PARSE_ARGS_")) {
    console.error(`refused: ${e.message}`);
    process.exit(2);
  }
  throw e;
}
