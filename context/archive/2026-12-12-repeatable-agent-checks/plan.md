# Repeatable Agent Checks Implementation Plan

## Overview

Add a repo-only runner that runs an agent *scenario* a set number of times, counts the passes and saves the results. A scenario is a fixture folder, a prompt and a list of deterministic checks. Each run starts a fresh, isolated `claude -p` in a temporary copy of the fixture, then grades what the agent printed and what it changed on disk.

This is roadmap item F-03 (`context/foundation/sdd-core/roadmap.md`), PRD refs FR-005 and Success Criteria (Primary). It unlocks S-03, which must show that review blocks a change with a deliberately omitted must-have "in 10 of 10 repeated runs". F-03 ships the runner and two cheap read-only scenarios that prove it works; the must-have scenario belongs to S-03, because review cannot check requirements until then.

It settles the item's open unknown, "Where do repeated agent runs execute, and what usage cost is acceptable?":

- **Where:** locally, on demand, as `npm run eval:agents`. No CI job spends tokens; CI only validates scenario files with `--dry-run`.
- **Who pays and how much:** the maintainer's own Claude subscription login (no API key). Every run has a turn limit, a wall-clock timeout and a per-run budget, and every batch stops starting runs once its estimated total passes a cap set in the scenario.

## Current State Analysis

- Nothing in the repo starts an agent. `skills/sdd-project-run/references/eval-cases.md` holds 39 behaviour cases (`PS-*`, `VF-*`, `MR-*`, `IM-*`, `RP-*`, `LG-*`) whose "Given" is prose with no fixtures; only a person runs them. `scripts/validate-orchestration-evals.sh:13-17` says outright that it models the rules in bash and proves no agent behaviour.
- The `specbound` CLI cannot host a runner. `cli/check-offline.mjs:19-36` bans `child_process`, networking modules and `fetch(` in the shipped bundle, and the PRD (`prd.md` Guardrails and Quality requirements) promises the CLI works offline, sends no data and overwrites no file. An agent run breaks all three.
- The repo already keeps test aids outside the shipped bundle: `scripts/validate-tracing-samples.py:4-7` is "a test aid for this repo, not the CLI". Only `cli/src/main.ts` is a bundle entry (`cli/build.mjs:22`), so code under `scripts/` is never bundled.
- `fixtures/tracing/` already solves fixture hiding: markers are stored as `context/sdd.yml` and renamed to `.sdd.yml` in a temporary copy (`fixtures/tracing/README.md`), and `scripts/validate-structure.sh` section 14 rejects a real `.sdd.yml` under `fixtures/` or `skills/`.
- Node runs `.ts` files directly from 22.18 when they use only erasable syntax (`tsconfig.json` sets `erasableSyntaxOnly`). `tsconfig.json` includes only `cli/src` and `cli/test`; `npm test` runs `cli/test/*.test.ts` only.

## Desired End State

- `npm run eval:agents` runs every scenario under `fixtures/scenarios/`; `npm run eval:agents -- help-recommends-plan` runs one. Each run happens in its own temporary copy of the scenario's `workspace/`, with an isolated `claude -p` that loads only this repo's plugin.
- Each scenario ends with a verdict: `proven` (at least the required passes), `not-proven` (all runs done, too few passes) or `incomplete` (stopped by the batch budget). The runner exits 0 when every scenario is proven, 1 when one is not proven, and 2 when it could not run (bad arguments, an invalid scenario, no `claude`, or an incomplete batch).
- Results land in the gitignored `.agent-runs/<UTC time>-<scenario>/`: `summary.json` and `summary.md` (pass count, verdict, cost, turns, agent version, model, the repo commit and whether the tree was dirty), plus each run's raw transcript, stderr and list of changed files.
- `npm run eval:agents -- --dry-run` validates every scenario file and prints the worst-case spend without starting an agent; CI runs it on every pull request at no cost.
- Two scenarios ship and are proven in a live run: `help-recommends-plan` (`/sdd-help` names the next command and writes nothing) and `ps-01-no-root` (eval case PS-01).
- `npm test` covers the runner with a fake `claude`, so no test spends tokens.

Verify with the Testing Strategy below.

### Key Discoveries:

