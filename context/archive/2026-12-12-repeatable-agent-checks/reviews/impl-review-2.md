<!-- IMPL-REVIEW-REPORT -->

> **Superseded** by `reviews/impl-review.md` (final review, 2026-12-12). Kept as the record of this round's triage.

# Implementation Review (round 2): Repeatable Agent Checks

- **Plan**: context/changes/repeatable-agent-checks/plan.md (with its Review Addendum)
- **Scope**: Phases 1–3 of 3 (full plan), after the round-1 fixes in dab5d5a
- **Date**: 2026-12-12
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical, 3 warnings, 7 observations

The plan-drift pass found no missing item. Every addendum bullet is implemented, and every round-1 decision is in place, with tests except where noted below. The safety pass confirmed the round-1 fixes under a real `npm run`. The live smoke on dab5d5a was proven for both scenarios, and its runs loaded the per-run plugin copy.

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | PASS    |
| Scope Discipline    | PASS    |
| Safety & Quality    | WARNING |
| Architecture        | PASS    |
| Pattern Consistency | PASS    |
| Success Criteria    | WARNING |

## Findings

### R1 — The secret filter misses common names

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/agent-checks/agent.ts:109, fixtures/scenarios/README.md (Isolation)
- **Detail**: These reach the agent: `STRIPE_SECRET_KEY`, `DJANGO_SECRET_KEY`, `DATABASE_URL`, `GITHUB_PAT`, `MYSQL_PWD`, `GPG_PASSPHRASE`, `NPM_CONFIG__AUTH`, `DOCKER_AUTH_CONFIG`, `SLACK_WEBHOOK_URL` and `GIT_*`. The suffix regex is anchored at the end of the name, so `*_SECRET_KEY` slips through. The README says an agent has "none to print".
- **Fix**: Match `SECRET`, `TOKEN`, `PASSWORD`, `PASSPHRASE`, `CREDENTIAL` and `WEBHOOK` anywhere in the name. Add the suffixes `_KEY`, `_PAT`, `_PWD`, `_AUTH`, `_DSN` and `AUTH_CONFIG`, the connection-string names, and the prefixes `GIT_` and `SSH_`. Soften the README.
- **Decision**: FIXED — credential words match anywhere in the name; `_KEY`, `_PAT`, `_PWD`, `_AUTH`, `_DSN`, `AUTH_CONFIG` endings, connection-string names and the `GIT_`/`SSH_` prefixes are dropped; README now says a denylist cannot know every secret (test: 18 credential-like names dropped, PWD/OLDPWD/TMPDIR/proxy and the like kept)

### R2 — Host Claude Code session variables reach the agent

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: scripts/agent-checks/agent.ts:105-122, 139
- **Detail**: `CLAUDECODE`, `CLAUDE_CODE_ENTRYPOINT`, `CLAUDE_CODE_SESSION_ID`, `CLAUDE_CODE_MESSAGING_SOCKET`, `CLAUDE_EFFORT` and similar variables pass through. All saved live startup events carry `messaging_socket_path`. The built-in plugin set differed between two live runs of one session (`cc-plugin-easel` loaded only in one). Results therefore depend on whether the runner was started inside Claude Code, and the summary does not say which.
- **Fix**: Drop every `CLAUDE*` variable except `CLAUDE_CONFIG_DIR` and `CLAUDE_CODE_OAUTH_TOKEN`, record the built-in plugin names in summary.json, and confirm with a live smoke.
  - Strength: Runs look the same wherever they start, and any leftover difference is visible in the evidence.
  - Tradeoff: A user's own `CLAUDE_*` tuning variables no longer reach the agent; that is the point.
  - Confidence: MED — the live smoke must show Claude Code still starts and logs in.
  - Blind spot: Built-in plugins can still vary by Claude Code version; this is recorded, not blocked.
- **Decision**: FIXED — every `CLAUDE*` variable is dropped except `CLAUDE_CONFIG_DIR` and `CLAUDE_CODE_OAUTH_TOKEN`; built-in plugin names are recorded per run and in summary.json/summary.md (`agent.builtin_plugins`); live smoke to confirm login still works

### R3 — The Ctrl-C tests are weak and can hang

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: scripts/agent-checks/test/runner.test.ts:521-549
- **Detail**: The two back-to-back SIGINTs often merge, so with the repeat window removed the test failed only 4 times in 8. The helper keeps the default 600 s timeout and has no test timeout or cleanup, so a miss hangs for about 620 s or orphans the stubborn fake. A mutation run did leave such an orphan; it has been killed.
- **Fix**: Send the duplicate SIGINT 100 ms after the first, set `timeout_seconds` to 5, give each test a timeout and an `after` that kills the runner and the logged fake, and widen the second-press delay to 2 s.
- **Decision**: FIXED — duplicate SIGINT sent 100 ms after the first against a fake that takes 500 ms to stop; scenarios use a 5 s timeout, each test a 30 s timeout, and a hook kills stray runners and fakes before temp cleanup (debounce mutant now fails 5 of 5; no strays after mutants)

