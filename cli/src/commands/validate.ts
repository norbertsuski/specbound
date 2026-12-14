// `specbound validate [--root <path>] [--change <id>] [--dir <path>] [--json]`: check
// context roots against the format contracts, read-only. Exit 0: no errors. Exit 1: at
// least one error. Exit 2: the check did not run, for at least one root.
//
// node: builtins are imported as namespaces (see output.ts).
import * as fs from "node:fs";
import * as path from "node:path";
import { type CheckName, type Finding, type ResolvedRoot, type Severity } from "../checks/result.ts";
import { checkStructure } from "../checks/structure.ts";
import { checkTracing, type TracingResult } from "../checks/tracing.ts";
import {
  CliError,
  type Command,
  EXIT_NOT_RUN,
  EXIT_OK,
  EXIT_PROBLEMS,
  SCHEMA_VERSION,
  printJson,
  printText,
  printWarning,
  printable,
} from "../output.ts";
import { Unreadable, isFile } from "../read.ts";
import { MARKER, type Layout, type Root, type Warning, byteOrder, discover, isSameOrInside, rootAt, searchStart } from "../roots.ts";

/** Every result says this, so nobody reads a pass as "the code is built". */
export const NOTE =
  "A pass means no gaps were found in the documents. It never means that the code is built.";

const CHECKS: CheckName[] = ["tracing", "structure"];
const SEVERITY_ORDER: Severity[] = ["error", "warning", "info"];

type RootResult = "pass" | "fail" | "not-checked" | "error";

interface RootReport {
  path: string;
  layout: Layout;
  apps: string[];
  result: RootResult;
  tracing: { result: TracingResult["result"] | "error"; version: number | null; since: string | null };
  structure: { result: "pass" | "fail" | "error" };
  checked: Record<string, number>;
  findings: Finding[];
  error?: { code: string; message: string };
}

/** The real path of a folder, or undefined. */
function realFolder(target: string): string | undefined {
  try {
    const real = fs.realpathSync.native(target);
    return fs.statSync(real).isDirectory() ? real : undefined;
  } catch {
    return undefined;
  }
}

function hasEntry(target: string): boolean {
  try {
    return fs.lstatSync(target, { throwIfNoEntry: false }) !== undefined;
  } catch {
    return false;
  }
}

/** How a root is shown: relative to the search root when inside it, else absolute. */
function shownPath(searchRoot: string, absolute: string): string {
  if (!isSameOrInside(absolute, searchRoot)) return absolute;
  return path.relative(searchRoot, absolute).split(path.sep).join("/") || ".";
}

/**
 * The folder below the search root, holding its own `.git` (a worktree's file, a nested
 * clone's folder), that contains the root; undefined when there is none.
 */
function nestedCheckout(searchRoot: string, root: string): string | undefined {
  const parts = path.relative(searchRoot, root).split(path.sep).filter((part) => part !== "");
  for (let index = 1; index < parts.length; index += 1) {
    const folder = path.join(searchRoot, ...parts.slice(0, index));
    if (hasEntry(path.join(folder, ".git"))) return folder;
  }
  return undefined;
}

/** The change's folders relative to the root (`changes/<id>/`, or `<app>/changes/<id>/`). */
function changeFolders(root: ResolvedRoot, changeId: string): string[] {
  const bases = root.layout === "flat" ? [""] : root.apps.map((app) => `${app}/`);
  return bases
    .map((base) => `${base}changes/${changeId}/`)
    .filter((folder) => isFile(path.join(root.absolute, folder, "change.md")));
}

function isChangeId(value: string): boolean {
  return value !== "" && value !== "." && value !== ".." && !/[/\\\0]/.test(value);
}

/**
 * A warning that means the root itself could not be read (its folder can't be listed, or
 * its marker can't be read): its checks would see nothing and pass, so the root is not run.
 */
function rootProblem(root: Root, warnings: readonly Warning[]): Warning | undefined {
  const marker = root.path === "." ? MARKER : `${root.path}/${MARKER}`;
  return warnings.find(
    (warning) =>
      (warning.code === "unreadable-folder" && warning.path === root.path) ||
      (warning.code === "unreadable-marker" && warning.path === marker),
  );
}