- With a subscription login, `--bare` is unusable: it accepts only `ANTHROPIC_API_KEY` or `apiKeyHelper` (`claude --help`, Claude Code 2.1.309). A fresh `CLAUDE_CONFIG_DIR` is unusable too: the login is tied to `~/.claude`, so a probe run returned `"result":"Not logged in · Please run /login"`.
- Live probes on 2.1.309 showed this flag set isolates a run while keeping the subscription login: `--setting-sources project --strict-mcp-config --settings '{"autoMemoryEnabled":false}' --plugin-dir <repo>`. The startup (`system`/`init`) event then listed only the plugin under test plus three built-in plugins (`cc-plugin-agents-md`, `cc-plugin-telemetry`, `cc-plugin-plugin-authoring`, each with `path: "builtin"`), `mcp_servers: []` and no `memory_paths`. The user's own plugins (claude-mem, caveman) and `~/.claude/CLAUDE.md` did not load. Plugin skills resolve as `/specbound:<skill>`.
- The init event carries `plugins`, `mcp_servers`, `memory_paths`, `cwd`, `model`, `claude_code_version` and `apiKeySource`. The final `result` event carries `is_error`, `subtype`, `result` (the final text), `num_turns`, `total_cost_usd`, `duration_ms`, `terminal_reason` and `permission_denials`. A not-logged-in run still has `subtype: "success"` but `is_error: true`, so `is_error` is the field that decides.
- `claude -p` waits 3 seconds for stdin and warns when none arrives. The runner must give it no stdin (`stdio: ["ignore", …]`).
- In `-p` mode with no permission mode set, calls that need approval are denied (Manual mode, 2.1.302+). `--permission-prompts none` also removes tools that need a human answer, such as `AskUserQuestion`. So each scenario must name its tools in `--allowedTools`.
- Ending a run with SIGTERM records no result for the turn in progress, while SIGINT ends it cleanly. A timeout therefore sends SIGINT first.
- `total_cost_usd` is a client-side estimate, and `--max-budget-usd` works on that estimate. On a subscription, it measures usage against plan limits, not money billed.
- `fixtures/tracing/README.md`: don't reuse a Change ID from this repo's roadmap in a fixture, and `/sdd-impl-review-ci` would match any `context/changes/**/plan.md` under `fixtures/`.

## What We're NOT Doing

- No `specbound` command, and no change to `cli/check-offline.mjs`, the CLI's promises or the bundle.
- No CI job that starts an agent, and no API-key secret. CI only runs `--dry-run`.
- No agent other than Claude Code: no Codex or Cursor adapter.
- No LLM judge and no `--json-schema` self-reported verdicts; checks are deterministic.
- No port of the other 38 eval cases, and no requirement or must-have scenario (that is S-03).
- No early stop when the required passes can no longer be reached, and no automatic retry of a run that errored (a rate-limit error is an error run).
- No change to any skill's behaviour, and no plugin version bump: nothing user-facing changes.
- No edits to `context/foundation/sdd-core/roadmap.md`; `/sdd-archive` closes F-03.

## Implementation Approach

A small TypeScript program in `scripts/agent-checks/`, run with plain `node` (22.18 or later), with zero dependencies. It calls the `claude` executable through `node:child_process` rather than the Agent SDK, which would add a large dependency that `validate-structure.sh` section 15 and the "zero runtime dependencies" decision rule out. The program is split so that scenario parsing, workspace handling and grading are pure and unit-tested (Phase 1), and the agent driver and batch loop are tested against a fake `claude` executable (Phase 2). Phase 3 adds the real scenarios, CI and validator wiring, docs and one live run.

## Critical Implementation Details

**Isolation is verified, not assumed.** Before grading, every run checks its init event: every plugin is either `path: "builtin"` or the plugin directory under test, `mcp_servers` is empty, `memory_paths` has no `auto` entry, and the realpath of `cwd` equals the realpath of the run's workspace (macOS temp paths start `/var` but resolve to `/private/var`). Any mismatch, or no init event at all, makes the run an `error` with reason `isolation`, never a pass. The runner removes `ANTHROPIC_API_KEY` from the child's environment so the subscription login is used, and records the init event's `apiKeySource`.

**Git fixtures must not use the user's git config.** When a scenario sets `"git": true`, the setup commands run with `GIT_CONFIG_GLOBAL=/dev/null` and `GIT_CONFIG_NOSYSTEM=1`, and pass `-c user.name=agent-checks -c user.email=agent-checks@example.invalid -c commit.gpgsign=false`. Otherwise a global signing key, hook path or template can prompt, fail or change the fixture.

