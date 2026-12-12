// Saves a scenario's evidence: summary.json for tools, summary.md for people.
// Results folders are new every time and never overwrite anything.
import * as childProcess from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import type { RunRecord, ScenarioResult } from "./batch.ts";

export const SUMMARY_SCHEMA_VERSION = 1;

export interface Provenance {
  pluginDir: string;
  pluginVersion: string | null;
  /** HEAD of the plugin's git checkout, or null outside git. */
  commit: string | null;
  /** True when the checkout had uncommitted changes. */
  dirty: boolean | null;
}

export interface SummaryOptions {
  concurrency: number;
  batchBudgetUsd: number;
  model: string | undefined;
  keepWorkspaces: boolean;
}

function stamp(now: Date): string {
  const iso = now.toISOString(); // 2026-12-12T17:46:05.123Z
  return `${iso.slice(0, 10).replace(/-/g, "")}-${iso.slice(11, 19).replace(/:/g, "")}Z`;
}

/** Creates `<outRoot>/<YYYYMMDD-HHMMSS>Z-<id>/`, adding -2, -3, … when it exists. */
export function makeResultsDir(outRoot: string, scenarioId: string, now: Date = new Date()): string {
  fs.mkdirSync(outRoot, { recursive: true });
  const base = path.join(outRoot, `${stamp(now)}-${scenarioId}`);
  for (let attempt = 1; ; attempt++) {
    const candidate = attempt === 1 ? base : `${base}-${attempt}`;
    try {
      fs.mkdirSync(candidate);
      return candidate;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    }
  }
}

function gitOutput(cwd: string, args: string[]): string | null {
  const result = childProcess.spawnSync("git", args, { cwd, encoding: "utf8" });
  return result.status === 0 ? result.stdout : null;
}

export function provenance(pluginDir: string): Provenance {
  let pluginVersion: string | null = null;
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(pluginDir, ".claude-plugin", "plugin.json"), "utf8")) as { version?: unknown };
    pluginVersion = typeof manifest.version === "string" ? manifest.version : null;
  } catch {
    pluginVersion = null;
  }
  const commit = gitOutput(pluginDir, ["rev-parse", "HEAD"])?.trim() ?? null;
  const status = commit === null ? null : gitOutput(pluginDir, ["status", "--porcelain"]);
  return { pluginDir, pluginVersion, commit, dirty: status === null ? null : status.trim() !== "" };
}

function distinct(values: (string | undefined)[]): string[] {
  return [...new Set(values.filter((v): v is string => v !== undefined))].sort();
}

function runJson(record: RunRecord): Record<string, unknown> {
  return {
    index: record.index,
    outcome: record.outcome,
    error_reason: record.errorReason ?? null,
    error_detail: record.errorDetail ?? null,
    failed_checks: record.failedChecks,
    cost_usd: record.costUsd,
    turns: record.turns,
    duration_ms: record.durationMs,
    permission_denials: record.permissionDenials,
    changed_files: record.changes.added.length + record.changes.modified.length + record.changes.deleted.length,
    workspace: record.workspace ?? null,
  };
}

export function summaryJson(result: ScenarioResult, origin: Provenance, options: SummaryOptions): Record<string, unknown> {
  const { scenario, records } = result;
  return {
    schema_version: SUMMARY_SCHEMA_VERSION,
    scenario: {
      id: scenario.id,
      file_sha256: scenario.fileSha256,
      description: scenario.description,
      prompt: scenario.prompt,
    },
    verdict: result.verdict,
    stop_reason: result.stopReason,
    runs_requested: result.runsRequested,
    runs_finished: records.length,
    required_passes: result.required,
    passes: result.passes,
    fails: records.filter((r) => r.outcome === "fail").length,
    errors: records.filter((r) => r.outcome === "error").length,
    estimated_cost_usd: Number(result.spentUsd.toFixed(6)),
    started_at: result.startedAt,
    finished_at: result.finishedAt,
    plugin: {
      dir: origin.pluginDir,
      version: origin.pluginVersion,
      commit: origin.commit,
      dirty: origin.dirty,
    },
    agent: {
      claude_code_versions: distinct(records.map((r) => r.claudeVersion)),
      models: distinct(records.map((r) => r.model)),
      api_key_sources: distinct(records.map((r) => r.apiKeySource)),
      builtin_plugins: distinct(records.flatMap((r) => r.builtinPlugins)),
    },
    options: {
      concurrency: options.concurrency,
      batch_budget_usd: options.batchBudgetUsd,
      model: options.model ?? scenario.model ?? null,
      allowed_tools: scenario.allowedTools,
      max_turns: scenario.limits.maxTurns,
      timeout_seconds: scenario.limits.timeoutSeconds,
      max_budget_usd: scenario.limits.maxBudgetUsd,
      keep_workspaces: options.keepWorkspaces,
    },
    runs: records.map(runJson),
  };
}

