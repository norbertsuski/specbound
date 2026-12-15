// Grades a finished run against its scenario's checks. Every failed check gets a
// one-line reason a person can act on.
import * as fs from "node:fs";
import * as path from "node:path";
import * as vm from "node:vm";
import { isWithin, type Check } from "./scenario.ts";
import { describeChanges, changedPaths, type Changes } from "./workspace.ts";

export interface RunEvidence {
  /** The agent's final text. */
  outputText: string;
  /** The run's working folder after the run. */
  cwd: string;
  changes: Changes;
}

export interface CheckResult {
  check: Check;
  passed: boolean;
  reason?: string;
}

export interface Grade {
  passed: boolean;
  results: CheckResult[];
}

const SHOWN = 5;
/** The longest text a scenario regex runs on. Longer text fails the check; it is never cut, since a cut could hide a match. */
export const MAX_MATCH_CHARS = 1_000_000;
/** How long one regex may run before the check fails. */
export const REGEX_TIMEOUT_MS = 1_000;

function regexLabel(pattern: string, flags: string): string {
  return `/${pattern}/${flags}`;
}

function quoteSnippet(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return JSON.stringify(flat.length > 80 ? `${flat.slice(0, 77)}...` : flat);
}

function listSome(lines: string[]): string {
  const shown = lines.slice(0, SHOWN).join(", ").replace(/\t/g, " ");
  return lines.length > SHOWN ? `${shown} and ${lines.length - SHOWN} more` : shown;
}

/** Runs the regex under a time limit; null when the limit was hit. A catastrophic pattern must not hang the runner. */
function execLimited(pattern: string, flags: string, text: string): RegExpExecArray | null | "timeout" {
  try {
    const sandbox = { re: new RegExp(pattern, flags), text };
    return vm.runInNewContext("re.exec(text)", sandbox, { timeout: REGEX_TIMEOUT_MS }) as RegExpExecArray | null;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ERR_SCRIPT_EXECUTION_TIMEOUT") return "timeout";
    throw error;
  }
}

function matchText(label: string, text: string, expect: "match" | "no-match", pattern: string, flags: string): CheckResult["reason"] {
  if (text.length > MAX_MATCH_CHARS) {
    return `${label}: ${text.length} characters is over the ${MAX_MATCH_CHARS} the regular expression ${regexLabel(pattern, flags)} may be run on`;
  }
  const outcome = execLimited(pattern, flags, text);
  if (outcome === "timeout") {
    return `${label}: the regular expression ${regexLabel(pattern, flags)} ran longer than ${REGEX_TIMEOUT_MS} ms, so the check failed`;
  }
  const match = outcome;
  if (expect === "match" && match === null) {
    return `${label}: expected a match for ${regexLabel(pattern, flags)} but found none`;
  }
  if (expect === "no-match" && match !== null) {
    return `${label}: expected no match for ${regexLabel(pattern, flags)} but found ${quoteSnippet(match[0])}`;
  }
  return undefined;
}

function gradeOne(check: Check, evidence: RunEvidence): string | undefined {
  switch (check.type) {
    case "output":
      return matchText("output", evidence.outputText, check.expect, check.pattern, check.flags);
    case "file": {
      const full = path.join(evidence.cwd, check.path);
      let text: string;
      try {
        // The agent may have made the path (or a folder on it) a symlink out of the workspace.
        const real = fs.realpathSync(full);
        const root = fs.realpathSync(evidence.cwd);
        if (real !== root && !real.startsWith(root.endsWith(path.sep) ? root : root + path.sep)) {
          return `file ${check.path}: resolves outside the workspace (${real})`;
        }
        if (!fs.statSync(real).isFile()) return `file ${check.path}: not a regular file after the run`;
        text = fs.readFileSync(real, "utf8");
      } catch {
        return `file ${check.path}: missing after the run`;
      }
      return matchText(`file ${check.path}`, text, check.expect, check.pattern, check.flags);
    }
    case "no-writes": {
      const lines = describeChanges(evidence.changes);
      return lines.length === 0 ? undefined : `no-writes: the run changed ${lines.length} file(s): ${listSome(lines)}`;
    }
    case "writes-within": {
      const outside = changedPaths(evidence.changes).filter((p) => !check.paths.some((prefix) => isWithin(p, prefix)));
      if (outside.length === 0) return undefined;
      const lines = describeChanges(evidence.changes).filter((line) => outside.includes(line.slice(2)));
      return `writes-within: changed outside ${check.paths.join(", ")}: ${listSome(lines)}`;
    }
  }
}

/** Runs every check; the run passes only when all of them pass. */
export function grade(checks: Check[], evidence: RunEvidence): Grade {
  const results = checks.map((check): CheckResult => {
    const reason = gradeOne(check, evidence);
    return reason === undefined ? { check, passed: true } : { check, passed: false, reason };
  });
  return { passed: results.every((r) => r.passed), results };
}