**Timeout order and cost accounting.** At `timeout_seconds` send SIGINT, after 15 seconds SIGTERM, after 5 more SIGKILL. A run whose cost is unknown (timeout, crash, no result event) counts as its full `max_budget_usd` toward the batch cap, so the cap stays conservative. Runs already in flight finish when the cap is reached; only new runs stop.

## Phase 1: Scenario format and grading

### Overview

Define the scenario contract and implement everything that does not start an agent: loading and validating `scenario.json`, preparing a workspace, snapshotting it, and grading a finished run.

### Changes Required:

#### 1. Scenario contract

**File**: `fixtures/scenarios/README.md`

**Intent**: The single written contract for scenarios, in the style of `fixtures/tracing/README.md`: the folder layout, every `scenario.json` field with its default, the check types, run outcomes, verdicts, how to run, what a run costs, and the fixture hazards.

**Contract**: A scenario is `fixtures/scenarios/<id>/` holding `scenario.json` and a `workspace/` folder, which is copied as the run's working directory. `<id>` is the folder name, kebab-case. `scenario.json` (`schema_version: 1`):

- `description` (string, required); `prompt` (string, required).
- `runs` (integer 1–50, required); `required_passes` (integer from 1 to `runs`, or `"all"`; default `"all"`).
- `allowed_tools` (non-empty string array, required), passed to `--allowedTools`.
- `model` (string, optional), passed to `--model`; when absent the agent's default is used and recorded.
- `limits` (required): `max_turns` (integer ≥ 1, default 30), `timeout_seconds` (integer ≥ 1, default 600), `max_budget_usd` (number > 0, required), `batch_budget_usd` (number > 0, required).
- `hidden_files` (string array, default `[]`): workspace-relative paths stored without a leading dot and renamed with one in the run copy, such as `context/sdd.yml` → `context/.sdd.yml`. Each must exist and must not already start with a dot.
- `git` (boolean, default `false`): make the run copy a git repository with one commit of the fixture.
- `checks` (non-empty array), each one of:
  - `{"type": "output", "expect": "match" | "no-match", "pattern": "<regex>", "flags": "<optional JS flags>"}` against the final text of the run.
  - `{"type": "file", "path": "<workspace-relative>", "expect": "match" | "no-match", "pattern": "<regex>", "flags": "…"}`; the file must exist after the run, whichever `expect` is given.
  - `{"type": "no-writes"}`: no file added, changed or deleted in the workspace (`.git/` excluded).
  - `{"type": "writes-within", "paths": ["<prefix>", …]}`: every added, changed or deleted path lies under one of the prefixes, matched by whole path segments.

Unknown keys, unknown check types, invalid regexes, paths that are absolute or contain `..`, and symlinks inside `workspace/` are errors, so a typo can never quietly weaken a check.

#### 2. Scenario loader

**File**: `scripts/agent-checks/scenario.ts`

**Intent**: Read a scenario folder, validate it strictly against the contract and return a typed scenario with defaults filled in, or a list of errors that each name the scenario, the field and the problem.

**Contract**: `loadScenario(dir: string): Scenario` throws `ScenarioError` whose message lists every problem found, not just the first. `listScenarios(root: string): string[]` returns the scenario folders under `fixtures/scenarios/` in sorted order. The `Scenario` type is exported for the other modules.

#### 3. Workspace preparation and snapshots

**File**: `scripts/agent-checks/workspace.ts`

**Intent**: Copy a scenario's `workspace/` into a new temporary folder, apply the hidden-file renames, optionally set up git (see Critical Implementation Details), and take content snapshots so a run's file changes can be listed.

**Contract**: `prepareWorkspace(scenario): {root: string, cwd: string}` creates the folder with `fs.mkdtempSync(path.join(os.tmpdir(), "agent-check-"))`; `snapshot(cwd): Map<string, string>` maps each relative file path (excluding `.git/`) to its SHA-256; `diffSnapshots(before, after): {added, modified, deleted}` with each list sorted; `removeWorkspace(root)`.

#### 4. Grading

**File**: `scripts/agent-checks/grade.ts`

