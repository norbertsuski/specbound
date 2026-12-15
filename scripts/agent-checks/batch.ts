// Runs a scenario's batch: up to `concurrency` runs at once, a spend cap checked
// before each run starts, one outcome per run and a verdict for the batch.
import * as fs from "node:fs";
import * as path from "node:path";
import { runAgent, verifyIsolation, type AgentRun } from "./agent.ts";
import { grade } from "./grade.ts";
import { requiredFor, type Scenario } from "./scenario.ts";
import { copyPlugin, describeChanges, diffSnapshots, prepareWorkspace, removeWorkspace, snapshot, type Changes } from "./workspace.ts";

export type Outcome = "pass" | "fail" | "error";
export type ErrorReason = "timeout" | "agent-exit" | "agent-error" | "isolation" | "no-result" | "io" | "interrupted";
export type Verdict = "proven" | "not-proven" | "incomplete";
export type StopReason = "done" | "budget" | "interrupted";

export interface RunRecord {
  index: number;
  outcome: Outcome;
  errorReason: ErrorReason | undefined;
  errorDetail: string | undefined;
  failedChecks: string[];
  /** The agent's own estimate; null when it reported none. */
  costUsd: number | null;
  turns: number | null;
  durationMs: number;
  permissionDenials: number;
  changes: Changes;
  /** Set when --keep-workspaces kept the run's folder. */
  workspace: string | undefined;
  claudeVersion: string | undefined;
  model: string | undefined;
  apiKeySource: string | undefined;
  /** Claude Code's own plugins that loaded; they can differ by version and host. */
  builtinPlugins: string[];
}

export interface BatchOptions {
  claude: string;
  pluginDir: string;
  runs: number;
  concurrency: number;
  batchBudgetUsd: number;
  model: string | undefined;
  keepWorkspaces: boolean;
  /** The scenario's results folder; each run writes run-NN/ inside it. */
  resultsDir: string;
  /** Polled before each run starts; true stops the batch (Ctrl-C). */
  interrupted: () => boolean;
  onRun?: (record: RunRecord) => void;
  graceMs?: { term: number; kill: number };
}

export interface ScenarioResult {
  scenario: Scenario;
  runsRequested: number;
  required: number;
  records: RunRecord[];
  passes: number;
  verdict: Verdict;
  stopReason: StopReason;
  /** Known costs plus max_budget_usd for every run whose cost is unknown. */
  spentUsd: number;
  startedAt: string;
  finishedAt: string;
}

/** Absorbs floating-point noise when a sum of costs lands exactly on the cap. */
const BUDGET_EPSILON = 1e-9;

function firstLine(text: string | undefined): string {
  const line = (text ?? "").trim().split("\n")[0] ?? "";
  return line.length > 160 ? `${line.slice(0, 157)}...` : line;
}

/** The error that keeps a run from being graded, if any. */
export function classify(
  agent: AgentRun,
  isolation: string | null,
): { reason: ErrorReason; detail: string } | null {
  if (agent.timedOut) return { reason: "timeout", detail: `stopped after the time limit (${agent.signal ?? "exited"})` };
  if (agent.spawnError !== undefined) return { reason: "agent-exit", detail: `could not start: ${agent.spawnError}` };
  if (agent.ioError !== undefined) return { reason: "io", detail: `could not save the run's evidence: ${agent.ioError}` };
  if (agent.result === undefined) {
    return agent.exitCode !== 0
      ? { reason: "agent-exit", detail: `exited with ${agent.exitCode ?? agent.signal ?? "?"} and no result` }
      : { reason: "no-result", detail: "exited without a result event" };
  }
  if (isolation !== null) return { reason: "isolation", detail: isolation };
  const result = agent.result;
  if (result.is_error === true || result.subtype !== "success") {
    const text = result.errors?.[0] ?? result.result;
    return { reason: "agent-error", detail: `${result.subtype ?? "error"}: ${firstLine(text)}` };
  }
  if (agent.exitCode !== 0) return { reason: "agent-exit", detail: `exited with ${agent.exitCode ?? agent.signal ?? "?"}` };
  return null;
}

function runDirName(index: number): string {
  return `run-${String(index).padStart(2, "0")}`;
}