### R4 — SIGTERM or SIGHUP to the runner orphans the agents

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/agent-checks/run.ts:171
- **Detail**: Only SIGINT is handled. `kill -TERM` on the runner leaves the agent running past its timeout, because the timers die with the runner, and leaks the workspace.
- **Fix**: Send SIGTERM and SIGHUP through the quit path (kill the agents, remove the workspaces, exit 128+n).
- **Decision**: FIXED — SIGTERM and SIGHUP go through the quit path (kill agents, remove or list workspaces, exit 143/129) (test: SIGTERM against a SIGINT-ignoring fake)

### R5 — A child holding the agent's stdout turns a clean run into a timeout

- **Severity**: OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: scripts/agent-checks/agent.ts:220-266
- **Detail**: `finish` runs only on `close`, which waits for every holder of the pipe. Reproduced: a fake that exited with a success result but left a detached `sleep 6` behind resolved after 6.3 s with `timedOut: true`.
- **Fix**: On `exit`, clear the timeout timers and start a short drain timer. When it fires, destroy the pipes and finish.
  - Strength: The run's outcome follows the agent's own exit, not its tools' children.
  - Tradeoff: Output written by a lingering child after the drain is dropped.
  - Confidence: HIGH — reproduced with a fake.
  - Blind spot: Whether real Claude Code ever leaves fd 1 to a tool is unverified.
- **Decision**: FIXED — the agent's exit stops the timeout and starts a 2 s drain; pipes still held afterwards are closed and the run finishes (test: a fake that leaves a detached `sleep 30` on its stdout finishes in under 5 s with its result)

### R6 — An interrupted batch whose runs all passed still exits 2

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/agent-checks/run.ts:220
- **Detail**: When an agent finishes and passes despite Ctrl-C, the verdict is `proven` but the exit code is 2.
- **Fix**: Exit by verdict when every scenario ran. Keep exit 2 for skipped or incomplete scenarios.
- **Decision**: FIXED — a Ctrl-C that every agent finished through anyway exits by verdict; skipped or incomplete scenarios still exit 2 (test: SIGINT-deaf passing fake exits 0, stop reason interrupted)

### R7 — The plugin copy rewrites relative symlinks into links back to the checkout

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/agent-checks/workspace.ts:104
- **Detail**: `cpSync` turns `../../shared` into an absolute link to the source, so a write through it reaches the real plugin and the snapshot misses it. This repo has no such links.
- **Fix**: Copy links verbatim, and refuse a plugin whose links point outside it.
- **Decision**: FIXED — plugin parts are copied with `verbatimSymlinks`, and a plugin with a link pointing outside itself is refused (test: inner link stays relative, outer link refused)

### R8 — The memory check never fires

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/agent-checks/agent.ts:153, plan.md Review Addendum
- **Detail**: No live startup event has a `memory_paths` field, so memory isolation rests on `autoMemoryEnabled:false` alone. "Both fail closed" overstates it, and the any-key rule is only tested with `auto`.
- **Fix**: Correct the addendum and README wording, and test a non-`auto` key.
- **Decision**: FIXED — addendum and README say Claude Code 2.1.309 never reports `memory_paths`, so memory isolation rests on `autoMemoryEnabled:false`; the any-key rule is tested with `project`

### R9 — A NUL byte passes validation, then breaks the live run

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/agent-checks/scenario.ts:238-268
- **Detail**: A prompt containing `\u0000` passes `--dry-run`, then spawn refuses it. The same applies to `model` and `allowed_tools`.
- **Fix**: Reject NUL bytes in all three.
- **Decision**: FIXED — NUL bytes are rejected in `prompt`, `model` and `allowed_tools` (tests: one per field)

### R10 — Small gaps in docs, tests and the quit path

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: fixtures/scenarios/README.md:65, batch.ts:76, run.ts
- **Detail**:
  - The README example still uses the loose `/sdd-plan save-recipes` pattern.
  - No test covers the `io` branch of `classify`.
  - A quit with `--keep-workspaces` does not say where the kept folders are.
  - A throw outside `main` (or from the quit path) would exit 1.
- **Fix**: Update the example, test `classify` for `io`, list the kept folders on quit, and add uncaught-error handlers that exit 2.
- **Decision**: FIXED — README example uses the `Next move` pattern; `classify` is tested for `io`; a forced quit with `--keep-workspaces` lists the kept folders; uncaught exceptions and rejections exit 2 through the quit path