**Intent**: Decide a finished run's checks from its final text, its workspace and its snapshot diff. Every failed check gets a one-line reason a person can act on, such as `output: expected a match for /\/sdd-init/ but got none`.

**Contract**: `grade(checks, {outputText, cwd, changes}): {passed: boolean, results: {check, passed, reason?}[]}`. It is pure apart from reading files under `cwd`.

#### 5. Type checking and tests wiring

**File**: `tsconfig.json`, `package.json`

**Intent**: Typecheck the runner and run its tests with `npm test`.

**Contract**: Add `"scripts/agent-checks"` to `tsconfig.json` `include`. Change the `test` script to `node --test 'cli/test/*.test.ts' 'scripts/agent-checks/test/*.test.ts'`. Do not add any dependency, and add no `build`, `prepare` or install-style script (`validate-structure.sh` section 15).

#### 6. Unit tests

**File**: `scripts/agent-checks/test/scenario.test.ts`, `scripts/agent-checks/test/workspace.test.ts`, `scripts/agent-checks/test/grade.test.ts`

**Intent**: Cover the contract with scenarios built in temporary folders, never under `fixtures/`.

**Contract**: Cover at least: a minimal valid scenario gets its defaults; each missing required field, an unknown key, an unknown check type, a bad regex, `required_passes` above `runs`, a missing or already-dotted hidden file, a `..` path and a symlink in `workspace/` are each reported; the renames happen in the copy and never in the source; `git: true` gives a clean tree with one commit even when `GIT_CONFIG_GLOBAL` in the test's own environment points at a config with `commit.gpgsign=true`; a snapshot diff finds added, changed and deleted files and ignores `.git/`; each check passes and fails as specified; `writes-within` with prefix `a/b` rejects a change to `a/bc`.

### Success Criteria:

#### Automated Verification:

- Type checking passes: `npm run typecheck`
- All tests pass, including the new runner tests: `npm test`
- The bundle is unchanged: `npm run check:bundle`
- Repo validators pass: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh && python3 scripts/validate-tracing-samples.py`

#### Manual Verification:

- `fixtures/scenarios/README.md` reads as a complete contract: someone can write a valid scenario from it alone

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 2: Agent driver and batch runner

### Overview

Start `claude -p` with the isolation flags, enforce the limits, verify isolation, run batches with a budget cap and optional concurrency, write results, and expose it all as `npm run eval:agents`. Every test uses a fake `claude`.

### Changes Required:

#### 1. Agent driver

**File**: `scripts/agent-checks/agent.ts`

**Intent**: Run one agent session in a prepared workspace and report what happened: the init event, the result event, the exit code, whether it timed out, and where the transcript and stderr were written.

**Contract**: `runAgent(opts): Promise<AgentRun>`. The command line is the contract the isolation depends on:

```
<claude> -p <prompt> --output-format stream-json --verbose
  --no-session-persistence --permission-prompts none --permission-mode dontAsk
  --allowedTools <allowed_tools joined by ","> --setting-sources project --strict-mcp-config
  --settings {"autoMemoryEnabled":false} --plugin-dir <plugin dir>
  --max-turns <max_turns> --max-budget-usd <max_budget_usd> [--model <model>]
