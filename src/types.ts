export type Severity = "critical" | "serious" | "moderate" | "minor";

export interface Issue {
  rule: string;
  severity: Severity;
  wcag: string;
  message: string;
  fix: string;
  element: string;
  line: number;
  column: number;
  snippet: string;
}

export interface ContrastPair {
  element: string;
  line: number;
  text: string;
  foreground: string;
  background: string;
  ratio: number;
  required: number;
  largeText: boolean;
  passes: boolean;
}

export interface FocusStop {
  order: number;
  element: string;
  name: string;
  line: number;
  tabindex: number | null;
}

export interface Report {
  score: number;
  grade: string;
  title: string | null;
  language: string | null;
  elementCount: number;
  issueCount: number;
  bySeverity: Record<Severity, number>;
  byRule: Record<string, number>;
  issues: Issue[];
  contrast: ContrastPair[];
  focusOrder: FocusStop[];
  checksRun: number;
}

export class Refusal extends Error {
  problems: string[];
  constructor(problems: string[]) {
    super(problems.join("; "));
    this.problems = problems;
  }
}
