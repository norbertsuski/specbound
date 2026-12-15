// End-to-end tests of the runner against fake-claude.mjs, so no test spends tokens.
import * as assert from "node:assert/strict";
import * as childProcess from "node:child_process";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { after, test } from "node:test";
import { agentEnv, runAgent, verifyIsolation } from "../agent.ts";
import { classify } from "../batch.ts";
import { makeResultsDir } from "../results.ts";
import { cleanup, makeScenario, makeTree, validScenario } from "./helpers.ts";

// Stop stray processes first: cleanup deletes the logs their pids are read from.
after(() => {
  killStragglers();
  cleanup();
});

const HERE = import.meta.dirname;
const RUN = path.resolve(HERE, "..", "run.ts");
const FAKE = path.join(HERE, "fake-claude.mjs");
const REPO = path.resolve(HERE, "..", "..", "..");

interface LogEntry {
  mode: string;
  argv: string[];
  cwd: string;
  apiKeySet: boolean;
  envKeys: string[];
  pluginParts: string[] | null;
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
  const outcome = runner([dir], {
    GITHUB_TOKEN: "secret",
    AWS_SECRET_ACCESS_KEY: "secret",
    ANTHROPIC_AUTH_TOKEN: "secret",
    CLAUDE_CODE_USE_BEDROCK: "1",
    MY_SERVICE_PASSWORD: "secret",
    CLAUDE_CODE_OAUTH_TOKEN: "the-users-login",
    AGENT_CHECKS_HARMLESS: "kept",
  });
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
  for (const key of ["GITHUB_TOKEN", "AWS_SECRET_ACCESS_KEY", "ANTHROPIC_AUTH_TOKEN", "CLAUDE_CODE_USE_BEDROCK", "MY_SERVICE_PASSWORD"]) {
    assert.ok(!entry.envKeys.includes(key), `${key} must not reach the agent`);
  }
  for (const key of ["CLAUDE_CODE_OAUTH_TOKEN", "AGENT_CHECKS_HARMLESS", "PATH", "HOME"]) {
    assert.ok(entry.envKeys.includes(key), `${key} must reach the agent`);
  }
  // The agent loads a per-run copy of only the parts of the plugin Claude Code reads.
  const pluginDir = entry.argv[entry.argv.indexOf("--plugin-dir") + 1];
  assert.equal(pluginDir, path.join(path.dirname(entry.cwd), "plugin"));
  assert.deepEqual(entry.pluginParts, [".claude-plugin", "skills"]);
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
  assert.equal(summary.runs_requested, 2);
  assert.equal(summary.runs_finished, 2);
  assert.equal(summary.fails, 0);
  assert.equal(summary.errors, 0);
  const scenario = summary.scenario as Record<string, unknown>;
  assert.equal(scenario.id, "test-scenario");
  assert.equal(scenario.prompt, "/specbound:sdd-help");
  const fileSha = crypto.createHash("sha256").update(fs.readFileSync(path.join(dir, "scenario.json"))).digest("hex");
  assert.equal(scenario.file_sha256, fileSha);
  assert.deepEqual(summary.options, {
    concurrency: 1,
    batch_budget_usd: 1.5,
    model: null,
    allowed_tools: ["Read", "Glob"],
    max_turns: 30,
    timeout_seconds: 600,
    max_budget_usd: 0.5,
    keep_workspaces: false,
  });
  const first = runsOf(summary)[0] as Record<string, unknown>;
  assert.equal(first.index, 1);
  assert.equal(first.outcome, "pass");
  assert.equal(first.error_reason, null);
  assert.equal(first.cost_usd, 0.01);
  assert.equal(first.turns, 2);
  assert.equal(typeof first.duration_ms, "number");
  assert.equal(first.permission_denials, 0);
  assert.equal(first.changed_files, 0);
  assert.equal(first.workspace, null);
  const plugin = summary.plugin as Record<string, unknown>;
  assert.equal(plugin.version, JSON.parse(fs.readFileSync(path.join(REPO, ".claude-plugin/plugin.json"), "utf8")).version);
  assert.match(String(plugin.commit), /^[0-9a-f]{40}$/);
  assert.equal(typeof plugin.dirty, "boolean");
  assert.deepEqual(summary.agent, {
    claude_code_versions: ["9.9.9"],
    models: ["fake-model"],
    api_key_sources: ["none"],
    builtin_plugins: ["cc-plugin-telemetry"],
  });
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

test("a timeout ends the agent's tool children too, not just the agent", { timeout: 30_000 }, async () => {
  const cwd = makeTree({});
  const results = makeTree({});
  const logFile = path.join(results, "fake.log");
  const previous = { mode: process.env.FAKE_CLAUDE_MODE, log: process.env.FAKE_CLAUDE_LOG };
  process.env.FAKE_CLAUDE_MODE = "tree";
  process.env.FAKE_CLAUDE_LOG = logFile;
  let tool: number | undefined;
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
      timeoutSeconds: 2,
      transcriptFile: path.join(results, "t.jsonl"),
      stderrFile: path.join(results, "e.txt"),
      graceMs: { term: 500, kill: 500 },
    });
    assert.equal(run.timedOut, true);
    const entry = fs.readFileSync(logFile, "utf8").trim().split("\n").map((line) => JSON.parse(line) as { grandchild?: number });
    tool = entry.find((e) => typeof e.grandchild === "number")?.grandchild;
    assert.ok(tool, "the fake started a tool child");
    // The child ignores SIGINT and SIGTERM, so only the group kill after the agent's exit can end it.
    const deadline = Date.now() + 5_000;
    while (alive(tool) && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(alive(tool), false, "the tool child outlived the timed-out agent");
  } finally {
    if (tool !== undefined && alive(tool)) process.kill(tool, "SIGKILL");
    for (const [key, value] of [["FAKE_CLAUDE_MODE", previous.mode], ["FAKE_CLAUDE_LOG", previous.log]] as const) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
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
  const dir = makeScenario(validScenario({ runs: 3, limits: { max_budget_usd: 1, batch_budget_usd: 2.5 } }));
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
  const outcome = runner([dir, "--batch-budget-usd", "1.5"], { FAKE_CLAUDE_COST: "1" });
  assert.equal(outcome.code, 2);
  assert.equal(onlySummary(outcome).runs_finished, 1);
});

