// The structure check: skills/sdd-shape/references/context-format.md. It reports every
// file of a context folder that doesn't have the shape the sdd-* skills write and read.
// An error is a value a named skill stops on or misreads; a warning is any other
// difference. When this code and the contract disagree, the contract wins.
//
// node: builtins are imported as namespaces (see output.ts).
import * as path from "node:path";
import {
  type Keys,
  firstTable,
  isDate,
  isDir,
  isFile,
  listFolder,
  parseKeys,
  plainCell,
  readText,
  section,
  splitFrontmatter,
  visibleLines,
} from "../read.ts";
import { MARKER } from "../roots.ts";
import { type CheckResult, Findings, type ResolvedRoot, type Severity } from "./result.ts";
import { currentPrd } from "./tracing.ts";

/** Every structure code with its severity, exactly as the contract's tables list it. */
export const STRUCTURE_CODES: Readonly<Record<string, string>> = {
  // change.md
  "change-id-invalid": "error",
  "status-invalid": "error",
  "created-invalid": "error",
  "status-archived-active": "error",
  "field-missing": "warning",
  "date-invalid": "warning",
  "app-mismatch": "warning",
  "verification-incomplete": "warning",
  "progress-drift": "warning",
  // plan.md
  "plan-no-phases": "error",
  "phase-duplicate": "error",
  "depends-invalid": "error",
  "progress-missing": "error",
  "progress-mismatch": "error",
  "step-malformed": "error",
  "progress-name-differs": "warning",
  "checkbox-outside-progress": "warning",
  // roadmap.md
  "roadmap-table-missing": "error",
  "item-duplicate": "error",
  "prerequisite-unknown": "error",
  "prerequisite-cycle": "error",
  "item-id-invalid": "warning",
  "item-status-invalid": "warning",
  // roadmap.md and the PRD
  "frontmatter-invalid": "warning",
  "section-order": "warning",
  // the PRD
  "prd-version-mismatch": "warning",
  // .sdd.yml
  "marker-layout-invalid": "warning",
  "marker-audience": "warning",
  "marker-key-unknown": "warning",
};

const MARKER_KEYS: ReadonlySet<string> = new Set(["layout", "tracing", "tracing_since", "audience"]);

const ITEM_ID = /^[FS]-[0-9]{2}$/;
const PREREQUISITE = /(?<![\p{L}\p{N}-])[FS]-[0-9]{2}(?![\p{L}\p{N}-])/gu;
const ITEM_STATUSES: ReadonlySet<string> = new Set(["proposed", "ready", "blocked", "planning", "in-progress", "done"]);
const WHOLE_NUMBER = /^0*[1-9][0-9]*$/;

/** A frontmatter key's rule: required, and when given, its valid values. */
interface KeyRule {
  key: string;
  valid?: (value: string) => boolean;
  /** Checked only when present. */
  optional?: true;
}

const oneOf = (...values: string[]) => (value: string): boolean => values.includes(value);
const wholeNumber = (value: string): boolean => WHOLE_NUMBER.test(value);

const ROADMAP_KEYS: KeyRule[] = [
  { key: "project" },
  { key: "version", valid: wholeNumber },
  { key: "status", valid: oneOf("draft", "active", "locked", "archived") },
  { key: "created", valid: isDate },
  { key: "updated", valid: isDate },
  { key: "prd_version", valid: wholeNumber },
  { key: "main_goal", valid: oneOf("market-feedback", "quality", "low-complexity", "speed", "learn", "other") },
  { key: "top_blocker", valid: oneOf("skills", "capacity", "time", "decisions", "external", "motivation", "none") },
];

/** A wrong PRD `version` is prd-version-mismatch, never also frontmatter-invalid. */
const PRD_KEYS: KeyRule[] = [
  { key: "project" },
  { key: "version" },
  { key: "status", valid: oneOf("draft", "reviewed", "locked") },
  { key: "created", valid: isDate },
  { key: "context_type", valid: oneOf("greenfield", "brownfield") },
  { key: "delivery_mode", valid: oneOf("mvp", "product-feature"), optional: true },
];

const ROADMAP_SECTIONS = [
  "Vision recap",
  "North star",
  "At a glance",
  "Baseline",
  "Foundations",
  "Slices",
  "Backlog Handoff",
  "Open Roadmap Questions",
  "Parked",
  "Done",
];