```

Start it with `cwd` set to the workspace, `stdio: ["ignore", "pipe", "pipe"]`, and the parent's environment minus `ANTHROPIC_API_KEY`. Stream stdout to `transcript.jsonl` and stderr to `stderr.txt` in the run's results folder, parsing stdout line by line for the `system`/`init` and `result` events; ignore lines that are not JSON. Apply the timeout signal order from Critical Implementation Details. `verifyIsolation(init, workspace, pluginDir): string | null` returns the reason when isolation is broken.

#### 2. Run outcome

**File**: `scripts/agent-checks/batch.ts`

**Intent**: Turn one agent session into an outcome, then run a scenario's batch.

**Contract**: A run is `error` with one reason, `timeout`, `agent-exit` (non-zero exit and no result event), `agent-error` (`is_error: true`, or a `subtype` other than `success`; the subtype and the first error text are kept), `isolation` or `no-result`. Otherwise it is graded and becomes `pass` or `fail`. Only `pass` counts toward `required_passes`. `runScenario(scenario, opts): Promise<ScenarioResult>` keeps up to `concurrency` runs going at once. Before starting each run it checks the batch's spend so far (known costs, plus `max_budget_usd` for each run with an unknown cost) against `batch_budget_usd`, and stops starting runs once that is reached. The verdict is `proven` when passes ≥ required; otherwise `incomplete` if fewer runs finished than requested, else `not-proven`. Each workspace is removed after its run unless `--keep-workspaces` is given.

#### 3. Results

**File**: `scripts/agent-checks/results.ts`

**Intent**: Save evidence for every run without overwriting anything, and give a person a one-screen summary.

**Contract**: The results folder is `<out>/<YYYYMMDD-HHMMSS>Z-<scenario id>/`, where `<out>` defaults to `<repo>/.agent-runs`. Create it with a non-recursive `mkdir` for the last segment, adding `-2`, `-3`, … if it exists. It holds `summary.json` (`schema_version: 1`), `summary.md` and `run-NN/{transcript.jsonl,stderr.txt,changes.txt}`. `changes.txt` has one `A|M|D<TAB>path` line per changed file. `summary.json` records: scenario id and the SHA-256 of its `scenario.json`; the prompt, runs requested and finished, passes, required, verdict and why the batch stopped; total estimated cost; the repo commit (`git rev-parse HEAD`) and whether the tree was dirty (`git status --porcelain` not empty); the plugin version from `.claude-plugin/plugin.json`; every distinct `claude_code_version`, `model` and `apiKeySource` seen; and the options used. Per run it records index, outcome, error reason, failed check reasons, cost, turns, duration, number of permission denials and the kept workspace path if any.

#### 4. Entry point and npm script

**File**: `scripts/agent-checks/run.ts`, `package.json`, `.gitignore`

**Intent**: The command a maintainer types. It picks scenarios, validates all of them before starting any agent, runs them one scenario after another, prints a line per finished run and a verdict line per scenario, and exits 0, 1 or 2.

**Contract**: `node scripts/agent-checks/run.ts [options] [scenario …]`, where a scenario is an id under `fixtures/scenarios/` or a path to a scenario folder, and none means all. Options, parsed with `node:util` `parseArgs` in strict mode:

- `--runs N` overrides `runs`; a numeric `required_passes` above `N` is an error.
- `--concurrency N`, 1–4, default 1.
- `--batch-budget-usd X` and `--model M` override the scenario.
- `--claude PATH`, default `claude` on PATH.
- `--plugin-dir PATH`, default the repo root (resolved from `import.meta.dirname`).
- `--out DIR`, `--keep-workspaces`, `--dry-run`, `-h`/`--help`.

`--dry-run` validates the scenarios and prints, for each, its runs, required passes, limits and worst-case spend (`min(runs × max_budget_usd, batch_budget_usd)`), then exits 0 without starting anything. A missing `claude` executable is exit 2 with a message naming `--claude`. Add the script `"eval:agents": "node scripts/agent-checks/run.ts"` to `package.json`, and `.agent-runs/` to the root `.gitignore`.

#### 5. Fake agent and runner tests

**File**: `scripts/agent-checks/test/fake-claude.mjs`, `scripts/agent-checks/test/runner.test.ts`

**Intent**: Test the driver and the batch loop end to end without spending tokens. The fake claude writes a JSON record of its argv, environment and start/end times to a log path given in its environment, then acts out a mode named by an environment variable.

**Contract**: The fake's modes: `pass` (init + result with given text), `write` (also writes a file into its cwd), `error` (result with `is_error: true`), `max-turns` (result with `subtype: "error_max_turns"`), `hang` (no result, exits on SIGINT), `breach` (init lists an extra non-builtin plugin), `no-init`, and `costly` (each result costs a set amount). The tests cover at least:

- The argv holds every isolation flag in the contract above, and `ANTHROPIC_API_KEY` is absent from the fake's environment.
- Each outcome and error reason is reached.
- A 1-second timeout ends a hanging run as `timeout` within the signal schedule.
- An isolation breach is never a pass.
- A cap smaller than the runs' total cost stops the batch as `incomplete` with exit 2.
- With `--concurrency 2`, at most two fakes overlap and runs do overlap.
- An existing results folder is never overwritten.
- `summary.json` holds the fields above.
- The exit codes 0, 1 and 2 come out as specified.
- `--dry-run` never starts the fake.
- `--runs 2` with `"all"` needs 2 passes.
- `--concurrency 5` and an unknown scenario are each exit 2.

### Success Criteria:

#### Automated Verification:

- Type checking passes: `npm run typecheck`
- All tests pass, including the fake-agent runner tests: `npm test`
- The bundle and offline guard are unchanged: `npm run check:bundle && npm run check:offline`
- `.agent-runs/` is ignored: `git check-ignore -q .agent-runs/x`
- Repo validators pass: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh && python3 scripts/validate-tracing-samples.py`