test("a run starts only when spent plus every run in flight plus the new one fits the cap", () => {
  // Concurrency 3, per run 1, cap 2: a third run would risk 3 > 2, so at most two overlap.
  const dir = makeScenario(validScenario({ runs: 4, limits: { max_budget_usd: 1, batch_budget_usd: 2 } }));
  const outcome = runner([dir, "--concurrency", "3"], { FAKE_CLAUDE_COST: "0.01", FAKE_CLAUDE_DELAY_MS: "400" });
  const spans = outcome.log.map((e) => [e.started, e.ended ?? e.started] as const);
  let most = 0;
  for (const [start] of spans) most = Math.max(most, spans.filter(([s, e]) => s <= start && start < e).length);
  assert.equal(most, 2, `no more than cap / per-run runs may overlap\n${outcome.stderr}`);
  const summary = onlySummary(outcome);
  assert.ok((summary.spent_usd as number | undefined ?? 0) <= 2);
});

test("a batch cap below the per-run cap is refused, in the scenario and as an option", () => {
  const bad = makeScenario(validScenario({ limits: { max_budget_usd: 1, batch_budget_usd: 0.5 } }));
  const refused = runner([bad, "--dry-run"]);
  assert.equal(refused.code, 2);
  assert.match(refused.stderr, /batch_budget_usd.*at least.*max_budget_usd/);
  const ok = makeScenario(validScenario({ limits: { max_budget_usd: 1, batch_budget_usd: 3 } }));
  const override = runner([ok, "--dry-run", "--batch-budget-usd", "0.5"]);
  assert.equal(override.code, 2);
  assert.match(override.stderr, /below max_budget_usd/);
  assert.equal(runner([ok, "--dry-run", "--batch-budget-usd", "1"]).code, 0);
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
  assert.match(verifyIsolation({ ...clean, memory_paths: { project: "/x" } }, cwd, REPO) ?? "", /memory loaded: project/);
  assert.match(verifyIsolation({ ...clean, cwd: "/elsewhere" }, cwd, REPO) ?? "", /ran in \/elsewhere/);
  assert.match(verifyIsolation({ ...clean, plugins: [] }, cwd, REPO) ?? "", /plugin under test did not load/);
  assert.match(verifyIsolation(undefined, cwd, REPO) ?? "", /no startup event/);
  const { mcp_servers: _unused, ...noMcpList } = clean;
  assert.match(verifyIsolation(noMcpList, cwd, REPO) ?? "", /does not list its MCP servers/);
});

