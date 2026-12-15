// The tracing check: skills/sdd-shape/references/requirement-tracing.md, format version 1.
// It reports every requirement with no coverage and every ID that no longer matches the
// PRD or the roadmap. When this code and the contract disagree, the contract wins.
//
// node: builtins are imported as namespaces (see output.ts).
import * as path from "node:path";
import {
  ID_EXACT,
  type Keys,
  findIds,
  firstTable,
  isDate,
  isDir,
  isFile,
  listFolder as list,
  parseKeys,
  plainCell,
  readText,
  section,
  splitFrontmatter,
  visibleLines,
} from "../read.ts";
import { MARKER, byteOrder } from "../roots.ts";
import { type CheckResult, Findings, type ResolvedRoot, type Severity } from "./result.ts";

/** Every tracing code with its severity, exactly as the contract's Results table lists it. */
export const TRACING_CODES: Readonly<Record<string, string>> = {
  "opt-in-invalid": "error",
  "id-duplicate": "error",
  "id-malformed": "error",
  "roadmap-gap": "error",
  "id-unknown": "error",
  "requirements-missing": "error",
  "project-invalid": "error",
  "waiver-malformed": "error",
  "waiver-unknown": "error",
  "waiver-duplicate": "error",
  "change-gap": "error or warning",
  "plan-gap": "error or warning",
  "priority-missing": "warning",
  "roadmap-outdated": "warning",
  "change-extra": "warning",
  "plan-extra": "warning",
  "code-block-unclosed": "warning",
  "folder-untraced": "info",
  "version-unsupported": "info",
  "project-untraced": "info",
  "project-no-roadmap": "info",
  "item-not-started": "info",
  "change-exempt": "info",
  "change-not-planned": "info",
  "change-no-behaviour": "info",
  "requirement-waived": "info",
  "requirement-checked": "info",
};

/** The tracing state of a root, beside its CheckResult. */
export interface TracingResult extends CheckResult {
  /** The format version the marker names, when it is a whole number; else null. */
  version: number | null;
  /** `tracing_since` when it is a valid date; else null. */
  since: string | null;
}


const FR_LINE = /^- (FR-[0-9]{3}): ([^\n]*)/;
const US_LINE = /^### (US-[0-9]{2}): /;
// A line that looks like a definition: a list item or heading that starts with an ID,
// or any other line that starts with an ID and a colon.
const LIKE_DEFINITION =
  /^\s*(?<marker>(?:[-*+]|[0-9]+[.)]|#+)\s+)?[`*_]*(?:\[[^\]]*\][`*_\s]*)*(?:\[[`*_]*)?(?<id>(?:FR|US)-[0-9][A-Za-z0-9]*)[`*_\]]*(?<colon>:)?/;
// The last `Priority:` on the line counts, even when its value is unknown.
const PRIORITY = /Priority:(?![^\n]*Priority:) (?:([Mm]ust-have)|[Nn]ice-to-have)(?![\p{L}\p{N}_-])/u;
// A list item under `## Waivers`: a bullet or a number, after any indentation.
const LIST_ITEM = /^\s*(?:[-*+]|[0-9]+[.)])(?:\s|$)/;
// A waiver record: `- <ID>: waived|checked by <name> on <YYYY-MM-DD>: <reason>`.
const WAIVER =
  /^- (FR-[0-9]{3}|US-[0-9]{2}): (waived|checked) by (\S(?:[^\n]*?\S)?) on ([0-9]{4}-[0-9]{2}-[0-9]{2}): (\S[^\n]*)$/;

// --- Definitions ------------------------------------------------------------

/** The requirements that a PRD, or a change with its own, defines. */
class Definitions {
  /** ID -> must-have, in document order. */
  readonly mustHave = new Map<string, boolean>();
  readonly duplicates = new Set<string>();
  readonly malformed = new Set<string>();
  readonly withoutPriority = new Set<string>();
  hasFr = false;