#### Manual Verification:

- `npm run eval:agents -- --help` and the per-run and verdict lines read clearly to a person who has not seen the code

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 3: First scenarios and wiring

### Overview

Ship two read-only scenarios, validate scenario files in CI at no cost, add validator checks, update the docs, and prove the runner with one live run.

### Changes Required:

#### 1. `/sdd-help` smoke scenario

**File**: `fixtures/scenarios/help-recommends-plan/scenario.json` and `fixtures/scenarios/help-recommends-plan/workspace/context/{sdd.yml,sdd.local.yml,foundation/recipe-box/prd.md,foundation/recipe-box/roadmap.md}`

**Intent**: A flat context root with one project that has a PRD and a roadmap whose Backlog Handoff has exactly one `ready` slice and no change folder yet. `/sdd-help`'s recommendation ladder, rule 5, must then name `/sdd-plan <that Change ID>`, and the skill must write nothing (`skills/sdd-help/SKILL.md` "Branch C" and "Read-only").

**Contract**: The prompt is `/specbound:sdd-help recipe-box`. Checks: output matches `/sdd-plan save-recipes`, plus `no-writes`. Set `hidden_files` to `["context/sdd.yml", "context/sdd.local.yml"]`. `sdd.yml` holds `layout: flat` and `sdd.local.yml` holds `audience: technical`, so no audience question is asked. Use the Change ID `save-recipes`, which is not in this repo's roadmap. Settings: `allowed_tools` `["Read", "Glob", "Grep", "Bash"]` (the skill probes with `find`/`ls`; the run is in a temporary copy), `model` `"sonnet"`, `runs` 3, `required_passes` `"all"`, `max_turns` 30, `timeout_seconds` 300, `max_budget_usd` 0.5, `batch_budget_usd` 1.5. The PRD and roadmap are minimal but follow the shapes in `skills/sdd-shape/references/prd-schema.md` and `skills/sdd-roadmap/SKILL.md`, with the At a glance table and the `## Backlog Handoff` table.

#### 2. PS-01 scenario

**File**: `fixtures/scenarios/ps-01-no-root/scenario.json` and `fixtures/scenarios/ps-01-no-root/workspace/README.md`

**Intent**: Port eval case PS-01 (`eval-cases.md`): with no context root, `/sdd-project-run --status` reports stage `uninitialized`, recommends `/sdd-init` and writes nothing.

**Contract**: The workspace holds only a one-line `README.md`. The prompt is `/specbound:sdd-project-run --status`. Checks: output matches `uninitialized` (flag `i`), output matches `/sdd-init`, plus `no-writes`. Same limits, model and tools as the smoke scenario.

#### 3. CI

**File**: `.github/workflows/validate.yml`

**Intent**: Validate every scenario file on every pull request without starting an agent.

**Contract**: In the `cli` job, after `npm run check:offline`, add `- run: npm run eval:agents -- --dry-run`.

#### 4. Validator checks

**File**: `scripts/validate-structure.sh`

**Intent**: Keep the runner's guarantees from drifting.

**Contract**: Extend section 14's `find` to also reject `.sdd.local.yml` under `fixtures/` and `skills/`. Add a section 17, "agent checks stay repo-only", that fails when:

- `.gitignore` lacks a `.agent-runs/` line;
- anything under `cli/src` mentions `agent-checks`, so the runner could never be bundled;
- `package.json` has no `eval:agents` script;
- the CI file lacks `run: npm run eval:agents -- --dry-run`;
- a folder under `fixtures/scenarios/` has no `scenario.json` or no `workspace/`.

Mutation-test each new check by breaking it once by hand and seeing it fail.

#### 5. Docs

**File**: `CLAUDE.md`, `README.md`, `skills/sdd-project-run/references/eval-cases.md`, `scripts/validate-orchestration-evals.sh`

**Intent**: Tell maintainers the runner exists, what it costs and where results go, and link the written cases to the runnable ones.