async function runOne(scenario: Scenario, index: number, opts: BatchOptions): Promise<RunRecord> {
  const runDir = path.join(opts.resultsDir, runDirName(index));
  fs.mkdirSync(runDir);
  const prepared = prepareWorkspace(scenario);
  try {
    // The agent loads a copy of the plugin, so a run that writes into it changes nothing
    // real and is caught below.
    const pluginDir = copyPlugin(opts.pluginDir, prepared.root);
    const pluginBefore = snapshot(pluginDir);
    const before = snapshot(prepared.cwd);
    const agent = await runAgent({
      claude: opts.claude,
      prompt: scenario.prompt,
      cwd: prepared.cwd,
      pluginDir,
      allowedTools: scenario.allowedTools,
      maxTurns: scenario.limits.maxTurns,
      maxBudgetUsd: scenario.limits.maxBudgetUsd,
      model: opts.model ?? scenario.model,
      timeoutSeconds: scenario.limits.timeoutSeconds,
      transcriptFile: path.join(runDir, "transcript.jsonl"),
      stderrFile: path.join(runDir, "stderr.txt"),
      ...(opts.graceMs ? { graceMs: opts.graceMs } : {}),
    });
    const changes = diffSnapshots(before, snapshot(prepared.cwd));
    const changeLines = describeChanges(changes);
    fs.writeFileSync(path.join(runDir, "changes.txt"), changeLines.length ? `${changeLines.join("\n")}\n` : "");

    const pluginChanges = describeChanges(diffSnapshots(pluginBefore, snapshot(pluginDir)));
    const breaches = [verifyIsolation(agent.init, prepared.cwd, pluginDir)];
    if (pluginChanges.length > 0) {
      const shown = pluginChanges.slice(0, 3).map((line) => line.replace("\t", " ")).join(", ");
      const more = pluginChanges.length > 3 ? ` and ${pluginChanges.length - 3} more` : "";
      breaches.push(`the run changed the plugin under test: ${shown}${more}`);
    }
    const isolation = breaches.filter((b) => b !== null).join("; ") || null;
    let error = classify(agent, isolation);
    let outcome: Outcome = "error";
    let failedChecks: string[] = [];
    if (error === null) {
      const graded = grade(scenario.checks, { outputText: agent.result?.result ?? "", cwd: prepared.cwd, changes });
      outcome = graded.passed ? "pass" : "fail";
      failedChecks = graded.results.flatMap((r) => (r.reason === undefined ? [] : [r.reason]));
    }
    // A run cut short by Ctrl-C proves nothing either way, unless it had already passed.
    if (opts.interrupted() && outcome !== "pass" && error?.reason !== "isolation") {
      const was = error ? `${error.reason}: ${error.detail}` : "failed its checks";
      error = { reason: "interrupted", detail: `stopped by Ctrl-C (${was})` };
      outcome = "error";
      failedChecks = [];
    }
    const cost = agent.result?.total_cost_usd;
    return {
      index,
      outcome,
      errorReason: error?.reason,
      errorDetail: error?.detail,
      failedChecks,
      costUsd: typeof cost === "number" && Number.isFinite(cost) ? cost : null,
      turns: typeof agent.result?.num_turns === "number" ? agent.result.num_turns : null,
      durationMs: agent.durationMs,
      permissionDenials: agent.result?.permission_denials?.length ?? 0,
      changes,
      workspace: opts.keepWorkspaces ? prepared.cwd : undefined,
      claudeVersion: agent.init?.claude_code_version,
      model: agent.init?.model,
      apiKeySource: agent.init?.apiKeySource,
      builtinPlugins: (agent.init?.plugins ?? []).flatMap((p) => (p.path === "builtin" && p.name !== undefined ? [p.name] : [])),
    };
  } finally {
    if (!opts.keepWorkspaces) removeWorkspace(prepared.root);
  }
}

/** Runs a scenario's batch and decides its verdict. */
export async function runScenario(scenario: Scenario, opts: BatchOptions): Promise<ScenarioResult> {
  const startedAt = new Date().toISOString();
  const required = requiredFor(scenario, opts.runs);
  const perRun = scenario.limits.maxBudgetUsd;
  const records: RunRecord[] = [];
  const active = new Set<Promise<void>>();
  let spent = 0;
  let next = 1;
  let stopReason: StopReason = "done";
  let failure: unknown;

  while (next <= opts.runs && failure === undefined) {
    if (opts.interrupted()) {
      stopReason = "interrupted";
      break;
    }
    // Runs in flight have no known cost yet; count each at its full per-run budget, and
    // count the run about to start too, so the batch can never end above its cap.
    if (spent + (active.size + 1) * perRun > opts.batchBudgetUsd + BUDGET_EPSILON) {
      if (active.size > 0) {
        await Promise.race(active);
        continue;
      }
      stopReason = "budget";
      break;
    }
    const index = next++;
    const task: Promise<void> = runOne(scenario, index, opts)
      .then((record) => {
        records.push(record);
        spent += record.costUsd ?? perRun;
        opts.onRun?.(record);
      })
      .catch((error: unknown) => {
        failure ??= error;
      })
      .finally(() => active.delete(task));
    active.add(task);
    if (active.size >= opts.concurrency) await Promise.race(active);
  }
  await Promise.all(active);
  if (failure !== undefined) throw failure;
  if (opts.interrupted()) stopReason = "interrupted";
  else if (stopReason === "done" && records.length < opts.runs) stopReason = "budget";

  records.sort((a, b) => a.index - b.index);
  const passes = records.filter((r) => r.outcome === "pass").length;
  const cutShort = records.length < opts.runs || stopReason === "interrupted";
  const verdict: Verdict = passes >= required ? "proven" : cutShort ? "incomplete" : "not-proven";
  return {
    scenario,
    runsRequested: opts.runs,
    required,
    records,
    passes,
    verdict,
    stopReason,
    spentUsd: spent,
    startedAt,
    finishedAt: new Date().toISOString(),
  };
}