test("agentEnv keeps the Claude login and drops keys, providers, a host session and credentials", () => {
  const kept = {
    PATH: "/bin",
    HOME: "/home/x",
    PWD: "/work",
    OLDPWD: "/",
    TMPDIR: "/tmp/",
    USER: "x",
    SHELL: "/bin/zsh",
    LANG: "en_US.UTF-8",
    TERM: "xterm",
    XDG_CONFIG_HOME: "/home/x/.config",
    HTTPS_PROXY: "http://proxy:8080",
    CLAUDE_CONFIG_DIR: "/home/x/.claude",
    CLAUDE_CODE_OAUTH_TOKEN: "login",
  };
  const dropped = {
    ANTHROPIC_API_KEY: "k",
    ANTHROPIC_BASE_URL: "https://proxy.example",
    CLAUDE_CODE_USE_VERTEX: "1",
    CLAUDECODE: "1",
    CLAUDE_CODE_ENTRYPOINT: "desktop",
    CLAUDE_CODE_SESSION_ID: "s",
    CLAUDE_CODE_MESSAGING_SOCKET: "/tmp/sock",
    CLAUDE_EFFORT: "high",
    GOOGLE_APPLICATION_CREDENTIALS: "/key.json",
    AZURE_OPENAI_ENDPOINT: "x",
    GIT_DIR: "/repo/.git",
    SSH_AUTH_SOCK: "/tmp/agent",
    NPM_TOKEN: "t",
    db_password: "p",
    STRIPE_SECRET: "s",
    STRIPE_SECRET_KEY: "s",
    SECRET_KEY_BASE: "s",
    OPENAI_API_KEY: "o",
    OPENAI_KEY: "o",
    DATABASE_URL: "postgres://u:p@h/d",
    REDIS_URL: "redis://:p@h",
    GITHUB_PAT: "p",
    MYSQL_PWD: "p",
    GPG_PASSPHRASE: "p",
    NPM_CONFIG__AUTH: "a",
    DOCKER_AUTH_CONFIG: "{}",
    SLACK_WEBHOOK_URL: "https://hooks",
    MY_CREDENTIAL: "c",
    SENTRY_DSN: "https://k@sentry",
  };
  const env = agentEnv({ ...kept, ...dropped });
  assert.deepEqual(Object.keys(env).sort(), Object.keys(kept).sort());
});

test("classify reports a run whose evidence could not be saved as io", () => {
  const error = classify(
    { init: undefined, result: undefined, exitCode: 0, signal: null, timedOut: false, durationMs: 1, spawnError: undefined, ioError: "transcript: ENOSPC" },
    null,
  );
  assert.deepEqual(error, { reason: "io", detail: "could not save the run's evidence: transcript: ENOSPC" });
});