function checkRoot(root: Root, absolute: string, changeId: string | null, warnings: readonly Warning[]): RootReport {
  const resolved: ResolvedRoot = { absolute, layout: root.layout, apps: root.apps };
  const report: RootReport = {
    path: root.path,
    layout: root.layout,
    apps: root.apps,
    result: "error",
    tracing: { result: "error", version: null, since: null },
    structure: { result: "error" },
    checked: {},
    findings: [],
  };
  const problem = rootProblem(root, warnings);
  if (problem !== undefined) {
    report.error = { code: problem.code, message: `${problem.path}: ${problem.message}` };
    return report;
  }
  let tracing: TracingResult;
  let structure: ReturnType<typeof checkStructure>;
  try {
    tracing = checkTracing(resolved);
    structure = checkStructure(resolved);
  } catch (error) {
    if (!(error instanceof Unreadable)) throw error;
    report.error = { code: "unreadable-file", message: error.message };
    return report;
  }

  let keep = (_finding: Finding): boolean => true;
  if (changeId !== null) {
    // The change's own files, plus the marker's findings: they apply to every change.
    const folders = changeFolders(resolved, changeId);
    keep = (finding) => finding.file === MARKER || folders.some((folder) => finding.file.startsWith(folder));
  }
  const tracingFindings = tracing.findings.filter(keep);
  const structureFindings = structure.findings.filter(keep);
  const hasError = (findings: Finding[]): boolean => findings.some((finding) => finding.severity === "error");
  const tracingResult = hasError(tracingFindings) ? "fail" : tracing.result === "not-checked" ? "not-checked" : "pass";
  const structureResult = hasError(structureFindings) ? "fail" : "pass";

  report.tracing = { result: tracingResult, version: tracing.version, since: tracing.since };
  report.structure = { result: structureResult };
  report.checked = tracing.counts;
  report.findings = [...tracingFindings, ...structureFindings];
  report.result = combine([tracingResult, structureResult]);
  return report;
}

/** The result of several results: error, then fail, then pass, then not-checked. */
function combine(results: RootResult[]): RootResult {
  for (const result of ["error", "fail", "pass"] as const) if (results.includes(result)) return result;
  return "not-checked";
}

function overall(reports: RootReport[]): RootResult {
  return combine(reports.map((report) => report.result));
}

