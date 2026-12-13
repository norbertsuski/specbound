<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Repeatable Agent Checks

- **Plan**: context/changes/repeatable-agent-checks/plan.md (with its Review Addendum)
- **Scope**: Phases 1–3 of 3 (full plan), at 0b4295c (after the round-1 and round-2 fixes)
- **Date**: 2026-12-12
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical, 6 warnings, 4 observations

Final review, recorded as it stands: the operator chose no further fix rounds unless a finding is critical, and none is. Every finding is queued in `follow-ups/review-fixes.md`. Earlier rounds: `reviews/impl-review-1.md` and `reviews/impl-review-2.md`, both superseded by this report.

**Evidence:**

- **Plan drift:** nothing missing and no breach of "What We're NOT Doing" (`cli/`, `.claude-plugin/`, `context/foundation/` and every `SKILL.md` untouched; no `eval-cases.md` table row changed). Every drift is stricter than the plan. The plan-drift reviewer also mutation-tested the five section-17 checks again in a scratch copy, and each failed when broken.
- **Automated criteria:** `npm run typecheck`, `npm test` (139/139), `npm run check:bundle`, `npm run check:offline`, `git check-ignore -q .agent-runs/x`, `npm run eval:agents -- --dry-run`, and all three validators (structure, orchestration evals, tracing samples) pass.
- **Manual criteria:** all are confirmed by the operator. The live run was proven 3/3 per scenario on 89fad8e. Smokes were proven 1/1 on dab5d5a and on 0b4295c; the last one shows `apiKeySource: none`, the agent's own messaging socket and the recorded built-in plugins.
- **Reproduction hygiene:** every reproduction ran on a scratch copy with fake agents; no process, temp folder or repo change was left behind.

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | PASS    |
| Scope Discipline    | WARNING |
| Safety & Quality    | WARNING |
| Architecture        | PASS    |
| Pattern Consistency | WARNING |
| Success Criteria    | WARNING |

## Findings

### F1 — A symlinked `workspace/` folder makes runs write into the real fixture

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/agent-checks/scenario.ts:299, scripts/agent-checks/workspace.ts:85-90
- **Detail**: `loadScenario` checks `workspace/` with `statSync`, which follows links, and the symlink scan looks only inside the folder. `cpSync` then copies a top-level link as a link, so the run's cwd is the source folder.
  - Reproduced with `workspace -> ../shared-ws`, `git: true` and a writing fake: the dry run accepted it and the live run printed "proven".
  - The source gained `context/.sdd.yml`, a `.git/` and the agent's file.
  - The isolation cwd check passes because both realpaths match.
  - No shipped scenario does this.
- **Fix**: Use `lstatSync` on `workspace/` and reject a symlink (and make section 17 use `-d` on a non-link); add a test.
- **Decision**: ACCEPTED (deferred) — recorded as-is per operator decision; queued in follow-ups/review-fixes.md

### F2 — A forced quit or timeout SIGKILL orphans the agent's tool processes

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: scripts/agent-checks/run.ts:34-47, scripts/agent-checks/agent.ts:86-88, 221-225, 252; fixtures/scenarios/README.md (Run)
- **Detail**: `quitNow` and the last timeout step send SIGKILL to the agent process only. Agents are not process-group leaders, so a tool's child (for example a long `sleep` started by Bash) is reparented to PID 1 and keeps running. Reproduced: after `kill -TERM <runner>` the runner exited 143 and `sleep 31` survived. The README's "no agent outlives the runner" overstates this.
- **Fix A ⭐ Recommended**: Spawn agents `detached` and signal the whole group (`process.kill(-pid, sig)`) on every path, with SIGTERM and a short grace before SIGKILL.
  - Strength: Tool children die with their agent. The reason process groups were declined in round 1 (agents outliving a closed terminal) is now covered by the SIGHUP handler.
  - Tradeoff: If the runner itself is SIGKILLed, detached agents no longer receive the terminal's SIGHUP.
  - Confidence: MED — needs a fake that leaves a grandchild, on macOS and Linux.
  - Blind spot: How Claude Code itself reacts to SIGTERM mid-turn.
- **Fix B**: Keep the direct-child model, send SIGTERM with about 2 s grace before SIGKILL, and reword the README.
  - Strength: Smallest change; well-behaved agents stop their tools.
  - Tradeoff: A SIGKILLed or misbehaving agent still orphans its tools.
  - Confidence: HIGH — narrow edit.
  - Blind spot: None significant.
- **Decision**: ACCEPTED (deferred) — recorded as-is per operator decision; queued in follow-ups/review-fixes.md

### F3 — A backtracking scenario regex blocks the runner past Ctrl-C and SIGTERM

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/agent-checks/grade.ts:43-44, scripts/agent-checks/scenario.ts:117-131
- **Detail**: Grading runs synchronously on the main thread, and the runner's own signal handlers replace the default kill-on-signal. Reproduced with `^(a+)+$` against 38 `a`s plus `!`: the runner ignored 2× SIGINT and SIGTERM, only SIGKILL stopped it, and it wrote no summary and leaked its workspace. Scenario authors are trusted and the shipped patterns are safe.
- **Fix**: Match in a `vm` context with a timeout (or a Worker), and cap the text length.
- **Decision**: ACCEPTED (deferred) — recorded as-is per operator decision; queued in follow-ups/review-fixes.md