  constructor(lines: readonly string[], withStories: boolean) {
    const references = new Set<string>(); // malformed unless the ID is defined
    for (const line of lines) {
      const fr = FR_LINE.exec(line);
      const us = withStories ? US_LINE.exec(line) : null;
      if (fr === null && us === null) {
        const like = LIKE_DEFINITION.exec(line);
        if (like !== null && (like.groups?.marker !== undefined || like.groups?.colon !== undefined)) {
          (line.includes("Priority:") ? this.malformed : references).add(like.groups?.id ?? "");
        }
        continue;
      }
      const id = (fr ?? us)?.[1] ?? "";
      if (this.mustHave.has(id)) {
        this.duplicates.add(id);
        continue;
      }
      const priority = fr === null ? null : PRIORITY.exec(fr[2] ?? "");
      this.mustHave.set(id, us !== null || priority === null || priority[1] !== undefined);
      if (fr !== null) {
        this.hasFr = true;
        if (priority === null) this.withoutPriority.add(id);
      }
    }
    for (const id of references) if (!this.mustHave.has(id)) this.malformed.add(id);
  }

  severity(id: string): Severity {
    return this.mustHave.get(id) === true ? "error" : "warning";
  }
}

// --- Projects ---------------------------------------------------------------

export interface Prd {
  file: string;
  version: bigint;
}

/** The current PRD of a folder: the highest `prd-vN.md`, else `prd.md`. */
export function currentPrd(folder: string, shown: string): Prd | null {
  if (!isDir(folder)) return null;
  let best: { version: bigint; name: string } | null = null;
  for (const name of list(folder, shown)) {
    const match = /^prd-v([0-9]+)\.md$/.exec(name);
    if (match === null || !isFile(path.join(folder, name))) continue;
    const version = BigInt(match[1] ?? "0");
    if (best === null || version > best.version || (version === best.version && byteOrder(name, best.name) > 0)) {
      best = { version, name };
    }
  }
  if (best !== null) return { file: path.join(folder, best.name), version: best.version };
  const prd = path.join(folder, "prd.md");
  return isFile(prd) ? { file: prd, version: 1n } : null;
}

interface Item {
  id: string;
  changeId: string;
  status: string;
  refs: Set<string>;
}

/** Rows of the first table under `## At a glance`, with the IDs in `PRD refs`. */
function roadmapItems(lines: readonly string[]): Item[] {
  const table = firstTable(section(lines, "## At a glance"));
  if (table === null) return [];
  const names = new Set(table.names);
  if (!["ID", "Change ID", "PRD refs", "Status"].every((name) => names.has(name))) return [];
  return table.rows.map((cells) => {
    // A repeated column name: the last one counts.
    const cell = (name: string): string => {
      let value = "";
      table.names.forEach((columnName, index) => {
        if (columnName === name) value = cells[index] ?? "";
      });
      return value;
    };
    return {
      id: plainCell(cell("ID")),
      changeId: plainCell(cell("Change ID")),
      status: plainCell(cell("Status")),
      refs: findIds(cell("PRD refs")),
    };
  });
}

class Project {
  readonly slug: string;
  readonly prd: string;
  readonly version: bigint;
  readonly prdUnclosedAt: number | null;
  readonly defs: Definitions;
  readonly traced: boolean;
  readonly roadmap: string;
  readonly hasRoadmap: boolean;
  readonly prdVersion: string | null = null;
  readonly items: Item[] = [];
  readonly roadmapUnclosedAt: number | null = null;

  constructor(folder: string, prd: Prd, shown: (file: string) => string) {
    this.slug = path.basename(folder);
    this.prd = prd.file;
    this.version = prd.version;
    const document = splitFrontmatter(readText(prd.file, shown(prd.file)));
    const visible = visibleLines(document.body);
    this.prdUnclosedAt = bodyLine(document.bodyLine, visible.unclosedAt);
    this.defs = new Definitions(visible.lines, true);
    this.traced = this.defs.hasFr;
    this.roadmap = path.join(folder, "roadmap.md");
    this.hasRoadmap = isFile(this.roadmap);
    if (this.hasRoadmap) {
      const roadmap = splitFrontmatter(readText(this.roadmap, shown(this.roadmap)));
      this.prdVersion = roadmap.keys.get("prd_version") ?? null;
      const lines = visibleLines(roadmap.body);
      this.roadmapUnclosedAt = bodyLine(roadmap.bodyLine, lines.unclosedAt);
      this.items = roadmapItems(lines.lines);
    }
  }

