import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, linkSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { SAMPLE_BAD } from "../src/sample.ts";

const broken = "examples/broken-checkout.html";

function check(...args: string[]) {
  return spawnSync(process.execPath, ["src/cli.ts", "check", ...args], { encoding: "utf8" });
}

function scratch(t: TestContext) {
  const directory = mkdtempSync(join(tmpdir(), "a11ylens-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

test("invalid options fail before writing reports or printing a score", (t) => {
  const out = join(scratch(t), "reports");
  for (const args of [
    ["--min-score"], ["--min-score", ""], ["--min-score", "oops"], ["--min-score", "101"],
    ["--min-score=-1"], ["--min-score", "0", "--min-score", "90"], ["--minimum-score", "90"],
    ["--format", "yaml"], ["--format"], ["second.html"],
  ]) {
    const job = check(broken, "--out", out, ...args);
    assert.equal(job.status, 2, args.join(" "));
    assert.match(job.stderr, /^refused:/);
    assert.equal(job.stdout, "");
    assert.equal(existsSync(out), false);
  }
});

test("a valid minimum keeps the cutoff inclusive and the report usable on failure", () => {
  const on = check("--min-score", "18", broken, "--format", "json");
  assert.equal(on.status, 0, on.stderr);
  assert.equal(JSON.parse(on.stdout).score, 18);
  const below = check(broken, "--min-score", "18.5", "--format", "json");
  assert.equal(below.status, 1, below.stderr);
  assert.match(below.stderr, /below the minimum 18.5/);
  assert.equal(below.stdout, on.stdout);
});

test("an input named report.html survives and earlier outputs are untouched", (t) => {
  const out = scratch(t);
  const input = join(out, "report.html");
  const md = join(out, "report.md");
  writeFileSync(input, SAMPLE_BAD);
  writeFileSync(md, "previous");
  const job = check(input, "--out", out);
  assert.equal(job.status, 2, job.stderr);
  assert.match(job.stderr, /separate regular files/);
  assert.equal(job.stdout, "");
  assert.equal(readFileSync(input, "utf8"), SAMPLE_BAD);
  assert.equal(readFileSync(md, "utf8"), "previous");
  assert.equal(existsSync(join(out, "report.json")), false);
});

for (const [kind, link] of [["hard link", linkSync], ["symbolic link", symlinkSync]] as const) {
  test(`a ${kind} between two report files stops the entire export`, (t) => {
    const out = scratch(t);
    const html = join(out, "report.html");
    const json = join(out, "report.json");
    writeFileSync(html, "previous");
    try {
      link(html, json);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "EPERM") return t.skip("links require permission");
      throw error;
    }
    const job = check(broken, "--out", out);
    assert.equal(job.status, 2, job.stderr);
    assert.equal(readFileSync(html, "utf8"), "previous");
    assert.equal(readFileSync(json, "utf8"), "previous");
    assert.equal(existsSync(join(out, "report.md")), false);
  });
}

test("separate existing reports can still be refreshed", (t) => {
  const out = scratch(t);
  for (const [input, score] of [[broken, 18], ["examples/clean-product.html", 100]] as const) {
    const job = check(input, "--out", out);
    assert.equal(job.status, 0, job.stderr);
    assert.equal(JSON.parse(readFileSync(join(out, "report.json"), "utf8")).score, score);
    assert.ok(readFileSync(join(out, "report.md"), "utf8").includes(`Score ${score} of 100`));
    assert.ok(readFileSync(join(out, "report.html"), "utf8").includes(`class="score">${score}<`));
  }
});
