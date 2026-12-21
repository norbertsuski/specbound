// The state of an active change: skills/sdd-run/references/change-state.md. A function of
// the change's files and the context root's roadmaps, read-only and without git. When this
// code and the contract disagree, the contract wins.
//
// node: builtins are imported as namespaces (see output.ts).
import * as fs from "node:fs";
import * as path from "node:path";
import { FINGERPRINT, STATUSES, VERDICTS, VERIFIED_SOURCE } from "./checks/structure.ts";
import { type Plan, type Step, readPlan } from "./plan.ts";
import { Unreadable, firstTable, isDate, isDir, isFile, listFolder, plainCell, readText, section, splitFrontmatter, visibleLines } from "./read.ts";
import { byteOrder } from "./roots.ts";

/** Every state, in the order the contract's States table evaluates them. */
export const STATES: Readonly<Record<string, string>> = {
  unreadable: "a file the rules need can't be read",
  unplanned: "no plan.md",
  "plan-invalid": "plan.md has no usable Progress",
  ready: "a pending Automated step, nothing done",
  "in-progress": "a pending Automated step",
  "needs-triage": "current verification, negative evidence",
  verified: "current verification, positive evidence",
  "manual-pending": "a pending Manual step",
  "needs-verification": "every step done, verification stale or absent",
};

/** Every reason a snapshot is stale, in the contract's order. */
export const REASONS: Readonly<Record<string, string>> = {
  "automated-pending": "an Automated step is pending",
  "status-not-reviewed": "status is not impl_reviewed",
  "field-missing": "a verified_* field is missing",
  "field-invalid": "a verified_* field has an invalid value",
  "source-missing": "the record verified_source names does not exist",
  "verdict-mismatch": "the record's verdict differs from verified_verdict",
};

/** Every note, in the contract's order. */
export const NOTES: Readonly<Record<string, string>> = {
  "status-missing": "status is missing or not a change status",
  "archived-in-changes": "status is archived, but the folder is still in changes/",
  "status-ahead": "status claims more than the files show",
  "status-behind": "the files show more than status says",
};

export type State = keyof typeof STATES;

export interface Count {
  done: number;
  total: number;
}

export interface Verification {
  result: "current" | "stale" | "absent";
  verdict: string | null;
  source: string | null;
  fingerprint: "not-checked";
  reasons: string[];
}

export interface ChangeState {
  id: string;
  /** The change folder relative to the context root (the folder with `.sdd.yml`). */
  path: string;
  state: State;
  /** Why an `unreadable` change can't be read; null otherwise. */
  reason: string | null;
  status: string | null;
  progress: { automated: Count; manual: Count } | null;
  /** The first pending Automated step, else the first pending Manual step: `N.M title`. */
  next_step: string | null;
  roadmap_items: RoadmapLink[];
  verification: Verification | null;
  notes: string[];
  next: string;
}

export interface RoadmapLink {
  project: string;
  id: string;
}

const BEFORE_PLAN: ReadonlySet<string> = new Set(["new", "preparing"]);
const PLANNED: ReadonlySet<string> = new Set(["planned", "plan_reviewed"]);
const FINISHED: ReadonlySet<string> = new Set(["implemented", "impl_reviewed"]);
const POSITIVE: ReadonlySet<string> = new Set(["APPROVED", "SKIPPED (trivial)", "SKIPPED (declined)"]);
const VERDICT_LINE = /^- \*\*Verdict\*\*: (.*)$/;
const RUN_HEADING = /^## Run ([0-9]+) — /;
const VERIFICATION_LINE = "- **Verification**:";
const PENDING_DECISION = "- **Decision**: PENDING";

function exists(target: string): boolean {
  try {
    return fs.statSync(target, { throwIfNoEntry: false }) !== undefined;
  } catch {
    return false;
  }
}