  hasChange(changeId: string): boolean {
    return this.items.some((item) => item.changeId === changeId);
  }
}

function bodyLine(offset: number, line: number | null): number | null {
  return line === null ? null : offset + line;
}

class Change {
  readonly id: string;
  readonly folder: string;
  readonly file: string;
  readonly keys: Keys;
  readonly body: string;
  readonly unclosedAt: number | null;
  readonly slug: string | null;
  readonly inRoadmaps: Project[];
  /** The project the change belongs to; null when that is not settled. */
  readonly project: Project | null;

  constructor(folder: string, projects: Map<string, Project>, shown: (file: string) => string) {
    this.id = path.basename(folder);
    this.folder = folder;
    this.file = path.join(folder, "change.md");
    const document = splitFrontmatter(readText(this.file, shown(this.file)));
    this.keys = document.keys;
    this.body = document.body;
    this.unclosedAt = bodyLine(document.bodyLine, visibleLines(document.body).unclosedAt);
    this.slug = this.keys.get("project_slug") ?? null;

    // Which project the change belongs to.
    this.inRoadmaps = [...projects.values()].filter((project) => project.hasChange(this.id));
    const named = this.slug === null ? undefined : projects.get(this.slug);
    if (named !== undefined && named.traced && !this.inRoadmaps.some((project) => project.traced)) {
      this.project = named;
    } else if (this.inRoadmaps.length === 1) {
      this.project = this.inRoadmaps[0] ?? null;
    } else if (this.inRoadmaps.length > 1) {
      this.project = this.inRoadmaps.find((project) => project.slug === this.slug) ?? null;
    } else {
      this.project = named ?? null;
    }
  }

  isUntraced(): boolean {
    const candidates = this.project !== null ? [this.project] : this.inRoadmaps;
    return candidates.length > 0 && !candidates.some((project) => project.traced);
  }

  hasValidProject(projects: Map<string, Project>, fromPrd: boolean): boolean {
    if (this.inRoadmaps.some((project) => project.traced)) {
      return this.inRoadmaps.some((project) => project.slug === this.slug);
    }
    return this.slug !== null ? projects.has(this.slug) : !fromPrd;
  }
}

// --- The check ----------------------------------------------------------------

const COUNT_NAMES = [
  "projects_traced",
  "projects_untraced",
  "roadmaps",
  "changes_checked",
  "changes_skipped",
  "changes_exempt",
  "plans",
] as const;

class Check {
  readonly findings = new Findings("tracing", TRACING_CODES);
  readonly counts: Record<string, number> = Object.fromEntries(COUNT_NAMES.map((name) => [name, 0]));
  anythingChecked = false;
  since = "";
  private readonly folder: string;

  constructor(folder: string) {
    this.folder = folder;
  }

  /** A path relative to the context root, with `/` separators. */
  readonly name = (file: string): string => path.relative(this.folder, file).split(path.sep).join("/");

  report(severity: Severity, code: string, file: string, id: string | null, message: string, line?: number | null): void {
    this.findings.add(severity, code, this.name(file), id, message, line ?? undefined);
  }

  checkRoot(root: string): void {
    const foundation = path.join(root, "foundation");
    const loose = currentPrd(foundation, this.name(foundation));
    if (loose !== null) {
      this.report("info", "project-untraced", loose.file, null, "This PRD is directly in foundation/, so it belongs to no project and is not traced.");
    }

    const projects = new Map<string, Project>();
    if (isDir(foundation)) {
      for (const name of list(foundation, this.name(foundation))) {
        const folder = path.join(foundation, name);
        const prd = currentPrd(folder, this.name(folder));
        if (prd !== null && name !== "archive") projects.set(name, new Project(folder, prd, this.name));
      }
    }

    const changes: Change[] = [];
    const changesFolder = path.join(root, "changes");
    if (isDir(changesFolder)) {
      for (const name of list(changesFolder, this.name(changesFolder))) {
        const folder = path.join(changesFolder, name);
        if (isFile(path.join(folder, "change.md"))) changes.push(new Change(folder, projects, this.name));
      }
    }

    for (const project of projects.values()) this.checkProject(project, changes);
    for (const change of changes) this.checkChange(change, projects);
  }

