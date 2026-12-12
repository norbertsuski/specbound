# Repeatable Agent Checks — Plan Brief

> Full plan: `context/changes/repeatable-agent-checks/plan.md`

## What & Why

A repo-only runner that runs an agent scenario a set number of times, counts the passes and saves the results. Roadmap item F-03 exists so that S-03 can prove the PRD's primary success criterion: review blocks a change with a deliberately omitted must-have in 10 of 10 repeated runs. Today nothing can run a scenario even once.

## Starting Point

39 behaviour cases are written in `skills/sdd-project-run/references/eval-cases.md`, but only a person runs them. `validate-orchestration-evals.sh` only models the rules in bash. The `specbound` CLI cannot host a runner: its offline guard bans starting processes, and the PRD promises it is offline and writes nothing.

## Desired End State

`npm run eval:agents` runs each scenario under `fixtures/scenarios/` N times. Each run is an isolated `claude -p` in a temporary copy of the fixture. Each scenario ends `proven`, `not-proven` or `incomplete`, and the evidence (summaries, transcripts and changed files) lands in a gitignored `.agent-runs/`. CI validates scenario files for free with `--dry-run`. Two read-only scenarios ship and pass 3 of 3 in a live run.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) |
| --- | --- | --- |
| Where runs execute | Locally, on demand (`npm run eval:agents`); CI only dry-runs | No secrets in CI and no spending unless the maintainer chooses to. |
| Home of the runner | `scripts/agent-checks/`, TypeScript run by `node`, never bundled | Keeps the CLI's offline promise and its zero-dependency rule intact. |
| Agent interface | Shell out to `claude -p`, not the Agent SDK | No dependency, and every flag was checked against Claude Code 2.1.309. |
| Auth and isolation | Subscription login, isolated by `--setting-sources project --strict-mcp-config`, auto-memory off and `--plugin-dir`; the init event is verified on every run | `--bare` and a fresh config dir both reject a subscription login; live probes showed this set loads only the plugin under test. |
| Scenario format | `fixtures/scenarios/<id>/scenario.json` + `workspace/`, with hidden files renamed in the copy | Built-in JSON parsing, and the same hiding trick as `fixtures/tracing/`. |
| Grading | Declared deterministic checks: output regex, file regex, no-writes, writes-within | Repeatable, free, and every failure has a stated reason. |
| Spend guards | Per-run turns, timeout and budget, plus a per-batch budget cap | No runaway run and no accidental N× overspend. |
| Results | Gitignored `.agent-runs/<time>-<id>/` with `summary.json` and `summary.md` plus raw transcripts | Full evidence without git churn; S-03 cites a summary. |
| Concurrency | Sequential by default; `--concurrency` up to 4 | Gentle on subscription rate limits. |
| First scenarios | An `/sdd-help` smoke test and eval case PS-01 | Cheap read-only runs that exercise every check type that can apply. |

## Scope

**In scope:** the scenario contract and its README; the loader, workspace handling and grading; the `claude -p` driver with isolation checks, limits and timeouts; the batch runner with budget cap and concurrency; the results writer; `npm run eval:agents` and `--dry-run`; tests against a fake `claude`; two scenarios; a CI dry-run step; validator section 17; docs.

**Out of scope:** a `specbound` command; any CI job that starts an agent; Codex and Cursor; LLM judges; porting the other 38 eval cases; the must-have review scenario (S-03); early stop and auto-retry; any skill behaviour change; a version bump.

## Architecture / Approach

`run.ts` loads and validates every chosen scenario first (`scenario.ts`). For each run it copies the fixture (`workspace.ts`), starts `claude -p` with the isolation flags and no stdin (`agent.ts`), and refuses any run whose init event shows foreign plugins, MCP servers or memory. It grades the final text and the before/after file snapshot (`grade.ts`). `batch.ts` loops runs under the concurrency limit and budget cap and decides the verdict; `results.ts` writes evidence without overwriting. Exit codes follow the CLI: 0 proven, 1 not proven, 2 did not run.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Scenario format and grading | Contract README, strict loader, workspace prep and snapshots, grading; unit tests | A loose contract quietly weakens checks |
| 2. Agent driver and batch runner | Isolated `claude -p` driver, timeouts, budget cap, concurrency, results, `eval:agents`; fake-agent tests | Flag or event-shape drift in future Claude Code versions |
| 3. First scenarios and wiring | Two scenarios, CI dry-run, validator section 17, docs, one live run | A skill may not meet its eval case on its first live run |

**Prerequisites:** Node.js 22.18 or later; Claude Code logged in with a subscription for live runs.
**Estimated effort:** about 2–3 sessions across 3 phases.

## Open Risks & Assumptions

- Isolation relies on Claude Code 2.1.309 behaviour: project-only setting sources drop user plugins, hooks and `~/.claude/CLAUDE.md`. The per-run init check turns any future drift into error runs, never false passes.
- Three built-in plugins still load in every run. Their effect is the same in every run, so pass counts stay comparable.
- `total_cost_usd` is an estimate; budgets bound estimated usage, not a bill.
- A live run can reveal that a skill misses its eval case, for example PS-01's stage name. That is a finding to record, not a reason to weaken the check.

## Success Criteria (Summary)

- One command runs a scenario N times and reports a pass count with saved, inspectable evidence.
- No run can pass while seeing the maintainer's personal plugins, MCP servers or memory.
- CI checks scenario files on every PR without spending anything, and the CLI stays offline and unchanged.
