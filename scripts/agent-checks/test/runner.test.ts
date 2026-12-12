// End-to-end tests of the runner against fake-claude.mjs, so no test spends tokens.
import * as assert from "node:assert/strict";
import * as childProcess from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { after, test } from "node:test";
import { runAgent, verifyIsolation } from "../agent.ts";
import { makeResultsDir } from "../results.ts";
import { cleanup, makeScenario, makeTree, validScenario } from "./helpers.ts";

after(cleanup);

const HERE = import.meta.dirname;
const RUN = path.resolve(HERE, "..", "run.ts");
const FAKE = path.join(HERE, "fake-claude.mjs");
const REPO = path.resolve(HERE, "..", "..", "..");

interface LogEntry {
  mode: string;
  argv: string[];
  cwd: string;
  apiKeySet: boolean;
  started: number;
  ended?: number;
}

interface Outcome {
  code: number | null;
  stdout: string;
  stderr: string;
  log: LogEntry[];
  out: string;
  summaries: Record<string, unknown>[];
}

/** Runs run.ts with the fake claude; `env` sets FAKE_CLAUDE_* values. */
function runner(args: string[], env: Record<string, string> = {}): Outcome {
  const work = makeTree({});
  const logFile = path.join(work, "fake.log");
  const out = path.join(work, "results");
  const result = childProcess.spawnSync(process.execPath, [RUN, "--claude", FAKE, "--out", out, ...args], {
    encoding: "utf8",
    env: {
      ...process.env,
      ANTHROPIC_API_KEY: "must-not-reach-the-agent",
      FAKE_CLAUDE_LOG: logFile,
      FAKE_CLAUDE_COUNTER: path.join(work, "counter"),
      ...env,
    },
  });
  const log = fs.existsSync(logFile)
    ? fs.readFileSync(logFile, "utf8").trim().split("\n").map((line) => JSON.parse(line) as LogEntry)
    : [];
  const summaries = fs.existsSync(out)
    ? fs.readdirSync(out).sort().map((dir) => JSON.parse(fs.readFileSync(path.join(out, dir, "summary.json"), "utf8")) as Record<string, unknown>)
    : [];
  return { code: result.status, stdout: result.stdout, stderr: result.stderr, log, out, summaries };
}

function onlySummary(outcome: Outcome): Record<string, unknown> {
  assert.equal(outcome.summaries.length, 1, `expected one summary\n${outcome.stdout}\n${outcome.stderr}`);
  return outcome.summaries[0] as Record<string, unknown>;
}

function runsOf(summary: Record<string, unknown>): Record<string, unknown>[] {
  return summary.runs as Record<string, unknown>[];
}

test("every run gets the isolation flags, no API key and a fresh workspace", () => {
  const dir = makeScenario(validScenario({ runs: 1, model: "sonnet", allowed_tools: ["Read", "Bash(git diff *)"] }));
  const outcome = runner([dir]);
  assert.equal(outcome.code, 0, outcome.stderr);
  const entry = outcome.log[0];
  assert.ok(entry);
  const pairs: [string, string][] = [
    ["-p", "/specbound:sdd-help"],
    ["--output-format", "stream-json"],
    ["--permission-prompts", "none"],
    ["--permission-mode", "dontAsk"],
    ["--allowedTools", "Read,Bash(git diff *)"],
    ["--setting-sources", "project"],
    ["--settings", '{"autoMemoryEnabled":false}'],
    ["--plugin-dir", REPO],
    ["--max-turns", "30"],
    ["--max-budget-usd", "0.5"],
    ["--model", "sonnet"],
  ];
  for (const [flag, value] of pairs) {
    const at = entry.argv.indexOf(flag);
    assert.notEqual(at, -1, `missing ${flag}`);
    assert.equal(entry.argv[at + 1], value, `${flag} value`);
  }
  for (const flag of ["--verbose", "--no-session-persistence", "--strict-mcp-config"]) {
    assert.ok(entry.argv.includes(flag), `missing ${flag}`);
  }
  assert.equal(entry.apiKeySet, false, "ANTHROPIC_API_KEY must not reach the agent");
  assert.match(path.basename(path.dirname(entry.cwd)), /^agent-check-/);
  assert.ok(!fs.existsSync(path.dirname(entry.cwd)), "the workspace is removed after the run");
});

