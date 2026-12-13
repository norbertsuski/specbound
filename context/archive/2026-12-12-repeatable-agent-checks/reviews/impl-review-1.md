<!-- IMPL-REVIEW-REPORT -->

> **Superseded** by `reviews/impl-review.md` (final review, 2026-12-12). Kept as the record of this round's triage.

# Implementation Review: Repeatable Agent Checks

- **Plan**: context/changes/repeatable-agent-checks/plan.md
- **Scope**: Phases 1–3 of 3 (full plan)
- **Date**: 2026-12-12
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical, 6 warnings, 4 observations

Every Automated criterion was run again and passed: typecheck, `npm test` (122 of 122), the bundle check, the offline guard, `git check-ignore .agent-runs/x`, the dry run and all three validators. The Manual rows have evidence: the scenarios README, the help text, and the live run (both scenarios proven 3 of 3, an estimated $0.58; summaries are in the gitignored `.agent-runs/`). Nothing in the plan is missing and no "What We're NOT Doing" boundary was crossed. The differences from the plan are benign or fail safe:

- cost comes from `FAKE_CLAUDE_COST` instead of a `costly` fake mode;
- validation is stricter;
- git setup is hardened;
- Ctrl-C handling was added;
- three fake modes were added (`stubborn`, `crash`, `silent`).

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | PASS    |
| Scope Discipline    | PASS    |
| Safety & Quality    | WARNING |
| Architecture        | PASS    |
| Pattern Consistency | WARNING |
| Success Criteria    | WARNING |

## Findings

### F1 — One Ctrl-C under npm run quits at once, losing evidence

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: scripts/agent-checks/run.ts:162-168
- **Detail**: Under `npm run eval:agents`, node receives SIGINT twice for one key press: once from the terminal's process group and once forwarded by npm. The second hits `if (interrupts > 1) process.exit(130)`. This was reproduced: no summary was written and an `agent-check-*` temp folder was left behind.
- **Fix**: Ignore a repeat SIGINT within about 1 s of the first. On the real "quit now" path, SIGKILL the running agents and remove their workspaces synchronously before exiting.
  - Strength: Keeps the documented two-press behaviour, both via npm and via plain node.
  - Tradeoff: A deliberate double-tap under 1 s counts as one press.
  - Confidence: HIGH — reproduced; the fix is local to the handler.
  - Blind spot: Other wrappers (pnpm, yarn) may forward signals differently.
- **Decision**: FIXED — a repeat SIGINT within 1 s is ignored; a real second press SIGKILLs the agents and removes their workspaces before exit 130 (tests: double delivery finishes gracefully; second press kills a SIGINT-ignoring agent and leaks nothing)

### F2 — Interrupted batch is saved as not-proven with stop reason done

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/agent-checks/batch.ts:193
- **Detail**: When every run has already started, an interrupt ends the loop normally. Each killed run is recorded as `agent-exit`, and because `records.length === runs` the verdict is a genuine `not-proven` with `stop_reason: "done"`. The exit code (2) is right, but `summary.json` misstates the evidence.
- **Fix**: When the batch was interrupted, set `stop_reason: "interrupted"`, give runs that were cut off the error reason `interrupted`, and make the verdict `incomplete` unless the scenario is already proven.
- **Decision**: FIXED — an interrupt sets stop_reason `interrupted`, cut-off runs get error reason `interrupted`, and the verdict is `incomplete` unless proven (test: one-run batch interrupted)

### F3 — Unexpected failures exit 1, and a closed pipe crashes the batch

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: scripts/agent-checks/run.ts:210
- **Detail**: `process.exitCode = await main(...)` has no catch, so a throw exits 1, which reads as "not proven". For example, `--out` pointing at a file throws ENOTDIR. Piping the output to `| head -1` crashes with EPIPE and leaks a temp folder. The sibling CLI guards both cases: `cli/src/main.ts:210` ("exit 2, never 1") and `guardOutput()` in `cli/src/output.ts:89`.
- **Fix**: Wrap `main` in a try/catch that maps to exit 2 with an "internal error" line, and add an EPIPE-tolerant error listener to stdout and stderr.
- **Decision**: FIXED — top-level catch exits 2 with `eval:agents: internal error`; stdout/stderr ignore EPIPE/ENOTCONN/ECONNRESET like guardOutput() (tests: --out on a file; output piped to `head -c 1` still writes the summary)

### F4 — What an agent leaves behind can abort the whole batch

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: scripts/agent-checks/workspace.ts:87-113, scripts/agent-checks/agent.ts:168-169
- **Detail**:
  - `snapshot()` reads every file with no error handling. An unreadable file or folder (chmod 000) throws EACCES, `runScenario` rethrows, and no summary is written, even for runs that already finished.
  - `removeWorkspace` then fails with ENOTEMPTY, which hides the first error and leaks the folder.
  - The transcript and stderr write streams have no `error` listener, so ENOSPC or a missing folder crashes the process and leaves the child running.
  - All three were reproduced.
- **Fix**:
  - Record unreadable entries in the snapshot instead of throwing.
  - Before removing a workspace, make its folders writable; warn instead of throwing.
  - Give both write streams an `error` listener that records the failure as an error run.
  - Strength: One odd run becomes one error run; the batch and its evidence survive.
  - Tradeoff: About 30 lines plus tests across two files.
  - Confidence: HIGH — each case reproduced against the code.
  - Blind spot: None significant.