/**
 * The roadmap items of one context root (a flat root, or one app), by Change ID: the
 * `ID` and `Change ID` cells of the first table under `## At a glance` of every
 * `foundation/<slug>/roadmap.md`. A roadmap that can't be read gives no links and goes to
 * `skipped`: the link never changes a state, so it never hides one.
 */
export function roadmapLinks(contextRoot: string, shown: (file: string) => string, skipped: (error: Unreadable) => void): Map<string, RoadmapLink[]> {
  const links = new Map<string, RoadmapLink[]>();
  const foundation = path.join(contextRoot, "foundation");
  if (!isDir(foundation)) return links;
  for (const slug of listFolder(foundation, shown(foundation))) {
    const roadmap = path.join(foundation, slug, "roadmap.md");
    if (slug === "archive" || !isDir(path.join(foundation, slug)) || !isFile(roadmap)) continue;
    let text: string;
    try {
      text = readText(roadmap, shown(roadmap));
    } catch (error) {
      if (!(error instanceof Unreadable)) throw error;
      skipped(error);
      continue;
    }
    const lines = visibleLines(splitFrontmatter(text).body).lines;
    const table = firstTable(section(lines, "## At a glance"));
    if (table === null || !table.names.includes("ID") || !table.names.includes("Change ID")) continue;
    // A repeated column name: the last one counts, as in the checks.
    const cell = (cells: string[], name: string): string => plainCell(cells[table.names.lastIndexOf(name)] ?? "");
    for (const cells of table.rows) {
      const changeId = cell(cells, "Change ID");
      const id = cell(cells, "ID");
      if (changeId === "" || id === "") continue;
      links.set(changeId, [...(links.get(changeId) ?? []), { project: slug, id }]);
    }
  }
  return links;
}

/** The record verified_source selects, or null when it does not exist. */
interface SourceRecord {
  kind: "review" | "factory-log";
  verdict: string | null;
  pendingDecisions: number;
}

function reviewRecord(file: string, shown: string): SourceRecord {
  const lines = visibleLines(splitFrontmatter(readText(file, shown)).body).lines;
  let verdict: string | null = null;
  for (const line of lines) {
    const match = VERDICT_LINE.exec(line.trimEnd());
    if (match !== null) {
      verdict = (match[1] ?? "").trim();
      break;
    }
  }
  const pendingDecisions = lines.filter((line) => line.trim() === PENDING_DECISION).length;
  return { kind: "review", verdict: verdict !== null && VERDICTS.has(verdict) ? verdict : null, pendingDecisions };
}

/** The verdict a factory-log Verification value starts with, after its prefix; null when none. */
export function factoryVerdict(value: string): string | null {
  const rest = value.replace(/^(?:impl-review|reviewer): /, "");
  for (const verdict of VERDICTS) {
    if (rest === verdict || rest.startsWith(`${verdict} (`)) return verdict;
  }
  return null;
}

function factoryRecord(file: string, shown: string, run: bigint): SourceRecord | null {
  const lines = visibleLines(splitFrontmatter(readText(file, shown)).body).lines;
  let inRun = false;
  let found = false;
  for (const line of lines) {
    if (line.startsWith("## ")) {
      if (found) break;
      const heading = RUN_HEADING.exec(line);
      inRun = heading !== null && BigInt(heading[1] ?? "0") === run;
      if (inRun) found = true;
      continue;
    }
    if (inRun && line.startsWith(VERIFICATION_LINE)) {
      return { kind: "factory-log", verdict: factoryVerdict(line.slice(VERIFICATION_LINE.length).trim()), pendingDecisions: 0 };
    }
  }
  return null;
}

export interface ChangeInput {
  /** The context root (the folder with `.sdd.yml`), absolute. */
  root: string;
  /** The change folder, absolute. */
  folder: string;
  /** The folder repository-relative `review:` paths resolve against. */
  repoRoot: string;
  roadmap: Map<string, RoadmapLink[]>;
}