test("a passing batch is proven, exits 0 and saves its evidence", () => {
  const dir = makeScenario(validScenario({ runs: 2 }));
  const outcome = runner([dir]);
  assert.equal(outcome.code, 0, outcome.stderr);
  const summary = onlySummary(outcome);
  assert.equal(summary.schema_version, 1);
  assert.equal(summary.verdict, "proven");
  assert.equal(summary.stop_reason, "done");
  assert.equal(summary.passes, 2);
  assert.equal(summary.required_passes, 2);
  assert.equal(summary.estimated_cost_usd, 0.02);
  const scenario = summary.scenario as Record<string, unknown>;
  assert.equal(scenario.id, "test-scenario");
  assert.match(String(scenario.file_sha256), /^[0-9a-f]{64}$/);
  const plugin = summary.plugin as Record<string, unknown>;
  assert.equal(plugin.version, JSON.parse(fs.readFileSync(path.join(REPO, ".claude-plugin/plugin.json"), "utf8")).version);
  assert.match(String(plugin.commit), /^[0-9a-f]{40}$/);
  assert.equal(typeof plugin.dirty, "boolean");
  assert.deepEqual(summary.agent, { claude_code_versions: ["9.9.9"], models: ["fake-model"], api_key_sources: ["none"] });
  const folder = path.join(outcome.out, fs.readdirSync(outcome.out)[0] ?? "");
  assert.match(path.basename(folder), /^\d{8}-\d{6}Z-test-scenario$/);
  for (const file of ["summary.md", "run-01/transcript.jsonl", "run-01/stderr.txt", "run-01/changes.txt", "run-02/transcript.jsonl"]) {
    assert.ok(fs.existsSync(path.join(folder, file)), `missing ${file}`);
  }
  assert.match(fs.readFileSync(path.join(folder, "summary.md"), "utf8"), /\*\*Verdict: proven\*\*: 2 of 2 runs passed/);
  assert.match(outcome.stdout, /test-scenario: proven \(2 of 2 passed, 2 required\)/);
});

test("a failed check makes the batch not proven, with the reason", () => {
  const dir = makeScenario(validScenario({ runs: 1 }));
  const outcome = runner([dir], { FAKE_CLAUDE_TEXT: "nothing useful" });
  assert.equal(outcome.code, 1);
  const summary = onlySummary(outcome);
  assert.equal(summary.verdict, "not-proven");
  const run = runsOf(summary)[0];
  assert.equal(run?.outcome, "fail");
  assert.deepEqual(run?.failed_checks, ["output: expected a match for /ok/ but found none"]);
});

test("files the agent writes are listed and graded", () => {
  const dir = makeScenario(validScenario({ runs: 1, checks: [{ type: "no-writes" }] }));
  const outcome = runner([dir], { FAKE_CLAUDE_MODE: "write" });
  assert.equal(outcome.code, 1);
  const run = runsOf(onlySummary(outcome))[0];
  assert.deepEqual(run?.failed_checks, ["no-writes: the run changed 1 file(s): A written.txt"]);
  const folder = path.join(outcome.out, fs.readdirSync(outcome.out)[0] ?? "");
  assert.equal(fs.readFileSync(path.join(folder, "run-01/changes.txt"), "utf8"), "A\twritten.txt\n");
});

const ERRORS: [string, string, RegExp][] = [
  ["error", "agent-error", /^success: Not logged in/],
  ["max-turns", "agent-error", /^error_max_turns: Reached maximum number of turns/],
  ["crash", "agent-exit", /exited with 3 and no result/],
  ["silent", "no-result", /without a result event/],
  ["no-init", "isolation", /no startup event/],
  ["breach", "isolation", /plugin claude-mem from \/home\/someone/],
];

for (const [mode, reason, detail] of ERRORS) {
  test(`fake mode "${mode}" is an error run (${reason}), never a pass`, () => {
    const dir = makeScenario(validScenario({ runs: 1 }));
    const outcome = runner([dir], { FAKE_CLAUDE_MODE: mode });
    assert.equal(outcome.code, 1, outcome.stderr);
    const run = runsOf(onlySummary(outcome))[0];
    assert.equal(run?.outcome, "error");
    assert.equal(run?.error_reason, reason);
    assert.match(String(run?.error_detail), detail);
  });
}