### F4 — `no-writes` and `writes-within` miss some writes

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/agent-checks/workspace.ts:193-223 (line 208)
- **Detail**: Three kinds of change go unseen:
  - `entry.name !== ".git"` skips a `.git` folder at any depth; the README documents only the root one;
  - empty folders are not recorded;
  - permission changes are not recorded.

  Reproduced: writing `docs/.git/notes.md`, `mkdir new-empty-dir` and `chmod 777 README.md` passed `no-writes` with an empty `changes.txt`. The snapshot also reads every file whole and synchronously, which blocks other runs' timers if an agent writes a large file.
- **Fix**: Skip only `<cwd>/.git`, record folders and file modes in the snapshot, and hash files by streaming.
- **Decision**: ACCEPTED (deferred) — recorded as-is per operator decision; queued in follow-ups/review-fixes.md

### F5 — The dry run's "worst case" can be one per-run budget short

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/agent-checks/batch.ts:190, scripts/agent-checks/run.ts:162, fixtures/scenarios/README.md ("What a run costs")
- **Detail**: A run starts while `spent + inFlight × perRun < cap`, so a batch can spend up to `cap + max_budget_usd`, even at concurrency 1. Reproduced: 3 runs at $0.50 against a $1.20 cap. The dry run printed $1.20, and the batch spent $1.50. The README blames runs in flight, but those are already reserved. The shipped scenarios are unaffected (runs × budget = cap).
- **Fix**: Start a run only if `spent + (active + 1) × perRun <= cap`, reject a cap below `max_budget_usd`, and correct the README.
- **Decision**: ACCEPTED (deferred) — recorded as-is per operator decision; queued in follow-ups/review-fixes.md

### F6 — Runner tests using `spawnSync` have no timeout

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: scripts/agent-checks/test/runner.test.ts:49, 350, 358, 509, 521
- **Detail**: The `runner()` helper and four direct `spawnSync` calls set no `timeout`, and `node:test` has none by default. A regression in the timeout or signal code under test (such as the `hang` mode) would block `npm test` until the CI job itself times out. The background tests already set `{ timeout: 30_000 }`.
- **Fix**: Pass `timeout: 60_000` and `killSignal: "SIGKILL"` to every `spawnSync` in the runner tests.
- **Decision**: ACCEPTED (deferred) — recorded as-is per operator decision; queued in follow-ups/review-fixes.md

### F7 — `file` checks follow folder symlinks the agent creates

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/agent-checks/grade.ts:59-63
- **Detail**: `lstatSync` checks only the last path component. Reproduced: an agent-made `reports -> /outside` let the grader read an outside file and copy its content into stdout, `summary.json` and `summary.md`. An `expect: match` check could be satisfied the same way.
- **Fix**: Require the file's realpath to lie inside the workspace's realpath.
- **Decision**: ACCEPTED (deferred) — recorded as-is per operator decision; queued in follow-ups/review-fixes.md

### F8 — Agent text reaches the terminal unescaped

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: scripts/agent-checks/batch.ts:66-69, 87-88; results.ts:144; run.ts:226
- **Detail**: `errorDetail` comes from the agent's result or error text and is printed raw. Reproduced: an escape sequence reached the run line. `cli/src/output.ts` has `printable()` for exactly this. Section 17 forbids only `cli/src` importing agent-checks, so the runner could import it, along with `guardOutput` (whose EPIPE logic run.ts duplicates).
- **Fix**: Pass agent-derived text through `printable()` before printing.
- **Decision**: ACCEPTED (deferred) — recorded as-is per operator decision; queued in follow-ups/review-fixes.md

### F9 — The plan and docs trail the code in a few places

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Scope Discipline
- **Location**: fixtures/scenarios/README.md:38, 111, 144-149; run.ts:133, 176-188, 193-201; batch.ts:79-90
- **Detail**: These small extras are not in the plan or its addendum:
  - a `claude --version` header;
  - `--plugin-dir` must hold `.claude-plugin/plugin.json`;
  - an empty `--model` is rejected;
  - a successful result with a non-zero exit is `agent-exit`;
  - a run with no startup event and no result is `agent-exit`/`no-result`, not `isolation`.

  The README and USAGE gaps:
  - the forced-quit exit codes (129, 130, 143) are not documented;
  - the `agent-exit` and isolation lists are incomplete;
  - a batch whose runs all errored exits 1 (`not-proven`), although nothing was graded.

  Each is stricter or harmless.
- **Fix**: Add the extras to the plan addendum and README. Document exits 129/130/143. Consider making an all-error batch `incomplete` (exit 2).
- **Decision**: ACCEPTED (deferred) — recorded as-is per operator decision; queued in follow-ups/review-fixes.md

### F10 — Shipped fixtures: unscoped `Bash`, and a greenfield PRD with a brownfield heading

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: fixtures/scenarios/*/scenario.json; fixtures/scenarios/help-recommends-plan/workspace/context/foundation/recipe-box/prd.md:11
- **Detail**: Unscoped `Bash`:
  - Both read-only scenarios allow `Bash` with no scope, while the README advises allowing as few tools as the skill needs.
  - Writes outside the workspace are not detected (documented), and the login stays in the agent's environment.

  The fixture PRD:
  - It is `context_type: greenfield` but uses the brownfield heading `## Problem Statement & Motivation`.
  - The greenfield heading in `prd-schema.md` is `## Vision & Problem Statement`.
  - This has no effect on the check.
- **Fix**: Scope Bash (for example `Bash(ls:*)`, `Bash(find:*)`) after checking which commands the skills probe with, and rename the PRD heading.
- **Decision**: ACCEPTED (deferred) — recorded as-is per operator decision; queued in follow-ups/review-fixes.md
