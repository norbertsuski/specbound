// npm run eval:agents: runs agent scenarios a set number of times and counts the passes.
// A repo-only test aid; never imported by the specbound CLI. See fixtures/scenarios/README.md.
//
// Exit 0: every scenario proven. Exit 1: a scenario was not proven.
// Exit 2: did not run (bad option, invalid scenario, no claude, batch cut short).
import * as childProcess from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import * as util from "node:util";
import { interruptAll, killAll } from "./agent.ts";
import { runScenario, type ScenarioResult } from "./batch.ts";
import { makeResultsDir, money, provenance, runLine, verdictLine, writeSummary } from "./results.ts";
import { listScenarios, loadScenario, MAX_RUNS, requiredFor, ScenarioError, type Scenario } from "./scenario.ts";
import { liveWorkspaces, removeAllWorkspaces } from "./workspace.ts";

const EXIT_PROVEN = 0;
const EXIT_NOT_PROVEN = 1;
const EXIT_NOT_RUN = 2;
const MAX_CONCURRENCY = 4;
/**
 * One Ctrl-C can arrive twice: from the terminal and again forwarded by npm. A second
 * SIGINT within this window is the same key press, not a request to quit now.
 */
const REPEAT_WINDOW_MS = 1000;

/** Set from --keep-workspaces once the options are read; a forced quit honours it. */
let keepWorkspaces = false;

/**
 * Ends everything at once: kills the agents, removes their workspaces (or says where kept
 * ones are) and exits without a summary. For a second Ctrl-C, SIGTERM, SIGHUP and crashes,
 * so no agent outlives the runner and keeps spending.
 */
function quitNow(why: string, code: number): never {
  process.stderr.write(`eval:agents: ${why}; agents stopped, no summary written\n`);
  killAll();
  try {
    if (keepWorkspaces) {
      for (const root of liveWorkspaces()) process.stderr.write(`  kept ${root}\n`);
    } else {
      removeAllWorkspaces();
    }
  } catch (error) {
    process.stderr.write(`eval:agents: cleanup failed: ${(error as Error).message}\n`);
  }
  process.exit(code);
}

const REPO = path.resolve(import.meta.dirname, "../..");
const SCENARIOS = path.join(REPO, "fixtures", "scenarios");

const USAGE = `Usage: npm run eval:agents -- [options] [scenario ...]

Runs agent scenarios from fixtures/scenarios/ (all of them when none is named) a set
number of times in isolated claude -p sessions, and reports how many runs passed.
A scenario is a folder name under fixtures/scenarios/ or a path to a scenario folder.

Options:
  --runs N               run each scenario N times instead of its "runs"
  --concurrency N        runs at once, 1-${MAX_CONCURRENCY} (default 1)
  --batch-budget-usd X   stop starting runs once a batch's estimated spend reaches X
  --model M              use this model instead of the scenario's
  --claude PATH          the claude executable (default: claude on PATH)
  --plugin-dir PATH      the plugin under test (default: this repo)
  --out DIR              where results go (default: .agent-runs/)
  --keep-workspaces      keep each run's working folder
  --dry-run              check the scenario files and show the worst-case spend; run nothing
  -h, --help             show this help

Live runs use your Claude login and count against its usage.
Exit 0: all proven. 1: a scenario was not proven. 2: did not run or was cut short.`;

function fail(message: string): number {
  process.stderr.write(`eval:agents: ${message}\n`);
  return EXIT_NOT_RUN;
}

function wholeNumber(value: string | undefined, name: string, min: number, max: number): number | string | undefined {
  if (value === undefined) return undefined;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) return `${name} must be a whole number from ${min} to ${max}`;
  return parsed;
}

/** A path for people to read: relative to the current folder when that is shorter. */
function shown(target: string): string {
  const relative = path.relative(process.cwd(), target);
  return relative !== "" && relative.length < target.length ? relative : target;
}

function resolveScenarioDir(arg: string): string {
  return arg.includes("/") || arg.includes(path.sep) ? path.resolve(arg) : path.join(SCENARIOS, arg);
}