- **Decision**: FIXED — the snapshot records unreadable entries; removeWorkspace makes folders writable and warns instead of throwing; write-stream errors become error reason `io` (tests: lock mode graded and cleaned; transcript in a missing folder)

### F5 — Agents get the full environment and unrestricted Bash

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: scripts/agent-checks/agent.ts:98-102, fixtures/scenarios/*/scenario.json
- **Detail**: Only `ANTHROPIC_API_KEY` is removed. `GITHUB_TOKEN`, cloud credentials, `ANTHROPIC_AUTH_TOKEN` and `CLAUDE_CODE_USE_BEDROCK`/`_VERTEX` all reach an agent that may run Bash under dontAsk. The `no-writes` check sees only the workspace, so a skill that wrote into the live plugin checkout through an absolute path would still pass.
- **Fix A ⭐ Recommended**: Strip credential-like and provider variables, and detect writes to the plugin.
  - Strength: Closes both gaps without limiting what skills may run.
  - Tradeoff: A denylist can miss an oddly named secret.
  - Confidence: HIGH — the live runs used no such variables (apiKeySource: none).
  - Blind spot: Writes to `~` or other absolute paths stay unseen.
- **Fix B**: Also narrow Bash to read-only patterns per scenario.
  - Strength: Shrinks what any agent can do at all.
  - Tradeoff: The live `sdd-help` runs used compound commands that such patterns would deny, turning passes into false failures.
  - Confidence: MED — depends on how Claude Code matches compound commands.
  - Blind spot: Not verified against a live run.
- **Decision**: FIXED via Fix A (variant) — the child environment drops ANTHROPIC_*, CLAUDE_CODE_USE_*, AWS_/AZURE_/GOOGLE_/GCLOUD_/CLOUDSDK_ and *_TOKEN/_SECRET/_PASSWORD/_API_KEY-style names, keeping CLAUDE_CODE_OAUTH_TOKEN; each run loads a per-run copy of the plugin's Claude Code parts, and a change to that copy is an isolation error (tests: env, plugin-write mode, the real plugin stays untouched)

### F6 — help-recommends-plan output check can pass on a quote

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: fixtures/scenarios/help-recommends-plan/scenario.json
- **Detail**: The fixture roadmap's Backlog Handoff Notes cell holds "Run `/sdd-plan save-recipes`", following the sdd-roadmap template. An agent that only quoted the roadmap would pass the `/sdd-plan save-recipes` check. All three live runs matched only on the real "► Next move: /sdd-plan save-recipes" line, which `skills/sdd-help/SKILL.md:262` defines.
- **Fix**: Tighten the pattern to `Next move\W+/sdd-plan save-recipes` (flag `i`). The three saved transcripts already satisfy it.
- **Decision**: FIXED — the pattern is now `Next move\W+/sdd-plan save-recipes` (flag i); all 6 saved live transcripts still pass and a bare roadmap quote fails

### F7 — Three scenario validation gaps

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/agent-checks/scenario.ts:230, 270, 294
- **Detail**: Three inputs pass validation but break a live run:
  - A prompt starting with `-` is parsed as a `claude` option.
  - Duplicate `hidden_files` entries pass the dry run, then every live run fails in rename.
  - `timeout_seconds` has no upper bound; above 2^31-1 ms, `setTimeout` fires after 1 ms.
- **Fix**: Reject all three in validation (cap `timeout_seconds` at 3600).
- **Decision**: FIXED — prompts starting with `-`, duplicate hidden_files and timeout_seconds above 3600 are rejected (test added)

### F8 — The isolation check fails open on missing fields

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/agent-checks/agent.ts:127-133
- **Detail**: A missing `mcp_servers` field counts as clean. The memory check rejects any `memory_paths` key, which is stricter than the plan's "no `auto` entry"; that is safe, but not recorded anywhere.
- **Fix**: Require `mcp_servers` to be an array, and record the stricter memory rule as a plan adaptation.
- **Decision**: FIXED — a startup event without an `mcp_servers` array is an isolation error; the any-key memory rule is recorded in the plan's Review Addendum

### F9 — Cleanup is narrower than it should be

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/agent-checks/workspace.ts:87-92, scripts/agent-checks/agent.ts:194-205
- **Detail**: The `removeWorkspace` guard checks only the basename prefix. Escalating signals reach only the direct `claude` child, so its Bash children can outlive a SIGKILL.
- **Fix**: Require the parent folder to be `realpath(os.tmpdir())`; spawn detached and signal the process group.
- **Decision**: FIXED (partly) — removeWorkspace also requires the parent to be realpath(os.tmpdir()). SKIPPED: process-group signalling, because detached agents would survive a closed terminal, a worse orphan than the rare post-SIGKILL tool child it removes

### F10 — Small gaps in docs, tests and provenance

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: fixtures/scenarios/README.md, scripts/agent-checks/test/runner.test.ts:101-127, scripts/agent-checks/results.ts:91
- **Detail**:
  - The README's cost section lacks the estimate caveat, the unknown-cost rule, the worst-case formula and the `hidden_files` rules.
  - The `summary.json` test leaves several fields unasserted.
  - `file_sha256` is computed when the summary is written, not when the scenario is loaded.
- **Fix**: Add the README lines, assert the remaining fields, and hash the scenario file at load.
- **Decision**: FIXED — README gains "What a run costs" and the hidden_files, prompt and timeout rules; the summary.json test asserts the remaining fields; file_sha256 is taken when the scenario loads (test added)