function plural(count: number, one: string, many: string = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

function tracingText(report: RootReport): string {
  const { result, version, since } = report.tracing;
  if (result === "error") return "tracing: not run";
  const codes = new Set(report.findings.map((finding) => finding.code));
  if (codes.has("folder-untraced")) return `tracing: ${result} (not opted in)`;
  if (codes.has("version-unsupported")) return `tracing: ${result} (format v${version ?? "?"} is newer than this specbound)`;
  if (since !== null) return `tracing: ${result} (v${version ?? 1} since ${since})`;
  return `tracing: ${result}`;
}

function structureText(report: RootReport): string {
  return report.structure.result === "error" ? "structure: not run" : `structure: ${report.structure.result}`;
}

function rootText(report: RootReport): string[] {
  const lines = [`${printable(report.path)}  ${report.layout}${report.apps.length > 0 ? ` (apps: ${report.apps.map(printable).join(", ")})` : ""}  ${tracingText(report)}  ${structureText(report)}`];
  if (report.error !== undefined) {
    lines.push(`  could not check: ${printable(report.error.message)}`);
    return lines;
  }
  const counts = report.checked;
  if (report.tracing.since !== null) {
    const count = (name: string): number => counts[name] ?? 0;
    lines.push(
      `  read: ${plural(count("projects_traced"), "traced project")}, ${count("projects_untraced")} untraced, ` +
        `${plural(count("roadmaps"), "roadmap")}, ${plural(count("changes_checked"), "change")} checked, ` +
        `${count("changes_skipped")} skipped, ${count("changes_exempt")} exempt, ${plural(count("plans"), "plan")}`,
    );
  }
  if (report.findings.length === 0) {
    lines.push("  no findings");
    return lines;
  }
  const severityWidth = Math.max(...report.findings.map((finding) => finding.severity.length));
  const codeWidth = Math.max(...report.findings.map((finding) => finding.code.length));
  const idWidth = Math.max(...report.findings.map((finding) => printable(finding.id ?? "").length));
  // By file, then errors before warnings before infos; within that, the findings' own order.
  const files = [...new Set(report.findings.map((finding) => finding.file))].sort(byteOrder);
  const rank = (finding: Finding): number => SEVERITY_ORDER.indexOf(finding.severity);
  for (const file of files) {
    lines.push(`  ${printable(file)}`);
    const inFile = report.findings.filter((entry) => entry.file === file);
    for (const finding of inFile.sort((a, b) => rank(a) - rank(b))) {
      const parts = [finding.severity.padEnd(severityWidth), finding.code.padEnd(codeWidth), printable(finding.id ?? "").padEnd(idWidth)];
      lines.push(`    ${parts.join("  ")}  ${printable(finding.message)}`.trimEnd());
    }
  }
  return lines;
}

export const validateCommand: Command = {
  name: "validate",
  summary: "Check context/ folders: requirement tracing gaps, stale IDs and file structure (read-only)",
  usage: [
    "specbound validate [--root <path>] [--change <id>] [--dir <path>] [--json]",
    "",
    "Checks every context root that `specbound roots` finds, or only the one --root names.",
    "A root inside a nested git checkout (such as a worktree) is skipped unless --root names it.",
    "--change <id> shows only the findings on that change's files and sets the exit code from them.",
    "Exit codes: 0 no errors, 1 at least one error, 2 a root could not be checked.",
  ],
  options: { root: { type: "string" }, change: { type: "string" }, dir: { type: "string" } },

  run({ values, json, cwd }) {
    const dir = typeof values.dir === "string" ? values.dir : undefined;
    const rootOption = typeof values.root === "string" ? values.root : undefined;
    const changeId = typeof values.change === "string" ? values.change : null;

    let searchRoot: string;
    const warnings: Warning[] = [];
    const candidates: { root: Root; absolute: string }[] = [];
    if (rootOption !== undefined) {
      searchRoot = searchStart(cwd, dir);
      const absolute = rootOption === "" ? undefined : realFolder(path.resolve(cwd, rootOption));
      if (absolute === undefined || !hasEntry(path.join(absolute, MARKER))) {
        throw new CliError("bad-root", `--root '${rootOption}' is not a folder with a ${MARKER} marker`);
      }
      candidates.push({ root: rootAt(absolute, shownPath(searchRoot, absolute), warnings), absolute });
    } else {
      const discovery = discover(cwd, dir);
      searchRoot = discovery.searchRoot;
      warnings.push(...discovery.warnings);
      for (const root of discovery.roots) {
        const absolute = path.join(searchRoot, root.path);
        const checkout = nestedCheckout(searchRoot, absolute);
        if (checkout === undefined) {
          candidates.push({ root, absolute });
        } else {
          warnings.push({
            code: "nested-checkout",
            path: root.path,
            message: `skipped: it is inside another git checkout (${shownPath(searchRoot, checkout)}); check it with --root`,
          });
        }
      }
    }

    let selected = candidates;
    if (changeId !== null) {
      selected = isChangeId(changeId)
        ? candidates.filter(({ root, absolute }) => changeFolders({ absolute, layout: root.layout, apps: root.apps }, changeId).length > 0)
        : [];
      if (selected.length === 0) {
        throw new CliError("change-not-found", `no checked context root has a change '${changeId}' (changes/${changeId}/change.md)`);
      }
    }

    const reports = selected.map(({ root, absolute }) => checkRoot(root, absolute, changeId, warnings));
    const result = overall(reports);
    const exit = result === "error" ? EXIT_NOT_RUN : result === "fail" ? EXIT_PROBLEMS : EXIT_OK;

    if (json) {
      printJson({
        schema_version: SCHEMA_VERSION,
        command: "validate",
        search_root: searchRoot,
        checks: CHECKS,
        change: changeId,
        result,
        roots: reports,
        warnings,
        note: NOTE,
      });
      return exit;
    }

    if (reports.length === 0) {
      printText(`No context roots found under ${printable(searchRoot)}. Run /sdd-init to create one.`);
    } else {
      const lines: string[] = [];
      if (changeId !== null) lines.push(`Findings for change ${printable(changeId)} only.`, "");
      for (const report of reports) lines.push(...rootText(report), "");
      lines.push(NOTE);
      printText(lines.join("\n"));
    }
    for (const warning of warnings) printWarning(printable(`${warning.path}: ${warning.message}`));
    return exit;
  },
};
