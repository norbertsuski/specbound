// Loads and validates agent-check scenarios. The contract is fixtures/scenarios/README.md.
//
// Validation is strict on purpose: an unknown key, check type or regex flag is an error,
// so a typo can never quietly weaken a check. Every problem found is reported at once.
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

export const SCENARIO_SCHEMA_VERSION = 1;
export const SCENARIO_FILE = "scenario.json";
export const WORKSPACE_DIR = "workspace";
export const MAX_RUNS = 50;
/** One hour. Node timers overflow past about 24.8 days, and no read-only check needs more. */
export const MAX_TIMEOUT_SECONDS = 3600;

const ID_PATTERN = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
// "g" and "y" make RegExp.test stateful, so they are not allowed.
const REGEX_FLAGS = /^[imsu]*$/;

export type Expect = "match" | "no-match";

export type Check =
  | { type: "output"; expect: Expect; pattern: string; flags: string }
  | { type: "file"; path: string; expect: Expect; pattern: string; flags: string }
  | { type: "no-writes" }
  | { type: "writes-within"; paths: string[] };

export interface Limits {
  maxTurns: number;
  timeoutSeconds: number;
  maxBudgetUsd: number;
  batchBudgetUsd: number;
}

export interface Scenario {
  /** The scenario folder's name. */
  id: string;
  /** Absolute path of the scenario folder. */
  dir: string;
  /** Absolute path of scenario.json. */
  file: string;
  /** SHA-256 of scenario.json as it was loaded, so later edits are not attributed to a batch. */
  fileSha256: string;
  /** Absolute path of the fixture copied as each run's working folder. */
  workspace: string;
  description: string;
  prompt: string;
  runs: number;
  requiredPasses: number | "all";
  allowedTools: string[];
  model: string | undefined;
  limits: Limits;
  hiddenFiles: string[];
  git: boolean;
  checks: Check[];
}

/** A scenario that cannot be used; `problems` lists every reason. */
export class ScenarioError extends Error {
  readonly problems: string[];

  constructor(scenario: string, problems: string[]) {
    super(`${scenario}: invalid scenario\n${problems.map((p) => `  - ${p}`).join("\n")}`);
    this.problems = problems;
  }
}

/** The number of passes a scenario needs out of `runs` runs. */
export function requiredFor(scenario: Scenario, runs: number): number {
  return scenario.requiredPasses === "all" ? runs : scenario.requiredPasses;
}

/** Lists the scenario folders under `root`, sorted by name. */
export function listScenarios(root: string): string[] {
  if (!fs.existsSync(root)) return [];
  return fs
    .readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(root, entry.name))
    .sort();
}

/**
 * A path the scenario may name inside its workspace: relative, forward slashes,
 * no empty, "." or ".." segment.
 */
export function isSafeRelative(value: string): boolean {
  if (value === "" || value.includes("\\") || path.posix.isAbsolute(value)) return false;
  return value.split("/").every((segment) => segment !== "" && segment !== "." && segment !== "..");
}

/** True when `changed` is `prefix` itself or lies under it, by whole path segments. */
export function isWithin(changed: string, prefix: string): boolean {
  return changed === prefix || changed.startsWith(`${prefix}/`);
}

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1;
}

function isPositiveNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function unknownKeys(object: Json, allowed: readonly string[], where: string, problems: string[]): void {
  for (const key of Object.keys(object)) {
    if (!allowed.includes(key)) problems.push(`${where}: unknown key "${key}"`);
  }
}

function checkRegex(pattern: unknown, flags: unknown, where: string, problems: string[]): void {
  if (typeof pattern !== "string" || pattern === "") {
    problems.push(`${where}: "pattern" must be a non-empty string`);
    return;
  }
  if (flags !== undefined && (typeof flags !== "string" || !REGEX_FLAGS.test(flags))) {
    problems.push(`${where}: "flags" may only use i, m, s and u`);
    return;
  }
  try {
    new RegExp(pattern, (flags as string | undefined) ?? "");
  } catch (error) {
    problems.push(`${where}: "pattern" is not a valid regular expression (${(error as Error).message})`);
  }
}

function parseExpect(value: unknown, where: string, problems: string[]): Expect {
  if (value !== "match" && value !== "no-match") problems.push(`${where}: "expect" must be "match" or "no-match"`);
  return value === "no-match" ? "no-match" : "match";
}