export function money(value: number | null): string {
  return value === null ? "unknown" : `$${value.toFixed(2)}`;
}

export function seconds(ms: number): string {
  return `${Math.round(ms / 1000)}s`;
}

/** One line per run, used on screen and in summary.md. */
export function runLine(record: RunRecord, total: number): string {
  const head = `run ${record.index}/${total}: ${record.outcome}`;
  const facts = `${record.turns ?? "?"} turns, ${money(record.costUsd)}, ${seconds(record.durationMs)}`;
  if (record.outcome === "pass") return `${head} (${facts})`;
  if (record.outcome === "error") return `${head} [${record.errorReason ?? "?"}] ${record.errorDetail ?? ""} (${facts})`;
  return `${head}: ${record.failedChecks.join("; ")} (${facts})`;
}

export function verdictLine(result: ScenarioResult): string {
  const stop = result.stopReason === "done" ? "" : `, stopped: ${result.stopReason}`;
  return `${result.scenario.id}: ${result.verdict} (${result.passes} of ${result.records.length} passed, ${result.required} required${stop}), estimated ${money(result.spentUsd)}`;
}

function summaryMarkdown(result: ScenarioResult, origin: Provenance, json: Record<string, unknown>): string {
  const agent = json.agent as {
    claude_code_versions: string[];
    models: string[];
    api_key_sources: string[];
    builtin_plugins: string[];
  };
  const lines = [
    `# Agent check: ${result.scenario.id}`,
    "",
    `**Verdict: ${result.verdict}**: ${result.passes} of ${result.records.length} runs passed; ${result.required} required out of ${result.runsRequested} requested.`,
    "",
    `- Scenario: ${result.scenario.description}`,
    `- Prompt: \`${result.scenario.prompt}\``,
    `- Stopped: ${result.stopReason === "done" ? "after every run" : result.stopReason}`,
    `- Estimated cost: ${money(result.spentUsd)} (budget ${money((json.options as { batch_budget_usd: number }).batch_budget_usd)})`,
    `- Plugin: ${origin.pluginVersion ?? "unknown version"} at ${origin.commit ?? "no git commit"}${origin.dirty ? " with uncommitted changes" : ""}`,
    `- Claude Code: ${agent.claude_code_versions.join(", ") || "unknown"}; model: ${agent.models.join(", ") || "unknown"}; API key source: ${agent.api_key_sources.join(", ") || "unknown"}`,
    `- Built-in plugins: ${agent.builtin_plugins.join(", ") || "none"}`,
    `- Ran: ${result.startedAt} to ${result.finishedAt}`,
    "",
    "## Runs",
    "",
    ...result.records.map((r) => `- ${runLine(r, result.runsRequested)}`),
    "",
    "Each run's transcript, stderr and changed files are in its `run-NN/` folder.",
    "",
  ];
  return lines.join("\n");
}

/** Writes summary.json and summary.md into the scenario's results folder. */
export function writeSummary(dir: string, result: ScenarioResult, origin: Provenance, options: SummaryOptions): void {
  const json = summaryJson(result, origin, options);
  fs.writeFileSync(path.join(dir, "summary.json"), `${JSON.stringify(json, null, 2)}\n`);
  fs.writeFileSync(path.join(dir, "summary.md"), summaryMarkdown(result, origin, json));
}