const PRD_SECTIONS: Readonly<Record<string, string[]>> = {
  greenfield: [
    "Vision & Problem Statement",
    "User & Persona",
    "Success Criteria",
    "User Stories",
    "Functional Requirements",
    "Non-Functional Requirements",
    "Business Logic",
    "Access Control",
    "Non-Goals",
    "Open Questions",
  ],
  brownfield: [
    "Current System Overview",
    "Problem Statement & Motivation",
    "User & Persona",
    "Success Criteria",
    "User Stories",
    "Scope of Change",
    "Constraints & Compatibility",
    "Business Logic Changes",
    "Access Control Changes",
    "Non-Goals",
    "Open Questions",
  ],
};

const STATUSES: ReadonlySet<string> = new Set([
  "new",
  "preparing",
  "planned",
  "plan_reviewed",
  "implementing",
  "implemented",
  "impl_reviewed",
  "archived",
]);
const CHANGE_ID = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const UTC_TIME = /^([0-9]{4}-[0-9]{2}-[0-9]{2})T([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]Z$/;
const VERIFIED_SOURCE = /^(?:review:\S.*|factory-log:run-[0-9]+)$/;
const VERDICTS: ReadonlySet<string> = new Set(["APPROVED", "NEEDS ATTENTION", "REJECTED", "SKIPPED (trivial)", "SKIPPED (declined)"]);
const FINGERPRINT = /^sha256:[0-9a-fA-F]{64}$/;

const PHASE_HEADING = /^## Phase ([0-9]+): (.*)$/;
const PROGRESS_PHASE = /^### Phase ([0-9]+): (.*)$/;
const CHECKBOX = /^\s*[-*+] \[.\]/u;
const NUMBER_AS_WRITTEN = /^\s*[-*+] \[.\] ([0-9]+)\.([0-9]+)(?![0-9])/u;
const STEP = /^- \[([ x])\] ([0-9]+)\.([0-9]+) \S/;

/** A phase or step number without leading zeros, so `01` and `1` are the same phase. */
function number(digits: string): string {
  return digits.replace(/^0+(?=[0-9])/, "");
}

// --- plan.md ----------------------------------------------------------------------

interface Phase {
  number: string;
  name: string;
  /** The phases its `**Depends on**:` lines name. */
  dependsOn: string[];
  hasCheckbox: boolean;
}

interface Step {
  done: boolean;
}

interface Plan {
  phases: Phase[];
  /** How many `## Progress` headings the plan has. */
  progressCount: number;
  /** The `### Phase N:` headings in Progress, in order. */
  progressPhases: { number: string; name: string }[];
  /** Checkbox lines in Progress that are not steps (the number as written, or null), and repeated steps. */
  malformed: (string | null)[];
  steps: Step[];
}

function readPlan(lines: readonly string[]): Plan {
  const plan: Plan = { phases: [], progressCount: 0, progressPhases: [], malformed: [], steps: [] };
  let phase: Phase | null = null;
  let inPhaseHeader = false;
  let inProgress = false;
  let progressPhase: string | null = null;
  const seen = new Set<string>();

  for (const line of lines) {
    if (line.trimEnd() === "## Progress") {
      plan.progressCount += 1;
      inProgress = plan.progressCount === 1;
      phase = null;
      inPhaseHeader = false;
      progressPhase = null;
      continue;
    }
    if (line.startsWith("## ")) {
      inProgress = false;
      // Phases count only before the first `## Progress`.
      const heading = plan.progressCount === 0 ? PHASE_HEADING.exec(line.trimEnd()) : null;
      phase = heading === null ? null : { number: number(heading[1] ?? ""), name: heading[2] ?? "", dependsOn: [], hasCheckbox: false };
      if (phase !== null) plan.phases.push(phase);
      inPhaseHeader = phase !== null;
      continue;
    }

    if (inProgress) {
      if (line.startsWith("### ")) {
        const heading = PROGRESS_PHASE.exec(line.trimEnd());
        progressPhase = heading === null ? null : number(heading[1] ?? "");
        if (heading !== null) plan.progressPhases.push({ number: progressPhase ?? "", name: heading[2] ?? "" });
        continue;
      }
      if (!CHECKBOX.test(line)) continue;
      const written = NUMBER_AS_WRITTEN.exec(line);
      const id = written === null ? null : `${written[1] ?? ""}.${written[2] ?? ""}`;
      const step = STEP.exec(line);
      if (step === null || progressPhase === null || number(step[2] ?? "") !== progressPhase) {
        plan.malformed.push(id);
        continue;
      }
      const key = `${number(step[2] ?? "")}.${number(step[3] ?? "")}`;
      if (seen.has(key)) {
        plan.malformed.push(id);
        continue;
      }
      seen.add(key);
      plan.steps.push({ done: step[1] === "x" });
      continue;
    }

    if (phase === null) continue;
    if (line.startsWith("### ")) inPhaseHeader = false;
    if (inPhaseHeader && line.startsWith("**Depends on**:")) {
      for (const match of line.matchAll(/Phase ([0-9]+)/g)) phase.dependsOn.push(number(match[1] ?? ""));
    }
    if (CHECKBOX.test(line)) phase.hasCheckbox = true;
  }
  return plan;
}

/** Every node on a cycle, including one with an edge to itself (Tarjan's strongly connected components). */
function onCycles(edges: Map<string, Set<string>>): Set<string> {
  const onCycle = new Set<string>();
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  let next = 0;

  const visit = (node: string): void => {
    index.set(node, next);
    low.set(node, next);
    next += 1;
    stack.push(node);
    onStack.add(node);
    for (const target of edges.get(node) ?? []) {
      if (!index.has(target)) {
        visit(target);
        low.set(node, Math.min(low.get(node) ?? 0, low.get(target) ?? 0));
      } else if (onStack.has(target)) {
        low.set(node, Math.min(low.get(node) ?? 0, index.get(target) ?? 0));
      }
    }
    if (low.get(node) !== index.get(node)) return;
    const component: string[] = [];
    for (;;) {
      const member = stack.pop() ?? node;
      onStack.delete(member);
      component.push(member);
      if (member === node) break;
    }
    if (component.length > 1 || edges.get(node)?.has(node) === true) for (const member of component) onCycle.add(member);
  };

  for (const node of edges.keys()) if (!index.has(node)) visit(node);
  return onCycle;
}

// --- The check --------------------------------------------------------------------

class Check {
  readonly findings = new Findings("structure", STRUCTURE_CODES);
  private readonly folder: string;

  constructor(folder: string) {
    this.folder = folder;
  }

  /** A path relative to the context root, with `/` separators. */
  readonly name = (file: string): string => path.relative(this.folder, file).split(path.sep).join("/");

  report(severity: Severity, code: string, file: string, id: string | null, message: string): void {
    this.findings.add(severity, code, this.name(file), id, message);
  }

  checkMarker(file: string): void {
    const keys = parseKeys(readText(file, MARKER).split("\n"));
    const layout = keys.get("layout") ?? null;
    if (layout !== null && layout !== "flat") {
      this.report("warning", "marker-layout-invalid", file, null, `layout is ${JSON.stringify(layout)}; the only layout is flat.`);
    }
    if (keys.has("audience")) {
      this.report("warning", "marker-audience", file, null, "audience belongs in the gitignored .sdd.local.yml, not in .sdd.yml.");
    }
    for (const key of keys.keys()) {
      if (!MARKER_KEYS.has(key)) this.report("warning", "marker-key-unknown", file, key, `${key} is not a .sdd.yml key.`);
    }
  }

  /** One app's CONTEXT_ROOT, or the flat root; `app` is the app's folder name, or null. */
  checkContextRoot(contextRoot: string, app: string | null): void {
    const foundation = path.join(contextRoot, "foundation");
    if (isDir(foundation)) {
      for (const name of listFolder(foundation, this.name(foundation))) {
        const folder = path.join(foundation, name);
        if (name === "archive" || !isDir(folder)) continue;
        const prd = currentPrd(folder, this.name(folder));
        if (prd !== null) this.checkPrd(prd.file, prd.version);
        const roadmap = path.join(folder, "roadmap.md");
        if (isFile(roadmap)) this.checkRoadmap(roadmap);
      }
    }

    const changes = path.join(contextRoot, "changes");
    if (!isDir(changes)) return;
    for (const name of listFolder(changes, this.name(changes))) {
      const folder = path.join(changes, name);
      if (isFile(path.join(folder, "change.md"))) this.checkChange(folder, app);
    }
  }

  checkKeys(file: string, keys: Keys, rules: KeyRule[]): void {
    for (const rule of rules) {
      const value = keys.get(rule.key) ?? null;
      if (value === null) {
        if (rule.optional !== true) this.report("warning", "frontmatter-invalid", file, rule.key, `${rule.key} is missing from the frontmatter.`);
      } else if (rule.valid !== undefined && !rule.valid(value)) {
        this.report("warning", "frontmatter-invalid", file, rule.key, `${rule.key} ${JSON.stringify(value)} is not one of its values.`);
      }
    }
  }

  checkSections(file: string, lines: readonly string[], required: readonly string[]): void {
    const position = new Map<string, number>();
    lines.forEach((line, index) => {
      if (!line.startsWith("## ")) return;
      const heading = line.slice(3).trim();
      if (!position.has(heading)) position.set(heading, index);
    });
    required.forEach((heading, order) => {
      const at = position.get(heading);
      if (at === undefined) {
        this.report("warning", "section-order", file, heading, `The section ## ${heading} is missing.`);
        return;
      }
      const before = required.slice(order + 1).find((later) => (position.get(later) ?? Infinity) < at);
      if (before !== undefined) {
        this.report("warning", "section-order", file, heading, `The section ## ${heading} comes after ## ${before}, which must follow it.`);
      }
    });
  }

  checkPrd(file: string, fileVersion: bigint): void {
    const document = splitFrontmatter(readText(file, this.name(file)));
    const { keys } = document;
    this.checkKeys(file, keys, PRD_KEYS);
    const version = keys.get("version") ?? null;
    if (version !== null && !(WHOLE_NUMBER.test(version) && BigInt(version) === fileVersion)) {
      this.report("warning", "prd-version-mismatch", file, null, `version is ${JSON.stringify(version)}, but the file name says ${fileVersion}.`);
    }
    const sections = PRD_SECTIONS[keys.get("context_type") ?? ""];
    if (sections !== undefined) this.checkSections(file, visibleLines(document.body).lines, sections);
  }

  checkRoadmap(file: string): void {
    const document = splitFrontmatter(readText(file, this.name(file)));
    this.checkKeys(file, document.keys, ROADMAP_KEYS);
    const lines = visibleLines(document.body).lines;
    this.checkSections(file, lines, ROADMAP_SECTIONS);

    const table = firstTable(section(lines, "## At a glance"));
    const columns = ["ID", "Change ID", "Prerequisites", "Status"];
    if (table === null || !columns.every((name) => table.names.includes(name))) {
      const missing = table === null ? "no table under ## At a glance" : `no ${columns.filter((name) => !table.names.includes(name)).join(", ")} column`;
      this.report("error", "roadmap-table-missing", file, null, `The roadmap has ${missing}, so skills can't read its items.`);
      return;
    }
    // A repeated column name: the last one counts, as in the tracing check.
    const cell = (cells: string[], name: string): string => cells[table.names.lastIndexOf(name)] ?? "";

    const edges = new Map<string, Set<string>>();
    const seen = new Set<string>();
    const rows = table.rows.map((cells) => ({
      id: plainCell(cell(cells, "ID")),
      status: plainCell(cell(cells, "Status")),
      prerequisites: cell(cells, "Prerequisites").match(PREREQUISITE) ?? [],
    }));
    for (const row of rows) {
      const id = row.id === "" ? null : row.id;
      if (id !== null && seen.has(id)) this.report("error", "item-duplicate", file, id, `Two rows have the ID ${id}.`);
      if (id !== null) seen.add(id);
      if (id === null || !ITEM_ID.test(id)) {
        this.report("warning", "item-id-invalid", file, id, id === null ? "A row has no ID." : `${id} is not F-NN or S-NN.`);
      }
      if (!ITEM_STATUSES.has(row.status)) {
        this.report("warning", "item-status-invalid", file, id, `${id ?? "A row"} has the status ${JSON.stringify(row.status)}, which is not an item status.`);
      }
    }
    for (const row of rows) {
      if (row.id === "") continue;
      const targets = edges.get(row.id) ?? new Set<string>();
      edges.set(row.id, targets);
      for (const prerequisite of row.prerequisites) {
        if (seen.has(prerequisite)) {
          targets.add(prerequisite);
        } else {
          this.report("error", "prerequisite-unknown", file, prerequisite, `${row.id} needs ${prerequisite}, which is not an item of this roadmap.`);
        }
      }
    }
    for (const id of onCycles(edges)) {
      this.report("error", "prerequisite-cycle", file, id, `${id} is on a prerequisite cycle, so it can never start.`);
    }
  }

  checkChange(folder: string, app: string | null): void {
    const id = path.basename(folder);
    const file = path.join(folder, "change.md");
    const keys = splitFrontmatter(readText(file, this.name(file))).keys;
    const value = (key: string): string | null => {
      const found = keys.get(key) ?? null;
      return found === null || found.trim() === "" ? null : found;
    };

    const changeId = value("change_id");
    if (changeId === null) {
      this.report("error", "change-id-invalid", file, null, "change_id is missing.");
    } else if (!CHANGE_ID.test(changeId)) {
      this.report("error", "change-id-invalid", file, null, `change_id ${JSON.stringify(changeId)} is not kebab-case.`);
    } else if (changeId !== id) {
      this.report("error", "change-id-invalid", file, null, `change_id is ${changeId}, but the folder is ${id}.`);
    }

    const status = value("status");
    if (status === "archived") {
      this.report("error", "status-archived-active", file, null, "status is archived, but the folder is still in changes/. /sdd-archive stops on it.");
    } else if (status === null || !STATUSES.has(status)) {
      this.report("error", "status-invalid", file, null, status === null ? "status is missing." : `status ${JSON.stringify(status)} is not a change status.`);
    }

    const created = value("created");
    if (!isDate(created)) {
      this.report("error", "created-invalid", file, null, created === null ? "created is missing." : `created ${JSON.stringify(created)} is not a valid YYYY-MM-DD date.`);
    }

    for (const key of ["title", "updated", "archived_at"]) {
      if (value(key) === null) this.report("warning", "field-missing", file, key, `${key} is missing.`);
    }
    for (const key of ["updated", "verified_at"]) {
      const date = value(key);
      if (date !== null && !isDate(date)) {
        this.report("warning", "date-invalid", file, key, `${key} ${JSON.stringify(date)} is not a valid YYYY-MM-DD date.`);
      }
    }
    const archivedAt = value("archived_at");
    if (archivedAt !== null && archivedAt !== "null" && !isUtcTime(archivedAt)) {
      this.report("warning", "date-invalid", file, "archived_at", `archived_at ${JSON.stringify(archivedAt)} is neither null nor a UTC time such as 2026-12-14T10:00:00Z.`);
    }

    const appKey = value("app");
    if (app === null && appKey !== null) {
      this.report("warning", "app-mismatch", file, null, `app is ${appKey}, but this is a flat folder, which has no apps.`);
    } else if (app !== null && appKey !== app) {
      this.report("warning", "app-mismatch", file, null, appKey === null ? `app is missing; the change is in the app folder ${app}.` : `app is ${appKey}, but the change is in the app folder ${app}.`);
    }

    if (status === "impl_reviewed" && !isVerified(keys)) {
      this.report("warning", "verification-incomplete", file, null, "status is impl_reviewed, but the four verified_* fields are not all there in their formats, so the review counts as stale.");
    }

    const planFile = path.join(folder, "plan.md");
    if (isFile(planFile)) this.checkPlan(planFile, status, file);
  }

  checkPlan(file: string, status: string | null, changeFile: string): void {
    const document = splitFrontmatter(readText(file, this.name(file)));
    const plan = readPlan(visibleLines(document.body).lines);

    if (plan.phases.length === 0) {
      this.report("error", "plan-no-phases", file, null, "The plan has no `## Phase N: <name>` heading.");
    }

    const numbers = plan.phases.map((phase) => phase.number);
    const known = new Set(numbers);
    for (const phaseNumber of known) {
      if (numbers.filter((other) => other === phaseNumber).length > 1) {
        this.report("error", "phase-duplicate", file, `Phase ${phaseNumber}`, `Phase ${phaseNumber} is used for more than one phase.`);
      }
    }

    const edges = new Map<string, Set<string>>();
    for (const phaseNumber of known) edges.set(phaseNumber, new Set());
    for (const phase of plan.phases) {
      const missing = [...new Set(phase.dependsOn.filter((target) => !known.has(target)))];
      if (missing.length > 0) {
        const names = missing.map((target) => `Phase ${target}`).join(", ");
        this.report("error", "depends-invalid", file, `Phase ${phase.number}`, `Phase ${phase.number} depends on ${names}, which this plan does not have.`);
      }
      for (const target of phase.dependsOn) if (known.has(target)) edges.get(phase.number)?.add(target);
    }
    for (const phaseNumber of onCycles(edges)) {
      this.report("error", "depends-invalid", file, `Phase ${phaseNumber}`, `Phase ${phaseNumber} is on a dependency cycle.`);
    }

    for (const phase of plan.phases) {
      if (phase.hasCheckbox) {
        this.report("warning", "checkbox-outside-progress", file, `Phase ${phase.number}`, `Phase ${phase.number} has a checkbox line; checkboxes belong only in ## Progress.`);
      }
    }

    if (plan.progressCount !== 1) {
      this.report("error", "progress-missing", file, null, plan.progressCount === 0 ? "The plan has no ## Progress section." : `The plan has ${plan.progressCount} ## Progress sections.`);
      return;
    }

    const progressNumbers = plan.progressPhases.map((phase) => phase.number);
    if (progressNumbers.join(",") !== numbers.join(",")) {
      const shown = (list: string[]): string => (list.length === 0 ? "none" : list.join(", "));
      this.report("error", "progress-mismatch", file, null, `Progress has the phases ${shown(progressNumbers)}, but the plan has ${shown(numbers)}.`);
    } else {
      plan.progressPhases.forEach((progressPhase, position) => {
        const phase = plan.phases[position];
        if (phase !== undefined && progressPhase.name.trimEnd() !== phase.name.trimEnd()) {
          this.report("warning", "progress-name-differs", file, `Phase ${phase.number}`, `Progress calls Phase ${phase.number} "${progressPhase.name.trimEnd()}", but the plan calls it "${phase.name.trimEnd()}".`);
        }
      });
    }

    for (const id of plan.malformed) {
      this.report("error", "step-malformed", file, id, `A checkbox line in Progress${id === null ? "" : ` (${id})`} is not a step \`- [ ] N.M <title>\` under its own phase, or repeats a step's number.`);
    }

    const done = plan.steps.filter((step) => step.done).length;
    if (plan.steps.length === 0) return;
    if (status === "implementing" && done === 0) {
      this.report("warning", "progress-drift", changeFile, null, "status is implementing, but no step of the plan's Progress is done.");
    } else if (status === "implementing" && done === plan.steps.length) {
      this.report("warning", "progress-drift", changeFile, null, "status is implementing, but every step of the plan's Progress is done; it should be implemented.");
    } else if (status === "planned" && done > 0) {
      this.report("warning", "progress-drift", changeFile, null, "status is planned, but a step of the plan's Progress is done; it should be implementing.");
    }
  }
}

function isUtcTime(value: string): boolean {
  const match = UTC_TIME.exec(value);
  return match !== null && isDate(match[1]);
}

function isVerified(keys: Keys): boolean {
  const source = keys.get("verified_source") ?? null;
  const verdict = keys.get("verified_verdict") ?? null;
  const fingerprint = keys.get("verified_fingerprint") ?? null;
  return (
    source !== null &&
    VERIFIED_SOURCE.test(source) &&
    verdict !== null &&
    VERDICTS.has(verdict) &&
    fingerprint !== null &&
    FINGERPRINT.test(fingerprint) &&
    isDate(keys.get("verified_at"))
  );
}

/** Runs the structure check on one context root. Throws Unreadable when a file can't be read. */
export function checkStructure(root: ResolvedRoot): CheckResult {
  const check = new Check(root.absolute);
  check.checkMarker(path.join(root.absolute, MARKER));
  if (root.layout === "flat") {
    check.checkContextRoot(root.absolute, null);
  } else {
    for (const app of root.apps) check.checkContextRoot(path.join(root.absolute, app), app);
  }
  return { result: check.findings.hasError() ? "fail" : "pass", findings: check.findings.sorted(), counts: {} };
}
