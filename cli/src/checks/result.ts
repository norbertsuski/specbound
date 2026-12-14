// What every check family returns. `validate` combines one CheckResult per family.
import { byteOrder } from "../roots.ts";
import type { Layout } from "../roots.ts";

export type Severity = "error" | "warning" | "info";
export type CheckName = "tracing" | "structure";

export interface Finding {
  check: CheckName;
  severity: Severity;
  code: string;
  /** Relative to the context root (the folder with `.sdd.yml`), with `/` separators. */
  file: string;
  /** The FR, US or roadmap item ID the finding is about, or null. */
  id: string | null;
  /** 1-based line in the file, when one applies. */
  line?: number;
  message: string;
}

export interface CheckResult {
  result: "pass" | "fail" | "not-checked";
  findings: Finding[];
  counts: Record<string, number>;
}

/** A context root to check, with an absolute path. */
export interface ResolvedRoot {
  absolute: string;
  layout: Layout;
  /** A legacy (per-app) root's app folders; empty for a flat root. */
  apps: string[];
}

/** One finding as a line of an expected-<check>.tsv file: severity, code, file, ID. */
export function tsvLine(finding: Finding): string {
  return `${finding.severity}\t${finding.code}\t${finding.file}\t${finding.id ?? "-"}`;
}

/** Collects findings, unique by (severity, code, file, ID), and sorts them by their TSV form. */
export class Findings {
  private readonly byKey = new Map<string, Finding>();
  private readonly check: CheckName;
  private readonly codes: Readonly<Record<string, string>>;

  constructor(check: CheckName, codes: Readonly<Record<string, string>>) {
    this.check = check;
    this.codes = codes;
  }

  add(severity: Severity, code: string, file: string, id: string | null, message: string, line?: number): void {
    const allowed = this.codes[code];
    if (allowed === undefined || !allowed.split(" or ").includes(severity)) {
      throw new Error(`${code} can't have the severity ${severity}`);
    }
    const finding: Finding = { check: this.check, severity, code, file, id, message };
    if (line !== undefined) finding.line = line;
    const key = tsvLine(finding);
    if (!this.byKey.has(key)) this.byKey.set(key, finding);
  }

  hasError(): boolean {
    for (const finding of this.byKey.values()) if (finding.severity === "error") return true;
    return false;
  }

  sorted(): Finding[] {
    return [...this.byKey.entries()].sort(([a], [b]) => byteOrder(a, b)).map(([, finding]) => finding);
  }
}