test("a hanging run is stopped at its time limit with SIGINT", () => {
  const dir = makeScenario(validScenario({ runs: 1, limits: { timeout_seconds: 1, max_budget_usd: 0.5, batch_budget_usd: 1 } }));
  const started = Date.now();
  const outcome = runner([dir], { FAKE_CLAUDE_MODE: "hang" });
  assert.ok(Date.now() - started < 10_000, "SIGINT should stop it well before the SIGTERM grace");
  assert.equal(outcome.code, 1);
  const run = runsOf(onlySummary(outcome))[0];
  assert.equal(run?.error_reason, "timeout");
  assert.equal(outcome.log[0]?.mode, "hang");
  assert.ok(outcome.log[0]?.ended, "the fake saw SIGINT and ended itself");
});

test("an agent that ignores SIGINT and SIGTERM is killed", async () => {
  const cwd = makeTree({});
  const results = makeTree({});
  const started = Date.now();
  const previous = process.env.FAKE_CLAUDE_MODE;
  process.env.FAKE_CLAUDE_MODE = "stubborn";
  try {
    const run = await runAgent({
      claude: FAKE,
      prompt: "x",
      cwd,
      pluginDir: REPO,
      allowedTools: ["Read"],
      maxTurns: 1,
      maxBudgetUsd: 0.1,
      model: undefined,
      timeoutSeconds: 1,
      transcriptFile: path.join(results, "t.jsonl"),
      stderrFile: path.join(results, "e.txt"),
      graceMs: { term: 200, kill: 200 },
    });
    assert.equal(run.timedOut, true);
    assert.equal(run.signal, "SIGKILL");
    assert.equal(run.result, undefined);
    assert.ok(run.init, "the init event was read before the kill");
    assert.ok(Date.now() - started < 5_000);
  } finally {
    if (previous === undefined) delete process.env.FAKE_CLAUDE_MODE;
    else process.env.FAKE_CLAUDE_MODE = previous;
  }
});

test("the batch budget stops new runs and leaves the batch incomplete", () => {
  const dir = makeScenario(validScenario({ runs: 3, limits: { max_budget_usd: 1, batch_budget_usd: 1.5 } }));
  const outcome = runner([dir], { FAKE_CLAUDE_COST: "1" });
  assert.equal(outcome.code, 2);
  const summary = onlySummary(outcome);
  assert.equal(summary.verdict, "incomplete");
  assert.equal(summary.stop_reason, "budget");
  assert.equal(summary.runs_finished, 2);
  assert.equal(outcome.log.length, 2);
});

test("--batch-budget-usd overrides the scenario's cap", () => {
  const dir = makeScenario(validScenario({ runs: 3, limits: { max_budget_usd: 1, batch_budget_usd: 10 } }));
  const outcome = runner([dir, "--batch-budget-usd", "0.5"], { FAKE_CLAUDE_COST: "1" });
  assert.equal(outcome.code, 2);
  assert.equal(onlySummary(outcome).runs_finished, 1);
});

test("--concurrency 2 overlaps runs but never more than two", () => {
  const dir = makeScenario(validScenario({ runs: 4 }));
  const outcome = runner([dir, "--concurrency", "2"], { FAKE_CLAUDE_DELAY_MS: "400" });
  assert.equal(outcome.code, 0, outcome.stderr);
  const spans = outcome.log.map((e) => [e.started, e.ended ?? e.started] as const);
  assert.equal(spans.length, 4);
  let most = 0;
  for (const [start] of spans) {
    const overlapping = spans.filter(([s, e]) => s <= start && start < e).length;
    most = Math.max(most, overlapping);
  }
  assert.equal(most, 2);
});

test("passes are counted across mixed runs", () => {
  const dir = makeScenario(validScenario({ runs: 3, required_passes: 2 }));
  const outcome = runner([dir], { FAKE_CLAUDE_MODE: "pass,error,pass" });
  assert.equal(outcome.code, 0, outcome.stderr);
  const summary = onlySummary(outcome);
  assert.equal(summary.passes, 2);
  assert.equal(summary.errors, 1);
  assert.deepEqual(runsOf(summary).map((r) => r.outcome), ["pass", "error", "pass"]);
});