function parseCheck(raw: unknown, index: number, problems: string[]): Check | undefined {
  const where = `checks[${index}]`;
  if (!isObject(raw)) {
    problems.push(`${where}: must be an object`);
    return undefined;
  }
  switch (raw.type) {
    case "output": {
      unknownKeys(raw, ["type", "expect", "pattern", "flags"], where, problems);
      const expect = parseExpect(raw.expect, where, problems);
      checkRegex(raw.pattern, raw.flags, where, problems);
      return { type: "output", expect, pattern: String(raw.pattern), flags: (raw.flags as string | undefined) ?? "" };
    }
    case "file": {
      unknownKeys(raw, ["type", "path", "expect", "pattern", "flags"], where, problems);
      if (typeof raw.path !== "string" || !isSafeRelative(raw.path)) {
        problems.push(`${where}: "path" must be a relative path inside the workspace, without "." or ".." segments`);
      }
      const expect = parseExpect(raw.expect, where, problems);
      checkRegex(raw.pattern, raw.flags, where, problems);
      return {
        type: "file",
        path: String(raw.path),
        expect,
        pattern: String(raw.pattern),
        flags: (raw.flags as string | undefined) ?? "",
      };
    }
    case "no-writes":
      unknownKeys(raw, ["type"], where, problems);
      return { type: "no-writes" };
    case "writes-within": {
      unknownKeys(raw, ["type", "paths"], where, problems);
      const paths = Array.isArray(raw.paths) ? raw.paths : [];
      if (paths.length === 0) problems.push(`${where}: "paths" must be a non-empty array`);
      const normalized: string[] = [];
      for (const entry of paths) {
        const trimmed = typeof entry === "string" ? entry.replace(/\/$/, "") : "";
        if (!isSafeRelative(trimmed)) {
          problems.push(`${where}: path ${JSON.stringify(entry)} must be relative, without "." or ".." segments`);
        } else {
          normalized.push(trimmed);
        }
      }
      return { type: "writes-within", paths: normalized };
    }
    default:
      problems.push(
        `${where}: unknown check type ${JSON.stringify(raw.type)} (use output, file, no-writes or writes-within)`,
      );
      return undefined;
  }
}

/** Every symlink under `dir`, as paths relative to it. */
function findSymlinks(dir: string, base: string = dir): string[] {
  const found: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) found.push(path.relative(base, full));
    else if (entry.isDirectory()) found.push(...findSymlinks(full, base));
  }
  return found;
}