/** Temporary folders left by a runner whose TMPDIR was `tmp`. */
function leftovers(tmp: string): string[] {
  return fs.readdirSync(tmp).filter((name) => name.startsWith("agent-check-"));
}

test("a run that writes into the plugin is an isolation error and the checkout is untouched", () => {
  const dir = makeScenario(validScenario({ runs: 1 }));
  const tmp = makeTree({});
  const outcome = runner([dir], { FAKE_CLAUDE_MODE: "plugin-write", TMPDIR: tmp });
  assert.equal(outcome.code, 1, outcome.stderr);
  const run = runsOf(onlySummary(outcome))[0] as Record<string, unknown>;
  assert.equal(run.outcome, "error");
  assert.equal(run.error_reason, "isolation");
  assert.match(String(run.error_detail), /changed the plugin under test: A skills\/planted\.md/);
  assert.ok(!fs.existsSync(path.join(REPO, "skills", "planted.md")), "the real plugin is never written");
  assert.deepEqual(leftovers(tmp), []);
});

test("a run that leaves unreadable files is still graded and cleaned up", () => {
  const dir = makeScenario(validScenario({ runs: 2, checks: [{ type: "no-writes" }] }));
  const tmp = makeTree({});
  const outcome = runner([dir], { FAKE_CLAUDE_MODE: "lock,pass", TMPDIR: tmp });
  assert.equal(outcome.code, 1, outcome.stderr);
  const summary = onlySummary(outcome);
  assert.equal(summary.runs_finished, 2, "the batch went on after the odd run");
  const [locked, clean] = runsOf(summary) as Record<string, unknown>[];
  assert.equal(locked?.outcome, "fail");
  assert.match(String((locked?.failed_checks as string[])[0]), /no-writes: the run changed 2 file\(s\): A locked-dir\/, A locked\.txt/);
  assert.equal(clean?.outcome, "pass");
  assert.deepEqual(leftovers(tmp), []);
});

test("a transcript that cannot be saved marks the run instead of crashing", async () => {
  const cwd = makeTree({});
  const run = await runAgent({
    claude: FAKE,
    prompt: "x",
    cwd,
    pluginDir: REPO,
    allowedTools: ["Read"],
    maxTurns: 1,
    maxBudgetUsd: 0.1,
    model: undefined,
    timeoutSeconds: 10,
    transcriptFile: path.join(cwd, "missing", "t.jsonl"),
    stderrFile: path.join(cwd, "missing", "e.txt"),
  });
  assert.match(run.ioError ?? "", /ENOENT/);
  assert.ok(run.result, "the run itself still finished");
});

test("an unexpected failure exits 2 with an internal error, never 1", () => {
  const dir = makeScenario(validScenario({ runs: 1 }));
  const work = makeTree({ "not-a-folder": "x" });
  const result = childProcess.spawnSync(process.execPath, [RUN, "--claude", FAKE, "--out", path.join(work, "not-a-folder"), dir], {
    encoding: "utf8",
  });
  assert.equal(result.status, 2, result.stderr);
  assert.match(result.stderr, /eval:agents: internal error: /);
});

test("a reader that goes away does not stop the batch or its summary", () => {
  const dir = makeScenario(validScenario({ runs: 3 }));
  const work = makeTree({});
  const out = path.join(work, "results");
  const script = `"$0" "$@" | head -c 1 >/dev/null; exit "\${PIPESTATUS[0]}"`;
  const result = childProcess.spawnSync("bash", ["-c", script, process.execPath, RUN, "--claude", FAKE, "--out", out, dir], {
    encoding: "utf8",
    env: { ...process.env, FAKE_CLAUDE_COUNTER: path.join(work, "counter"), FAKE_CLAUDE_DELAY_MS: "100" },
  });
  assert.equal(result.status, 0, result.stderr);
  const folders = fs.readdirSync(out);
  assert.equal(folders.length, 1);
  const summary = JSON.parse(fs.readFileSync(path.join(out, folders[0] ?? "", "summary.json"), "utf8")) as Record<string, unknown>;
  assert.equal(summary.verdict, "proven");
});