async function main(argv: string[]): Promise<number> {
  let parsed;
  try {
    parsed = util.parseArgs({
      args: argv,
      strict: true,
      allowPositionals: true,
      options: {
        runs: { type: "string" },
        concurrency: { type: "string" },
        "batch-budget-usd": { type: "string" },
        model: { type: "string" },
        claude: { type: "string" },
        "plugin-dir": { type: "string" },
        out: { type: "string" },
        "keep-workspaces": { type: "boolean" },
        "dry-run": { type: "boolean" },
        help: { type: "boolean", short: "h" },
      },
    });
  } catch (error) {
    return fail(`${(error as Error).message}\n\n${USAGE}`);
  }
  const { values, positionals } = parsed;
  if (values.help) {
    process.stdout.write(`${USAGE}\n`);
    return EXIT_PROVEN;
  }

  const runsOption = wholeNumber(values.runs, "--runs", 1, MAX_RUNS);
  if (typeof runsOption === "string") return fail(runsOption);
  const concurrency = wholeNumber(values.concurrency, "--concurrency", 1, MAX_CONCURRENCY) ?? 1;
  if (typeof concurrency === "string") return fail(concurrency);
  let budgetOption: number | undefined;
  if (values["batch-budget-usd"] !== undefined) {
    budgetOption = Number(values["batch-budget-usd"]);
    if (!Number.isFinite(budgetOption) || budgetOption <= 0) return fail("--batch-budget-usd must be a number above 0");
  }
  if (values.model !== undefined && values.model.trim() === "") return fail("--model must not be empty");

  // Pick and validate every scenario before any agent starts.
  const dirs = positionals.length > 0 ? positionals.map(resolveScenarioDir) : listScenarios(SCENARIOS);
  if (dirs.length === 0) return fail(`no scenarios found in ${shown(SCENARIOS)}`);
  const scenarios: Scenario[] = [];
  const problems: string[] = [];
  for (const dir of dirs) {
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
      problems.push(`unknown scenario "${path.basename(dir)}": no folder at ${dir}`);
      continue;
    }
    try {
      const scenario = loadScenario(dir);
      const runs = runsOption ?? scenario.runs;
      if (requiredFor(scenario, runs) > runs) {
        problems.push(`${scenario.id}: required_passes ${String(scenario.requiredPasses)} is more than --runs ${runs}`);
      }
      const cap = budgetOption ?? scenario.limits.batchBudgetUsd;
      if (cap < scenario.limits.maxBudgetUsd) {
        problems.push(`${scenario.id}: batch budget ${cap} is below max_budget_usd ${scenario.limits.maxBudgetUsd}, so no run could start`);
      }
      scenarios.push(scenario);
    } catch (error) {
      problems.push(error instanceof ScenarioError ? error.message : String(error));
    }
  }
  if (problems.length > 0) return fail(problems.join("\n"));

  if (values["dry-run"]) {
    for (const scenario of scenarios) {
      const runs = runsOption ?? scenario.runs;
      const cap = budgetOption ?? scenario.limits.batchBudgetUsd;
      const worst = Math.min(runs * scenario.limits.maxBudgetUsd, cap);
      process.stdout.write(
        `${scenario.id}: ${runs} run(s), ${requiredFor(scenario, runs)} must pass; ` +
          `per run ${scenario.limits.maxTurns} turns, ${scenario.limits.timeoutSeconds}s, ${money(scenario.limits.maxBudgetUsd)}; ` +
          `worst case ${money(worst)} (batch cap ${money(cap)})\n`,
      );
    }
    process.stdout.write(`eval:agents: ${scenarios.length} scenario(s) valid; dry run, nothing started\n`);
    return EXIT_PROVEN;
  }

  // A path is made absolute: each agent starts inside its workspace copy, where a
  // relative path would point nowhere. A bare name is looked up on PATH as usual.
  const claudeArg = values.claude ?? "claude";
  const claude = claudeArg.includes("/") || claudeArg.includes(path.sep) ? path.resolve(claudeArg) : claudeArg;
  const probe = childProcess.spawnSync(claude, ["--version"], { encoding: "utf8" });
  if (probe.error !== undefined || probe.status !== 0) {
    const reason = probe.error?.message ?? (probe.stderr.trim() || `exit ${String(probe.status)}`);
    return fail(`cannot run "${claude} --version" (${reason}). Install Claude Code or pass --claude PATH.`);
  }
  const pluginDir = path.resolve(values["plugin-dir"] ?? REPO);
  if (!fs.existsSync(path.join(pluginDir, ".claude-plugin", "plugin.json"))) {
    return fail(`${pluginDir} is not a plugin: .claude-plugin/plugin.json is missing`);
  }
  const outRoot = path.resolve(values.out ?? path.join(REPO, ".agent-runs"));
  const origin = provenance(pluginDir);
  process.stdout.write(`eval:agents: ${probe.stdout.trim()}; plugin ${origin.pluginVersion ?? "?"} at ${origin.commit?.slice(0, 7) ?? "no commit"}${origin.dirty ? " (uncommitted changes)" : ""}\n`);

  // Ctrl-C: stop the agents in flight, start no more runs, then report.
  // Ctrl-C again, SIGTERM or SIGHUP: kill the agents, remove their workspaces and quit.
  keepWorkspaces = values["keep-workspaces"] === true;
  process.on("SIGTERM", () => quitNow("stopped by SIGTERM", 143));
  process.on("SIGHUP", () => quitNow("stopped by SIGHUP", 129));
  let interrupts = 0;
  let firstInterruptAt = 0;
  process.on("SIGINT", () => {
    const now = Date.now();
    if (interrupts > 0 && now - firstInterruptAt < REPEAT_WINDOW_MS) return;
    interrupts += 1;
    if (interrupts > 1) quitNow("quitting now", 130);
    firstInterruptAt = now;
    process.stderr.write("\neval:agents: interrupted; finishing the runs in flight (Ctrl-C again to quit now)\n");
    interruptAll();
  });

  const results: ScenarioResult[] = [];
  for (const scenario of scenarios) {
    if (interrupts > 0) break;
    const runs = runsOption ?? scenario.runs;
    const batchBudgetUsd = budgetOption ?? scenario.limits.batchBudgetUsd;
    const dir = makeResultsDir(outRoot, scenario.id);
    process.stdout.write(`\n${scenario.id}: ${runs} run(s), ${requiredFor(scenario, runs)} must pass\n`);
    let result: ScenarioResult;
    try {
      result = await runScenario(scenario, {
        claude,
        pluginDir,
        runs,
        concurrency,
        batchBudgetUsd,
        model: values.model,
        keepWorkspaces: values["keep-workspaces"] === true,
        resultsDir: dir,
        interrupted: () => interrupts > 0,
        onRun: (record) => process.stdout.write(`  ${runLine(record, runs)}\n`),
      });
    } catch (error) {
      return fail(`${scenario.id}: could not run: ${(error as Error).message}`);
    }
    writeSummary(dir, result, origin, {
      concurrency,
      batchBudgetUsd,
      model: values.model,
      keepWorkspaces: values["keep-workspaces"] === true,
    });
    results.push(result);
    process.stdout.write(`${verdictLine(result)}\n  ${shown(dir)}\n`);
  }

  // A Ctrl-C that left nothing unfinished (every agent completed anyway) exits by verdict.
  if (results.length < scenarios.length || results.some((r) => r.verdict === "incomplete")) {
    return EXIT_NOT_RUN;
  }
  return results.every((r) => r.verdict === "proven") ? EXIT_PROVEN : EXIT_NOT_PROVEN;
}

