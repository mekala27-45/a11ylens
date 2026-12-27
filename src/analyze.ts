import { attr, parseHtml, textContent } from "./parse.ts";
import { StyleResolver, collectContrast } from "./contrast.ts";
import { focusOrder } from "./focus.ts";
import { runRules, RULE_COUNT } from "./rules.ts";
import type { Report, Severity } from "./types.ts";

const WEIGHT: Record<Severity, number> = { critical: 8, serious: 5, moderate: 3, minor: 1 };
const PER_RULE_CAP = 16;

export function scoreIssues(issues: Report["issues"]): number {
  const perRule = new Map<string, number>();
  for (const issue of issues) perRule.set(issue.rule, (perRule.get(issue.rule) ?? 0) + WEIGHT[issue.severity]);
  let deduction = 0;
  for (const value of perRule.values()) deduction += Math.min(value, PER_RULE_CAP);
  // Diminishing curve: the first issues cost the most, a page broken
  // everywhere still lands near zero instead of clipping at it.
  return Math.round(100 * Math.exp(-deduction / 80));
}

export function gradeFor(score: number): string {
  if (score >= 95) return "A";
  if (score >= 85) return "B";
  if (score >= 70) return "C";
  if (score >= 50) return "D";
  return "F";
}

export function analyze(source: string): Report {
  const doc = parseHtml(source);
  const styles = new StyleResolver(doc);
  const issues = runRules(doc, styles);
  const bySeverity: Record<Severity, number> = { critical: 0, serious: 0, moderate: 0, minor: 0 };
  const byRule: Record<string, number> = {};
  for (const issue of issues) {
    bySeverity[issue.severity]++;
    byRule[issue.rule] = (byRule[issue.rule] ?? 0) + 1;
  }
  const score = scoreIssues(issues);
  const titleEl = doc.elements.find((e) => e.tag === "title");
  const htmlEl = doc.elements.find((e) => e.tag === "html");
  return {
    score,
    grade: gradeFor(score),
    title: titleEl ? textContent(titleEl) || null : null,
    language: htmlEl ? attr(htmlEl, "lang") : null,
    elementCount: doc.elements.length,
    issueCount: issues.length,
    bySeverity,
    byRule,
    issues,
    contrast: collectContrast(doc, styles),
    focusOrder: focusOrder(doc, styles),
    checksRun: RULE_COUNT,
  };
}