/** Reads and validates one scenario folder. Throws ScenarioError listing every problem. */
export function loadScenario(dirArg: string): Scenario {
  const dir = path.resolve(dirArg);
  const id = path.basename(dir);
  const file = path.join(dir, SCENARIO_FILE);
  const workspace = path.join(dir, WORKSPACE_DIR);
  const problems: string[] = [];

  if (!ID_PATTERN.test(id)) problems.push(`folder name "${id}" must be kebab-case`);

  let raw: unknown;
  let fileSha256 = "";
  try {
    const bytes = fs.readFileSync(file);
    fileSha256 = crypto.createHash("sha256").update(bytes).digest("hex");
    raw = JSON.parse(bytes.toString("utf8"));
  } catch (error) {
    const reason = (error as NodeJS.ErrnoException).code === "ENOENT" ? "is missing" : `cannot be read as JSON (${(error as Error).message})`;
    throw new ScenarioError(id, [...problems, `${SCENARIO_FILE} ${reason}`]);
  }
  if (!isObject(raw)) throw new ScenarioError(id, [...problems, `${SCENARIO_FILE} must hold a JSON object`]);

  unknownKeys(
    raw,
    ["schema_version", "description", "prompt", "runs", "required_passes", "allowed_tools", "model", "limits", "hidden_files", "git", "checks"],
    SCENARIO_FILE,
    problems,
  );

  if (raw.schema_version !== SCENARIO_SCHEMA_VERSION) {
    problems.push(`"schema_version" must be ${SCENARIO_SCHEMA_VERSION}`);
  }
  if (typeof raw.description !== "string" || raw.description.trim() === "") {
    problems.push(`"description" must be a non-empty string`);
  }
  if (typeof raw.prompt !== "string" || raw.prompt.trim() === "") {
    problems.push(`"prompt" must be a non-empty string`);
  } else if (raw.prompt.trimStart().startsWith("-")) {
    problems.push(`"prompt" must not start with "-": claude would read it as an option`);
  } else if (raw.prompt.includes("\0")) {
    problems.push(`"prompt" must not contain a NUL byte: no process argument can hold one`);
  }

  const runs = isPositiveInteger(raw.runs) && raw.runs <= MAX_RUNS ? raw.runs : 0;
  if (runs === 0) problems.push(`"runs" must be a whole number from 1 to ${MAX_RUNS}`);

  let requiredPasses: number | "all" = "all";
  if (raw.required_passes !== undefined) {
    if (raw.required_passes === "all") {
      requiredPasses = "all";
    } else if (isPositiveInteger(raw.required_passes) && (runs === 0 || raw.required_passes <= runs)) {
      requiredPasses = raw.required_passes;
    } else {
      problems.push(`"required_passes" must be "all" or a whole number from 1 to "runs"`);
    }
  }

  const allowedTools = Array.isArray(raw.allowed_tools) ? raw.allowed_tools : [];
  if (
    allowedTools.length === 0 ||
    !allowedTools.every((tool) => typeof tool === "string" && tool.trim() !== "" && !tool.includes(",") && !tool.includes("\0"))
  ) {
    problems.push(`"allowed_tools" must be a non-empty array of tool names, none containing a comma or a NUL byte`);
  }

  if (raw.model !== undefined && (typeof raw.model !== "string" || raw.model.trim() === "" || raw.model.includes("\0"))) {
    problems.push(`"model" must be a non-empty string without a NUL byte when given`);
  }

  const limits: Limits = { maxTurns: 30, timeoutSeconds: 600, maxBudgetUsd: 0, batchBudgetUsd: 0 };
  if (!isObject(raw.limits)) {
    problems.push(`"limits" must be an object with at least max_budget_usd and batch_budget_usd`);
  } else {
    const rawLimits = raw.limits;
    unknownKeys(rawLimits, ["max_turns", "timeout_seconds", "max_budget_usd", "batch_budget_usd"], "limits", problems);
    if (rawLimits.max_turns !== undefined) {
      if (isPositiveInteger(rawLimits.max_turns)) limits.maxTurns = rawLimits.max_turns;
      else problems.push(`"limits.max_turns" must be a whole number of at least 1`);
    }
    if (rawLimits.timeout_seconds !== undefined) {
      if (isPositiveInteger(rawLimits.timeout_seconds) && rawLimits.timeout_seconds <= MAX_TIMEOUT_SECONDS) {
        limits.timeoutSeconds = rawLimits.timeout_seconds;
      } else {
        problems.push(`"limits.timeout_seconds" must be a whole number from 1 to ${MAX_TIMEOUT_SECONDS}`);
      }
    }
    if (isPositiveNumber(rawLimits.max_budget_usd)) limits.maxBudgetUsd = rawLimits.max_budget_usd;
    else problems.push(`"limits.max_budget_usd" must be a number above 0`);
    if (isPositiveNumber(rawLimits.batch_budget_usd)) limits.batchBudgetUsd = rawLimits.batch_budget_usd;
    else problems.push(`"limits.batch_budget_usd" must be a number above 0`);
    if (limits.maxBudgetUsd > 0 && limits.batchBudgetUsd > 0 && limits.batchBudgetUsd < limits.maxBudgetUsd) {
      problems.push(`"limits.batch_budget_usd" (${limits.batchBudgetUsd}) must be at least "limits.max_budget_usd" (${limits.maxBudgetUsd}), or no run could ever start`);
    }
  }

  if (raw.git !== undefined && typeof raw.git !== "boolean") problems.push(`"git" must be true or false`);

  let workspaceOk = false;
  try {
    workspaceOk = fs.statSync(workspace).isDirectory();
  } catch {
    workspaceOk = false;
  }
  if (!workspaceOk) {
    problems.push(`${WORKSPACE_DIR}/ folder is missing`);
  } else {
    for (const link of findSymlinks(workspace)) problems.push(`${WORKSPACE_DIR}/${link} is a symlink; fixtures may not hold symlinks`);
  }

  const hiddenFiles = Array.isArray(raw.hidden_files) ? raw.hidden_files : [];
  if (raw.hidden_files !== undefined && !Array.isArray(raw.hidden_files)) {
    problems.push(`"hidden_files" must be an array of paths`);
  }
  const seenHidden = new Set<string>();
  for (const entry of hiddenFiles) {
    if (typeof entry === "string" && seenHidden.has(entry)) {
      problems.push(`hidden_files: "${entry}" is listed twice`);
      continue;
    }
    if (typeof entry === "string") seenHidden.add(entry);
    if (typeof entry !== "string" || !isSafeRelative(entry)) {
      problems.push(`hidden_files: ${JSON.stringify(entry)} must be a relative path without "." or ".." segments`);
      continue;
    }
    if (path.posix.basename(entry).startsWith(".")) {
      problems.push(`hidden_files: "${entry}" already starts with a dot; store it without one`);
      continue;
    }
    if (!workspaceOk) continue;
    const source = path.join(workspace, entry);
    const dotted = path.join(path.dirname(source), `.${path.basename(source)}`);
    if (!fs.existsSync(source) || !fs.lstatSync(source).isFile()) {
      problems.push(`hidden_files: "${entry}" is not a file in ${WORKSPACE_DIR}/`);
    } else if (fs.existsSync(dotted)) {
      problems.push(`hidden_files: "${entry}" would replace an existing file with the dotted name`);
    }
  }

  const rawChecks = Array.isArray(raw.checks) ? raw.checks : [];
  if (rawChecks.length === 0) problems.push(`"checks" must be a non-empty array`);
  const checks: Check[] = [];
  rawChecks.forEach((entry, index) => {
    const check = parseCheck(entry, index, problems);
    if (check) checks.push(check);
  });
  if (checks.some((c) => c.type === "no-writes") && checks.some((c) => c.type === "writes-within")) {
    problems.push(`"no-writes" and "writes-within" contradict each other; use one`);
  }

  if (problems.length > 0) throw new ScenarioError(id, problems);

  return {
    id,
    dir,
    file,
    fileSha256,
    workspace,
    description: raw.description as string,
    prompt: raw.prompt as string,
    runs,
    requiredPasses,
    allowedTools: allowedTools as string[],
    model: raw.model as string | undefined,
    limits,
    hiddenFiles: hiddenFiles as string[],
    git: raw.git === true,
    checks,
  };
}
