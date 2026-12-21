// `specbound status [--root <path>] [--change <id>] [--dir <path>] [--json]`: the state of
// every active change, as skills/sdd-run/references/change-state.md derives it. Read-only.
// Exit 0: it ran (drift is reported, never a failure). Exit 2: it did not run, for at
// least one root.
//
// node: builtins are imported as namespaces (see output.ts).
import * as path from "node:path";
import { type Command, EXIT_NOT_RUN, EXIT_OK, SCHEMA_VERSION, printJson, printText, printWarning, printable } from "../output.ts";
import { Unreadable } from "../read.ts";
import { type Layout, type Root, type Warning } from "../roots.ts";
import { rootProblem, selectRoots } from "../select.ts";
import { type ChangeState, NOTES, REASONS, changeState, changesOf, roadmapLinks } from "../state.ts";

/** Every result says this, so nobody reads `verified` as a fresh review of the code. */
export const NOTE =
  "States are read from the documents. The code's fingerprint is not checked: /sdd-impl-review or /sdd-run rebuild it before they rely on a verified change.";

interface RootReport {
  path: string;
  layout: Layout;
  apps: string[];
  changes: ChangeState[];
  error?: { code: string; message: string };
}

function readRoot(root: Root, absolute: string, repoRoot: string, changeId: string | null, problem: Warning | undefined, warnings: Warning[]): RootReport {
  const report: RootReport = { path: root.path, layout: root.layout, apps: root.apps, changes: [] };
  if (problem !== undefined) {
    report.error = { code: problem.code, message: `${problem.path}: ${problem.message}` };
    return report;
  }
  const shown = (file: string): string => path.relative(absolute, file).split(path.sep).join("/");
  const contextRoots = root.layout === "flat" ? [absolute] : root.apps.map((app) => path.join(absolute, app));
  try {
    for (const contextRoot of contextRoots) {
      const roadmap = roadmapLinks(contextRoot, shown, (error) => {
        warnings.push({ code: "unreadable-file", path: root.path, message: `${error.message}; its roadmap items are not linked` });
      });
      for (const folder of changesOf(contextRoot, shown)) {
        if (changeId !== null && path.basename(folder) !== changeId) continue;
        report.changes.push(changeState({ root: absolute, folder, repoRoot, roadmap }));
      }
    }
  } catch (error) {
    if (!(error instanceof Unreadable)) throw error;
    report.changes = [];
    report.error = { code: "unreadable-file", message: error.message };
  }
  return report;
}

function progressText(change: ChangeState): string {
  return change.progress === null ? "-" : `${change.progress.automated.done}/${change.progress.automated.total}`;
}

function rootText(report: RootReport): string[] {
  const lines = [`${printable(report.path)}  ${report.layout}${report.apps.length > 0 ? ` (apps: ${report.apps.map(printable).join(", ")})` : ""}`];
  if (report.error !== undefined) {
    lines.push(`  could not read: ${printable(report.error.message)}`);
    return lines;
  }
  if (report.changes.length === 0) {
    lines.push("  no active changes");
    return lines;
  }
  // A per-app change shows its app: `web/dark-mode`.
  const name = (change: ChangeState): string => printable(change.path.replace(/(^|\/)changes\//, "$1"));
  const nameWidth = Math.max(...report.changes.map((change) => name(change).length));
  const stateWidth = Math.max(...report.changes.map((change) => change.state.length));
  const progressWidth = Math.max(...report.changes.map((change) => progressText(change).length));
  for (const change of report.changes) {
    lines.push(`  ${name(change).padEnd(nameWidth)}  ${change.state.padEnd(stateWidth)}  ${progressText(change).padEnd(progressWidth)}  ${printable(change.next)}`);
    if (change.reason !== null) lines.push(`    ${printable(change.reason)}`);
    if (change.next_step !== null) lines.push(`    next step: ${printable(change.next_step)}`);
    if (change.verification?.result === "stale") {
      lines.push(`    verification: stale (${change.verification.reasons.map((reason) => `${reason}: ${REASONS[reason] ?? ""}`).join("; ")})`);
    }
    for (const note of change.notes) lines.push(`    note: ${note}: ${NOTES[note] ?? ""}`);
  }
  return lines;
}

export const statusCommand: Command = {
  name: "status",
  summary: "Show the state of each active change and the command to run next (read-only)",
  usage: [
    "specbound status [--root <path>] [--change <id>] [--dir <path>] [--json]",
    "",
    "Reads every context root that `specbound roots` finds, or only the one --root names.",
    "A root inside a nested git checkout (such as a worktree) is skipped unless --root names it.",
    "--change <id> shows only that change.",
    "A review: path in verified_source resolves against the repository you run from (or --dir), also with --root.",
    "States: unreadable, unplanned, plan-invalid, ready, in-progress, needs-triage, verified,",
    "manual-pending, needs-verification (skills/sdd-run/references/change-state.md).",
    "The text columns are: change, state, Automated steps done/total, next command.",
    "Exit codes: 0 it ran, 2 it did not run (a bad --root, an unknown --change, or a root that can't be read).",
  ],
  options: { root: { type: "string" }, change: { type: "string" }, dir: { type: "string" } },

  run({ values, json, cwd }) {
    const dir = typeof values.dir === "string" ? values.dir : undefined;
    const rootOption = typeof values.root === "string" ? values.root : undefined;
    const changeId = typeof values.change === "string" ? values.change : null;

    const { searchRoot, warnings, selected } = selectRoots(cwd, dir, rootOption, changeId);
    const reports = selected.map(({ root, absolute }) => readRoot(root, absolute, searchRoot, changeId, rootProblem(root, warnings), warnings));
    const exit = reports.some((report) => report.error !== undefined) ? EXIT_NOT_RUN : EXIT_OK;

    if (json) {
      printJson({ schema_version: SCHEMA_VERSION, command: "status", search_root: searchRoot, change: changeId, roots: reports, warnings, note: NOTE });
      return exit;
    }

    if (reports.length === 0) {
      printText(`No context roots found under ${printable(searchRoot)}. Run /sdd-init to create one.`);
    } else {
      const lines: string[] = [];
      for (const report of reports) lines.push(...rootText(report), "");
      lines.push(NOTE);
      printText(lines.join("\n"));
    }
    for (const warning of warnings) printWarning(printable(`${warning.path}: ${warning.message}`));
    return exit;
  },
};