interface Background {
  child: childProcess.ChildProcess;
  out: string;
  logFile: string;
  stderr: () => string;
  closed: Promise<number | null>;
}

/** Every background runner started below, and every fake log, so all are killed at the end. */
const started: number[] = [];
const fakeLogs: string[] = [];

function fakePids(logFile: string): number[] {
  if (!fs.existsSync(logFile)) return [];
  return fs
    .readFileSync(logFile, "utf8")
    .trim()
    .split("\n")
    .flatMap((line) => {
      const entry = JSON.parse(line) as { pid?: number; grandchild?: number };
      return [entry.pid, entry.grandchild].filter((pid): pid is number => typeof pid === "number");
    });
}

/** True when `pid` is still one of this suite's processes, so a reused pid is never killed. */
function ours(pid: number): boolean {
  const command = childProcess.spawnSync("ps", ["-o", "command=", "-p", String(pid)], { encoding: "utf8" }).stdout;
  return /fake-claude\.mjs|agent-checks\/run\.ts|^sleep 30/.test(command.trim());
}

/** Kills every runner and fake the tests started that is still running. */
function killStragglers(): void {
  for (const pid of [...started, ...fakeLogs.flatMap(fakePids)]) {
    if (!ours(pid)) continue;
    try {
      process.kill(pid, "SIGKILL");
    } catch {
      // Already gone.
    }
  }
}

/**
 * Starts a one-run batch of run.ts in the background with the fake in `mode`; resolves once
 * the fake runs. One run means every run has started before any signal arrives, and a
 * 5-second limit keeps a missed signal from hanging the test.
 */