  checkDefinitions(defs: Definitions, file: string): void {
    for (const id of defs.duplicates) {
      this.report("error", "id-duplicate", file, id, `${id} is defined more than once in this file; the first definition counts.`);
    }
    this.checkFormat(defs, file);
    for (const id of defs.withoutPriority) {
      this.report("warning", "priority-missing", file, id, `${id} has no valid priority, so it counts as a must-have.`);
    }
  }

  checkFormat(defs: Definitions, file: string): void {
    for (const id of defs.malformed) {
      this.report("error", "id-malformed", file, id, `A line looks like a definition of ${id} but doesn't have the exact format, so it defines nothing.`);
    }
  }

  unclosed(file: string, line: number | null): void {
    if (line === null) return;
    this.report("warning", "code-block-unclosed", file, null, `The code block that starts on line ${line} is never closed, so the rest of the file is not read.`, line);
  }

  checkProject(project: Project, changes: Change[]): void {
    this.unclosed(project.prd, project.prdUnclosedAt);
    if (!project.traced) {
      this.counts.projects_untraced = (this.counts.projects_untraced ?? 0) + 1;
      this.report("info", "project-untraced", project.prd, null, `Project ${project.slug} is not traced: its current PRD has no FR line.`);
      this.checkFormat(project.defs, project.prd);
      return;
    }
    this.counts.projects_traced = (this.counts.projects_traced ?? 0) + 1;
    this.anythingChecked = true;
    this.checkDefinitions(project.defs, project.prd);
    if (!project.hasRoadmap) {
      this.report("info", "project-no-roadmap", project.prd, null, `Project ${project.slug} has no roadmap.md yet, so roadmap coverage is not checked.`);
      return;
    }
    this.counts.roadmaps = (this.counts.roadmaps ?? 0) + 1;
    this.unclosed(project.roadmap, project.roadmapUnclosedAt);

    if (project.prdVersion !== project.version.toString()) {
      this.report(
        "warning",
        "roadmap-outdated",
        project.roadmap,
        null,
        `The roadmap's prd_version is ${project.prdVersion ?? "missing"}, but the current PRD is version ${project.version}.`,
      );
    }
    const planned = new Set<string>();
    for (const item of project.items) {
      for (const id of item.refs) planned.add(id);
      if (item.status === "done") continue;
      for (const id of item.refs) {
        if (!project.defs.mustHave.has(id)) {
          this.report("error", "id-unknown", project.roadmap, id, `Roadmap item ${item.id} names ${id}, which the current PRD does not define.`);
        }
      }
      const started = changes.some(
        (change) => change.id === item.changeId && (change.project === project || change.project === null),
      );
      if (!started) {
        this.report("info", "item-not-started", project.roadmap, item.id, `Roadmap item ${item.id} has no active change yet.`);
      }
    }
    for (const [id, mustHave] of project.defs.mustHave) {
      if (mustHave && !planned.has(id)) {
        this.report("error", "roadmap-gap", project.roadmap, id, `Must-have ${id} is in no roadmap item.`);
      }
    }
  }