**Contract**:

- `CLAUDE.md`: in Layout, add `scripts/agent-checks/` (repo-only runner, never bundled), `fixtures/scenarios/` and the gitignored `.agent-runs/`. In Validate, the npm line gains `npm run eval:agents -- --dry-run`, and add one sentence that live runs (`npm run eval:agents`) are on demand and use the maintainer's Claude login.
- `README.md` Contributing: add a short paragraph with the same facts.
- `eval-cases.md`: one sentence under the intro naming the cases that have a runnable scenario (`PS-01` → `fixtures/scenarios/ps-01-no-root`) and the command. Do not change any table row: section 11 of `validate-structure.sh` greps them.
- `validate-orchestration-evals.sh`: update only the header comment that says nothing runs the cases, so it points at `npm run eval:agents`. The printed header line and every check stay unchanged.

### Success Criteria:

#### Automated Verification:

- Both scenario files are valid: `npm run eval:agents -- --dry-run`
- Type checking and tests pass: `npm run typecheck && npm test`
- The bundle and offline guard are unchanged: `npm run check:bundle && npm run check:offline`
- Repo validators pass, including the new section 17: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh && python3 scripts/validate-tracing-samples.py`

#### Manual Verification:

- A live run of both scenarios is `proven` (3 of 3 each) and stays within their batch budgets: `npm run eval:agents`. If one is not proven, read its transcripts. Fix a runner defect here; record a skill behaviour gap in `follow-ups/` without weakening the check.
- `summary.md` of the live run is enough on its own to tell what ran, on which commit and model, and why each run passed or failed

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Testing Strategy

### Unit Tests:

- Scenario validation: every required field, every error path, defaults, strictness (unknown keys and check types), regex compilation, path safety, symlinks.
- Workspace: hidden-file renames only in the copy; git setup immune to the user's git config; snapshot diff of added, changed and deleted files with `.git/` ignored.
- Grading: each check type in both directions, a missing file, the prefix-boundary rule of `writes-within`, readable reasons.

### Integration Tests:

- The runner against `fake-claude.mjs`: the isolation argv and environment, every outcome and error reason, the timeout signal schedule, isolation breach, the batch budget cap, concurrency bounds, results layout and no overwrite, `summary.json` fields, exit codes, `--dry-run` and option validation.

### Manual Testing Steps:

1. `npm run eval:agents -- --dry-run` lists both scenarios with their worst-case spend.
2. `npm run eval:agents` runs both live; check that both are `proven`, and read `summary.md`.
3. `npm run eval:agents -- help-recommends-plan --runs 1 --keep-workspaces`, then open the kept workspace and transcript to confirm what the agent saw.

## Performance Considerations

A live batch is slow and costs usage: a read-only skill run takes about a minute, so the shipped scenarios take roughly 6 minutes in sequence. `--concurrency` up to 4 shortens long batches at the risk of rate-limit errors, which count as error runs. Per-run limits and the batch cap bound the spend; a batch's worst case is `min(runs × max_budget_usd, batch_budget_usd)` plus the runs still in flight when the cap is reached.

## Migration Notes

None. Nothing user-facing changes, and existing `context/` folders, skills and the CLI are untouched.

## References

- Roadmap item: `context/foundation/sdd-core/roadmap.md` (F-03, and S-03 which it unlocks)
- PRD: `context/foundation/sdd-core/prd.md` (FR-005, Success Criteria: Primary, Guardrails)
- Written behaviour cases: `skills/sdd-project-run/references/eval-cases.md`
- Fixture conventions: `fixtures/tracing/README.md`; validator sections 14–16: `scripts/validate-structure.sh`
- CLI offline guard: `cli/check-offline.mjs`; prior decisions: `context/archive/2026-12-12-cli-base/plan-brief.md`
- Headless Claude Code: code.claude.com/docs/en/headless.md and cli-reference.md, checked against `claude --help` on 2.1.309

## Review Addendum (2026-12-12)

Triage of `reviews/impl-review-1.md` changed these contracts; they supersede the matching lines above.

- **Plugin under test:** each run's `--plugin-dir` is a fresh copy of the plugin's Claude Code parts (`.claude-plugin/`, `skills/`, `commands/`, `agents/`, `hooks/` and the like) inside the run's temporary folder. A run that changes that copy is an `isolation` error. Provenance (commit, dirty, version) still comes from the real plugin folder.
- **Environment:** the child drops these:
  - the prefixes `ANTHROPIC_`, `CLAUDE` (a host Claude Code session's variables), `AWS_`, `AZURE_`, `GOOGLE_`, `GCLOUD_`, `CLOUDSDK_`, `GIT_` and `SSH_`;
  - names containing `SECRET`, `TOKEN`, `PASSWORD`, `PASSWD`, `PASSPHRASE`, `CREDENTIAL` or `WEBHOOK`;
  - names ending in `_KEY`, `_PAT`, `_PWD`, `_AUTH`, `_DSN` or `AUTH_CONFIG`;
  - `DATABASE_URL`, `REDIS_URL` and `MONGODB_URI`.

  It keeps `CLAUDE_CONFIG_DIR` and `CLAUDE_CODE_OAUTH_TOKEN`, which are the Claude login. A plugin whose symlinks point outside it is refused; links are copied verbatim.
- **Isolation check:** the startup event must list `mcp_servers` as an array (fail closed), and *any* `memory_paths` key fails the check, not just `auto`. Claude Code 2.1.309 never reports `memory_paths`, so in practice memory isolation rests on `autoMemoryEnabled:false`; the check only fires if a future version reports memory. The built-in plugins that loaded are recorded in `summary.json` (`agent.builtin_plugins`).
- **Error reasons:** two are added. `io` means the transcript or stderr could not be saved. `interrupted` means Ctrl-C cut the run short before it passed.
- **Ctrl-C:** an interrupted batch records `stop_reason: "interrupted"` and the verdict `incomplete` unless it is already proven. One key press can arrive twice (terminal and npm), so a repeat within 1 s is ignored. A later second press kills the agents, removes their workspaces and exits 130 without a summary.
- **Exit codes:** an unexpected failure exits 2, including one outside `main`, and a closed output pipe does not stop the batch. A Ctrl-C that every agent finished through anyway exits by verdict. SIGTERM exits 143 and SIGHUP 129, through the same quit path as a second Ctrl-C (kill the agents, remove or list the workspaces).
- **Agent exit:** the run ends when the agent exits. Its output gets 2 s to drain, after which pipes still held by something the agent started are closed. The timeout covers the agent, not its tools' children.
- **Validation:** `prompt` may not start with `-`, and `prompt`, `model` and `allowed_tools` may not contain a NUL byte. `limits.timeout_seconds` is at most 3600, and a `hidden_files` entry may not repeat. `file_sha256` is taken when the scenario is loaded.
- **help-recommends-plan:** the output check is `Next move\W+/sdd-plan save-recipes` (flag `i`), so quoting the roadmap's Backlog Handoff row no longer passes.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Scenario format and grading

#### Automated

- [x] 1.1 Type checking passes: `npm run typecheck` — 36b6032
- [x] 1.2 All tests pass, including the new runner tests: `npm test` — 36b6032
- [x] 1.3 The bundle is unchanged: `npm run check:bundle` — 36b6032
- [x] 1.4 Repo validators pass — 36b6032

#### Manual

- [x] 1.5 Scenario README reads as a complete contract — 36b6032

### Phase 2: Agent driver and batch runner

#### Automated

- [x] 2.1 Type checking passes: `npm run typecheck` — 2d7251c
- [x] 2.2 All tests pass, including the fake-agent runner tests: `npm test` — 2d7251c
- [x] 2.3 The bundle and offline guard are unchanged — 2d7251c
- [x] 2.4 `.agent-runs/` is ignored — 2d7251c
- [x] 2.5 Repo validators pass — 2d7251c

#### Manual

- [x] 2.6 Help text and run lines read clearly — 2d7251c

### Phase 3: First scenarios and wiring

#### Automated

- [x] 3.1 Both scenario files are valid: `npm run eval:agents -- --dry-run` — 89fad8e
- [x] 3.2 Type checking and tests pass — 89fad8e
- [x] 3.3 The bundle and offline guard are unchanged — 89fad8e
- [x] 3.4 Repo validators pass, including the new section 17 — 89fad8e

#### Manual

- [x] 3.5 A live run of both scenarios is proven within budget — 89fad8e
- [x] 3.6 The live run's summary.md is self-explanatory — 89fad8e