async function backgroundRunner(tmp: string, mode: string, extra: string[] = []): Promise<Background> {
  const dir = makeScenario(validScenario({ runs: 1, limits: { max_budget_usd: 0.5, batch_budget_usd: 1.5, timeout_seconds: 5 } }));
  const work = makeTree({});
  const out = path.join(work, "results");
  const counter = path.join(work, "counter");
  const logFile = path.join(work, "fake.log");
  fakeLogs.push(logFile);
  const child = childProcess.spawn(process.execPath, [RUN, "--claude", FAKE, "--out", out, ...extra, dir], {
    env: { ...process.env, FAKE_CLAUDE_MODE: mode, FAKE_CLAUDE_COUNTER: counter, FAKE_CLAUDE_LOG: logFile, TMPDIR: tmp },
    stdio: ["ignore", "ignore", "pipe"],
  });
  if (child.pid !== undefined) started.push(child.pid);
  let stderr = "";
  child.stderr?.on("data", (chunk: Buffer) => (stderr += chunk.toString()));
  const closed = new Promise<number | null>((resolve) => child.on("close", (code) => resolve(code)));
  const deadline = Date.now() + 10_000;
  while (!fs.existsSync(counter)) {
    if (Date.now() > deadline) throw new Error("the fake never started");
    await sleep(20);
  }
  await sleep(300);
  return { child, out, logFile, stderr: () => stderr, closed };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function summaryIn(out: string): Record<string, unknown> {
  const folder = fs.readdirSync(out)[0] ?? "";
  return JSON.parse(fs.readFileSync(path.join(out, folder, "summary.json"), "utf8")) as Record<string, unknown>;
}

/** Asserts every fake the runner started is gone. */
async function assertAgentsGone(logFile: string): Promise<void> {
  const pids = fakePids(logFile);
  assert.ok(pids.length > 0, "the fake logged its pid");
  await sleep(200);
  for (const pid of pids) assert.equal(alive(pid), false, `agent ${pid} is still running`);
}

test("one Ctrl-C delivered twice (terminal and npm) still finishes gracefully", { timeout: 30_000 }, async () => {
  // slow-stop keeps the run in flight for 500 ms after the first SIGINT, so the duplicate
  // lands while the runner is still waiting, as it does under npm.
  const tmp = makeTree({});
  const { child, out, closed } = await backgroundRunner(tmp, "slow-stop");
  child.kill("SIGINT");
  await sleep(100);
  child.kill("SIGINT");
  assert.equal(await closed, 2);
  const summary = summaryIn(out);
  assert.equal(summary.stop_reason, "interrupted");
  assert.equal(summary.verdict, "incomplete");
  assert.equal((runsOf(summary)[0] as Record<string, unknown>).error_reason, "interrupted");
  assert.deepEqual(leftovers(tmp), []);
});

test("a second Ctrl-C quits at once, stopping agents and removing workspaces", { timeout: 30_000 }, async () => {
  // The stubborn fake ignores SIGINT, so the first press leaves its run in flight.
  const tmp = makeTree({});
  const { child, logFile, closed } = await backgroundRunner(tmp, "stubborn");
  child.kill("SIGINT");
  await sleep(2000);
  child.kill("SIGINT");
  assert.equal(await closed, 130);
  await assertAgentsGone(logFile);
  assert.deepEqual(leftovers(tmp), []);
});

test("SIGTERM to the runner stops its agents and removes their workspaces", { timeout: 30_000 }, async () => {
  const tmp = makeTree({});
  const { child, logFile, closed } = await backgroundRunner(tmp, "stubborn");
  child.kill("SIGTERM");
  assert.equal(await closed, 143);
  await assertAgentsGone(logFile);
  assert.deepEqual(leftovers(tmp), []);
});

test("a forced quit with --keep-workspaces says where the kept folders are", { timeout: 30_000 }, async () => {
  const tmp = makeTree({});
  const { child, logFile, stderr, closed } = await backgroundRunner(tmp, "stubborn", ["--keep-workspaces"]);
  child.kill("SIGHUP");
  assert.equal(await closed, 129);
  await assertAgentsGone(logFile);
  const kept = leftovers(tmp);
  assert.equal(kept.length, 1);
  assert.match(stderr(), new RegExp(`kept ${path.join(fs.realpathSync(tmp), kept[0] ?? "")}`));
});

test("a Ctrl-C that every agent finishes through anyway exits by verdict", { timeout: 30_000 }, async () => {
  const tmp = makeTree({});
  const { child, out, closed } = await backgroundRunner(tmp, "deaf-pass");
  child.kill("SIGINT");
  assert.equal(await closed, 0);
  const summary = summaryIn(out);
  assert.equal(summary.verdict, "proven");
  assert.equal(summary.stop_reason, "interrupted");
});

test("an agent's exit ends the run even when something it started holds the output", { timeout: 20_000 }, async () => {
  const cwd = makeTree({});
  const results = makeTree({});
  const logFile = path.join(results, "fake.log");
  const previous = { mode: process.env.FAKE_CLAUDE_MODE, log: process.env.FAKE_CLAUDE_LOG };
  process.env.FAKE_CLAUDE_MODE = "grandchild";
  process.env.FAKE_CLAUDE_LOG = logFile;
  fakeLogs.push(logFile);
  const begun = Date.now();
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
      timeoutSeconds: 10,
      transcriptFile: path.join(results, "t.jsonl"),
      stderrFile: path.join(results, "e.txt"),
      drainMs: 300,
    });
    assert.equal(run.timedOut, false);
    assert.equal(run.exitCode, 0);
    assert.ok(run.result, "the result written before the exit was kept");
    assert.ok(Date.now() - begun < 5_000, "the run did not wait for the lingering child");
  } finally {
    for (const [key, value] of [["FAKE_CLAUDE_MODE", previous.mode], ["FAKE_CLAUDE_LOG", previous.log]] as const) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