  checkChange(change: Change, projects: Map<string, Project>): void {
    const { file, keys, project } = change;
    const form = keys.get("requirements") ?? null;

    // Order of checks. Step 1, no change.md, is handled in checkRoot.
    if (change.isUntraced() && form !== "own") {
      this.counts.changes_skipped = (this.counts.changes_skipped ?? 0) + 1;
      return;
    }
    this.unclosed(file, change.unclosedAt);
    if (form === null) {
      const created = keys.get("created") ?? null;
      if (isDate(created) && created <= this.since) {
        this.counts.changes_exempt = (this.counts.changes_exempt ?? 0) + 1;
        this.report("info", "change-exempt", file, null, `Change ${change.id} has no requirements key and was created on or before the opt-in date.`);
      } else {
        this.counts.changes_checked = (this.counts.changes_checked ?? 0) + 1;
        this.report("error", "requirements-missing", file, null, `Change ${change.id} has no requirements key.`);
      }
      return;
    }
    this.counts.changes_checked = (this.counts.changes_checked ?? 0) + 1;

    let listed = new Set<string>();
    let own: Definitions | null = null;
    let valid: boolean;
    if (form === "own") {
      own = new Definitions(section(visibleLines(change.body).lines, "## Requirements"), false);
      listed = new Set(own.mustHave.keys());
      valid = listed.size > 0;
    } else if (form === "none") {
      valid = (keys.get("requirements_reason") ?? null) !== null;
    } else {
      const list = /^\[([^\n]*)\]$/.exec(form);
      const entries = list === null ? [] : (list[1] ?? "").split(",").map((entry) => stripQuotes(entry.trim()));
      valid = entries.length > 0 && entries.every((entry) => ID_EXACT.test(entry));
      listed = new Set(entries);
    }
    if (!valid) {
      this.report("error", "requirements-missing", file, null, `The requirements value of change ${change.id} is not a valid form.`);
      return;
    }

    const fromPrd = form !== "own" && form !== "none";
    if (!change.hasValidProject(projects, fromPrd)) {
      this.report("error", "project-invalid", file, null, `project_slug of change ${change.id} is ${change.slug ?? "missing"}, which is not a valid project for it.`);
      return;
    }

    // IDs and coverage
    let defs: Definitions | null = null;
    if (own !== null) {
      this.anythingChecked = true;
      this.checkDefinitions(own, file);
      defs = own;
    } else if (fromPrd) {
      // A valid project for a list of PRD IDs is always a traced project (see hasValidProject).
      if (project === null) throw new Error(`change ${change.id} has a list of IDs but no project`);
      defs = project.defs;
      for (const id of listed) {
        if (!defs.mustHave.has(id)) {
          this.report("error", "id-unknown", file, id, `Change ${change.id} lists ${id}, which the current PRD of ${project.slug} does not define.`);
        }
      }
    } else {
      this.report("info", "change-no-behaviour", file, null, `Change ${change.id} says it has no behaviour to trace: ${keys.get("requirements_reason") ?? ""}`);
    }

    if (project !== null && project.traced && change.inRoadmaps.includes(project)) {
      const refs = new Set<string>();
      for (const item of project.items) if (item.changeId === change.id) for (const id of item.refs) refs.add(id);
      const listedFromPrd = fromPrd ? listed : new Set<string>();
      for (const id of refs) {
        if (project.defs.mustHave.has(id) && !listedFromPrd.has(id)) {
          this.report(project.defs.severity(id), "change-gap", file, id, `The roadmap item of change ${change.id} has ${id}, which the change does not list.`);
        }
      }
      for (const id of listedFromPrd) {
        if (project.defs.mustHave.has(id) && !refs.has(id)) {
          this.report("warning", "change-extra", file, id, `Change ${change.id} lists ${id}, which its roadmap item does not have.`);
        }
      }
    }

    const waived = this.checkWaivers(change, listed);

    const plan = path.join(change.folder, "plan.md");
    if (!isFile(plan)) {
      if (listed.size > 0) {
        this.report("info", "change-not-planned", file, null, `Change ${change.id} lists requirements but has no plan.md yet.`);
      }
      return;
    }
    this.counts.plans = (this.counts.plans ?? 0) + 1;
    const { covered, unclosedAt } = coveredIds(plan, this.name(plan));
    this.unclosed(plan, unclosedAt);
    for (const id of listed) {
      if (!covered.has(id) && defs !== null && defs.mustHave.has(id)) {
        const severity = waived.has(id) ? "warning" : defs.severity(id);
        const note = waived.has(id) ? " A person waived it in change.md." : "";
        this.report(severity, "plan-gap", plan, id, `No phase of the plan covers ${id}.${note}`);
      }
    }
    for (const id of covered) {
      if (!listed.has(id)) {
        this.report("warning", "plan-extra", plan, id, `A phase covers ${id}, which change ${change.id} does not list.`);
      }
    }
  }