/**
 * Error codes that mean the reader went away (`npm run eval:agents | head`). The batch
 * keeps going and still writes its summary; any other output failure is exit 2.
 * Same rule as guardOutput() in cli/src/output.ts.
 */
const READER_GONE: ReadonlySet<string> = new Set(["EPIPE", "ENOTCONN", "ECONNRESET"]);

// A failure outside main's promise chain (a timer, a stream) still means the checks did not
// run: stop the agents, clean up and exit 2, never 1.
for (const event of ["uncaughtException", "unhandledRejection"] as const) {
  process.on(event, (error: unknown) => {
    quitNow(`internal error: ${error instanceof Error ? error.message : String(error)}`, EXIT_NOT_RUN);
  });
}
for (const stream of [process.stdout, process.stderr]) {
  stream.on("error", (error: NodeJS.ErrnoException) => {
    if (!READER_GONE.has(error.code ?? "")) process.exitCode = EXIT_NOT_RUN;
  });
}

try {
  const code = await main(process.argv.slice(2));
  if (process.exitCode === undefined || process.exitCode === 0) process.exitCode = code;
} catch (error) {
  // An unexpected failure means the checks did not run: exit 2, never 1.
  process.stderr.write(`eval:agents: internal error: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = EXIT_NOT_RUN;
}