/** Derives one change's state, as change-state.md says. */
export function changeState(input: ChangeInput): ChangeState {
  const shown = (file: string): string => path.relative(input.root, file).split(path.sep).join("/");
  const id = path.basename(input.folder);
  const base: ChangeState = {
    id,
    path: shown(input.folder),
    state: "unreadable",
    reason: null,
    status: null,
    progress: null,
    next_step: null,
    roadmap_items: input.roadmap.get(id) ?? [],
    verification: null,
    notes: [],
    next: "",
  };
  try {
    return derive(input, base, shown);
  } catch (error) {
    if (!(error instanceof Unreadable)) throw error;
    return { ...base, state: "unreadable", reason: error.message, next: `Fix ${error.file}` };
  }
}

function derive(input: ChangeInput, base: ChangeState, shown: (file: string) => string): ChangeState {
  const { folder } = input;
  const changeFile = path.join(folder, "change.md");
  const keys = splitFrontmatter(readText(changeFile, shown(changeFile))).keys;
  const value = (key: string): string | null => {
    const found = keys.get(key) ?? null;
    return found === null || found.trim() === "" ? null : found;
  };
  const status = value("status");

  // Progress: null when there is no plan.md, or it has no usable Progress.
  const planFile = path.join(folder, "plan.md");
  const hasPlan = exists(planFile);
  let plan: Plan | null = null;
  if (hasPlan) {
    const read = readPlan(visibleLines(splitFrontmatter(readText(planFile, shown(planFile))).body).lines);
    if (read.progressCount === 1 && read.malformed.length === 0 && read.steps.length > 0) plan = read;
  }
  const steps: Step[] = plan?.steps ?? [];
  const automated = steps.filter((step) => step.kind === "automated");
  const manual = steps.filter((step) => step.kind === "manual");
  const firstPendingAutomated = automated.find((step) => !step.done);
  const firstPendingManual = manual.find((step) => !step.done);
  const anyDone = steps.some((step) => step.done);

  const verification = verify(input, value, status, plan === null || firstPendingAutomated !== undefined, shown);

  let state: State;
  let next: string;
  const implement = (step: Step): string => `/sdd-implement ${base.id} phase ${step.phase}`;
  if (!hasPlan) {
    state = "unplanned";
    next = `/sdd-plan ${base.id}`;
  } else if (plan === null) {
    state = "plan-invalid";
    next = `specbound validate --change ${base.id}`;
  } else if (firstPendingAutomated !== undefined) {
    state = anyDone ? "in-progress" : "ready";
    next = implement(firstPendingAutomated);
  } else if (verification.current !== null) {
    state = verification.current ? "verified" : "needs-triage";
    next = state === "verified" ? `/sdd-mr ${base.id}` : `/sdd-impl-review ${base.id}`;
  } else if (firstPendingManual !== undefined) {
    state = "manual-pending";
    next = implement(firstPendingManual);
  } else {
    state = "needs-verification";
    next = `/sdd-impl-review ${base.id}`;
  }

  const notes: string[] = [];
  if (status === null || !STATUSES.has(status)) {
    notes.push("status-missing");
  } else if (status === "archived") {
    notes.push("archived-in-changes");
  } else {
    const progressRead = plan !== null;
    const ahead = (!hasPlan && !BEFORE_PLAN.has(status)) || (progressRead && firstPendingAutomated !== undefined && FINISHED.has(status));
    const behind =
      progressRead &&
      (BEFORE_PLAN.has(status) ||
        (anyDone && PLANNED.has(status)) ||
        (firstPendingAutomated === undefined && (PLANNED.has(status) || status === "implementing")));
    if (ahead) notes.push("status-ahead");
    if (behind) notes.push("status-behind");
  }

  const count = (list: Step[]): { done: number; total: number } => ({ done: list.filter((step) => step.done).length, total: list.length });
  const nextStep = firstPendingAutomated ?? firstPendingManual;
  return {
    ...base,
    state,
    status,
    progress: plan === null ? null : { automated: count(automated), manual: count(manual) },
    next_step: nextStep === undefined ? null : `${nextStep.id} ${nextStep.title}`,
    verification: verification.result,
    notes,
    next,
  };
}