  /**
   * The records under `## Waivers` in change.md, for a change at step 6. Reports each
   * malformed, unknown or duplicate record, and each valid one as info. Returns the IDs
   * with a valid `waived` record.
   */
  checkWaivers(change: Change, listed: ReadonlySet<string>): Set<string> {
    const records = new Map<string, string[]>(); // listed ID -> kinds, in document order
    for (const line of section(visibleLines(change.body).lines, "## Waivers")) {
      if (!LIST_ITEM.test(line)) continue;
      const record = WAIVER.exec(line);
      if (record === null || !isDate(record[4])) {
        const written = LIKE_DEFINITION.exec(line)?.groups?.id ?? null;
        this.report("error", "waiver-malformed", change.file, written, `A list item under ## Waivers is not a record in the format "- <ID>: waived|checked by <name> on <YYYY-MM-DD>: <reason>".`);
        continue;
      }
      const id = record[1] ?? "";
      if (!listed.has(id)) {
        this.report("error", "waiver-unknown", change.file, id, `A record under ## Waivers names ${id}, which change ${change.id} does not list.`);
        continue;
      }
      records.set(id, [...(records.get(id) ?? []), record[2] ?? ""]);
    }
    const waived = new Set<string>();
    for (const [id, kinds] of records) {
      if (kinds.length > 1) {
        this.report("error", "waiver-duplicate", change.file, id, `${id} has ${kinds.length} records under ## Waivers, so none of them counts.`);
      } else if (kinds[0] === "waived") {
        waived.add(id);
        this.report("info", "requirement-waived", change.file, id, `A person waived ${id}.`);
      } else {
        this.report("info", "requirement-checked", change.file, id, `A person checked ${id} by hand.`);
      }
    }
    return waived;
  }
}

function stripQuotes(text: string): string {
  return text.replace(/^["']+|["']+$/g, "");
}

/** IDs on the `**Covers**:` lines between a phase heading and its first `###`. */
function coveredIds(plan: string, shown: string): { covered: Set<string>; unclosedAt: number | null } {
  const document = splitFrontmatter(readText(plan, shown));
  const visible = visibleLines(document.body);
  const covered = new Set<string>();
  let inPhaseHeader = false;
  for (const line of visible.lines) {
    if (/^###? /.test(line)) {
      inPhaseHeader = /^## Phase [0-9]+: /.test(line);
    } else if (inPhaseHeader && line.startsWith("**Covers**:")) {
      for (const id of findIds(line)) covered.add(id);
    }
  }
  return { covered, unclosedAt: bodyLine(document.bodyLine, visible.unclosedAt) };
}

/** Runs the tracing check on one context root. Throws Unreadable when a file can't be read. */
export function checkTracing(root: ResolvedRoot): TracingResult {
  const check = new Check(root.absolute);
  const marker = path.join(root.absolute, MARKER);
  const keys = parseKeys(readText(marker, MARKER).split("\n"));
  const value = keys.get("tracing") ?? null;
  const since = keys.get("tracing_since") ?? null;
  let version: number | null = null;
  if (value === null) {
    check.report("info", "folder-untraced", marker, null, "This folder has not opted in to requirement tracing.");
  } else if (!/^0*[1-9][0-9]*$/.test(value)) {
    check.report("error", "opt-in-invalid", marker, null, `tracing is ${JSON.stringify(value)}, which is not a format version.`);
  } else if (value.replace(/^0+/, "") !== "1") {
    version = Number(value.replace(/^0+/, ""));
    check.report("info", "version-unsupported", marker, null, `This folder uses tracing format version ${value.replace(/^0+/, "")}, which this version of specbound does not know.`);
  } else if (!isDate(since)) {
    version = 1;
    check.report("error", "opt-in-invalid", marker, null, `tracing_since is ${since === null ? "missing" : JSON.stringify(since)}, which is not a valid YYYY-MM-DD date.`);
  } else {
    version = 1;
    check.since = since;
    const contextRoots = root.layout === "flat" ? [root.absolute] : root.apps.map((app) => path.join(root.absolute, app));
    for (const contextRoot of contextRoots) check.checkRoot(contextRoot);
  }

  const result = check.findings.hasError() ? "fail" : check.anythingChecked ? "pass" : "not-checked";
  return {
    result,
    findings: check.findings.sorted(),
    counts: check.counts,
    version,
    since: version === 1 && isDate(since) ? since : null,
  };
}