test("--runs replaces runs, and \"all\" follows it", () => {
  const dir = makeScenario(validScenario({ runs: 5 }));
  const outcome = runner([dir, "--runs", "2"]);
  assert.equal(outcome.code, 0, outcome.stderr);
  assert.equal(outcome.log.length, 2);
  assert.equal(onlySummary(outcome).required_passes, 2);
});

test("--runs below a numeric required_passes is refused before anything runs", () => {
  const dir = makeScenario(validScenario({ runs: 5, required_passes: 3 }));
  const outcome = runner([dir, "--runs", "2"]);
  assert.equal(outcome.code, 2);
  assert.match(outcome.stderr, /required_passes 3 is more than --runs 2/);
  assert.equal(outcome.log.length, 0);
});

test("--dry-run validates and prices scenarios without starting an agent", () => {
  const dir = makeScenario(validScenario({ runs: 3 }));
  const outcome = runner([dir, "--dry-run"]);
  assert.equal(outcome.code, 0, outcome.stderr);
  assert.equal(outcome.log.length, 0);
  assert.match(outcome.stdout, /test-scenario: 3 run\(s\), 3 must pass; per run 30 turns, 600s, \$0\.50; worst case \$1\.50 \(batch cap \$1\.50\)/);
  assert.ok(!fs.existsSync(outcome.out), "a dry run writes no results");
});

test("bad options, unknown scenarios, invalid scenarios and a missing claude exit 2", () => {
  const dir = makeScenario(validScenario());
  assert.equal(runner([dir, "--concurrency", "5"]).code, 2);
  assert.equal(runner([dir, "--runs", "0"]).code, 2);
  assert.equal(runner([dir, "--bogus"]).code, 2);
  const unknown = runner(["no-such-scenario"]);
  assert.equal(unknown.code, 2);
  assert.match(unknown.stderr, /unknown scenario "no-such-scenario"/);
  const invalid = runner([makeScenario(validScenario({ runs: 0 }))]);
  assert.equal(invalid.code, 2);
  assert.match(invalid.stderr, /"runs" must be a whole number/);
  const work = makeTree({});
  const missing = childProcess.spawnSync(process.execPath, [RUN, "--claude", path.join(work, "nope"), "--out", work, dir], { encoding: "utf8" });
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /pass --claude PATH/);
});

test("a relative --claude path still works from inside the workspace", () => {
  const dir = makeScenario(validScenario({ runs: 1 }));
  const work = makeTree({});
  const result = childProcess.spawnSync(
    process.execPath,
    [RUN, "--claude", path.relative(REPO, FAKE), "--out", path.join(work, "results"), dir],
    { cwd: REPO, encoding: "utf8" },
  );
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  assert.match(result.stdout, /test-scenario: proven/);
});

test("--help prints usage and exits 0", () => {
  const outcome = runner(["--help"]);
  assert.equal(outcome.code, 0);
  assert.match(outcome.stdout, /^Usage: npm run eval:agents/);
});

test("results folders are never overwritten", () => {
  const out = makeTree({});
  const now = new Date("2026-12-12T17:46:05Z");
  const first = makeResultsDir(out, "x", now);
  const second = makeResultsDir(out, "x", now);
  assert.equal(path.basename(first), "20261212-174605Z-x");
  assert.equal(path.basename(second), "20261212-174605Z-x-2");
});

test("verifyIsolation names every leak", () => {
  const cwd = makeTree({});
  const clean = { cwd, plugins: [{ name: "specbound", path: REPO }, { name: "t", path: "builtin" }], mcp_servers: [] };
  assert.equal(verifyIsolation(clean, cwd, REPO), null);
  assert.match(verifyIsolation({ ...clean, mcp_servers: [{ name: "github" }] }, cwd, REPO) ?? "", /MCP servers loaded: github/);
  assert.match(verifyIsolation({ ...clean, memory_paths: { auto: "/x" } }, cwd, REPO) ?? "", /memory loaded: auto/);
  assert.match(verifyIsolation({ ...clean, cwd: "/elsewhere" }, cwd, REPO) ?? "", /ran in \/elsewhere/);
  assert.match(verifyIsolation({ ...clean, plugins: [] }, cwd, REPO) ?? "", /plugin under test did not load/);
  assert.match(verifyIsolation(undefined, cwd, REPO) ?? "", /no startup event/);
});