/**
 * The snapshot check of change-state.md's "Verification". `current` is null unless the
 * snapshot is current; then it says whether the evidence is positive.
 */
function verify(
  input: ChangeInput,
  value: (key: string) => string | null,
  status: string | null,
  automatedPending: boolean,
  shown: (file: string) => string,
): { result: Verification; current: boolean | null } {
  const source = value("verified_source");
  const verdict = value("verified_verdict");
  const fingerprint = value("verified_fingerprint");
  const at = value("verified_at");
  const result: Verification = { result: "absent", verdict, source, fingerprint: "not-checked", reasons: [] };
  if (source === null && verdict === null && fingerprint === null && at === null) return { result, current: null };

  const reasons: string[] = [];
  if (automatedPending) reasons.push("automated-pending");
  if (status !== "impl_reviewed") reasons.push("status-not-reviewed");
  if (source === null || verdict === null || fingerprint === null || at === null) reasons.push("field-missing");
  const sourceValid = source !== null && VERIFIED_SOURCE.test(source);
  const verdictValid = verdict !== null && VERDICTS.has(verdict);
  if (
    (source !== null && !sourceValid) ||
    (verdict !== null && !verdictValid) ||
    (fingerprint !== null && !FINGERPRINT.test(fingerprint)) ||
    (at !== null && !isDate(at))
  ) {
    reasons.push("field-invalid");
  }
  let record: SourceRecord | null = null;
  if (sourceValid) {
    record = selectRecord(input, source, shown);
    if (record === null) reasons.push("source-missing");
    else if (verdictValid && record.verdict !== verdict) reasons.push("verdict-mismatch");
  }
  result.reasons = reasons;
  if (reasons.length > 0 || record === null) {
    result.result = "stale";
    return { result, current: null };
  }
  result.result = "current";
  const positive =
    POSITIVE.has(verdict ?? "") || (verdict === "NEEDS ATTENTION" && record.kind === "review" && record.pendingDecisions === 0);
  return { result, current: positive };
}

/**
 * Whether `file` is a regular file inside `base` once symlinks are resolved. A record
 * outside its base counts as missing, so `verified_source` can't make status read, or
 * report on, any other file on the machine.
 */
function fileInside(base: string, file: string): boolean {
  if (!isFile(file)) return false;
  try {
    const relative = path.relative(fs.realpathSync(base), fs.realpathSync(file));
    return relative !== "" && relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
  } catch {
    return false;
  }
}

function selectRecord(input: ChangeInput, source: string, shown: (file: string) => string): SourceRecord | null {
  if (source.startsWith("review:")) {
    const relative = source.slice("review:".length).trim();
    if (path.isAbsolute(relative)) return null;
    for (const base of [input.repoRoot, input.folder]) {
      const candidate = path.resolve(base, relative);
      if (fileInside(base, candidate)) return reviewRecord(candidate, shownPath(input, candidate, shown));
    }
    return null;
  }
  const run = BigInt(source.slice("factory-log:run-".length));
  const log = path.join(input.folder, "factory-log.md");
  return fileInside(input.folder, log) ? factoryRecord(log, shown(log), run) : null;
}

/** A record's name in messages: relative to the context root when inside it, else as resolved. */
function shownPath(input: ChangeInput, file: string, shown: (file: string) => string): string {
  const relative = path.relative(input.root, file);
  return relative.startsWith("..") || path.isAbsolute(relative) ? file : shown(file);
}

/** Every active change of one context root (a flat root, or one app), sorted by folder. */
export function changesOf(contextRoot: string, shown: (file: string) => string): string[] {
  const changes = path.join(contextRoot, "changes");
  if (!isDir(changes)) return [];
  return listFolder(changes, shown(changes))
    .map((name) => path.join(changes, name))
    .filter((folder) => isFile(path.join(folder, "change.md")))
    .sort(byteOrder);
}
