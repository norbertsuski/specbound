# Report the state of changes from the CLI — Plan Brief

> Full plan: `context/changes/cli-change-status/plan.md`

## What & Why

Roadmap item S-07 of `sdd-core`: a developer or agent can get the current state of changes from the CLI (FR-009), without forcing old `context/` folders to upgrade (FR-015). Today state rules are prose in five places that already disagree on one rule, so agents can act on conflicting states. This adds `specbound status` and one contract that the CLI and the skills both follow.

## Starting Point

The CLI has `roots` and `validate` only. State is derived in prose by `/sdd-run` Step 2, `verification-freshness.md`, `project-state.md` §2, `progress-format.md` and `/sdd-help`; some count all Progress rows, others only Automated rows. The CLI's offline guard bans starting processes, so it cannot run git.

## Desired End State

`specbound status` lists every active change with one state (`unreadable`, `unplanned`, `plan-invalid`, `ready`, `in-progress`, `manual-pending`, `needs-verification`, `needs-triage`, `verified`), the facts behind it, drift notes and one next command, in text or JSON, exit 0. `skills/sdd-run/references/change-state.md` defines those states once; `/sdd-help` uses the CLI and falls back to the contract by hand; shared samples under `fixtures/status/` prove the CLI, a bash model and an agent give the same answer.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) |
| --- | --- | --- |
| What is reported | One derived state per change plus its facts and next command | Agents act on one value; the facts show why. |
| Freshness without git | Check every snapshot condition except the fingerprint, and say "fingerprint not checked" | Keeps the no-process guarantee; skills still recompute the fingerprint. |
| Row rule | Automated rows decide state; both counts shown | Matches `/sdd-run`, `project-state.md` and `FACTORY RESULT`; sdd-help and progress-format wording are fixed to match. |
| Scope | Active changes in `changes/`, with their roadmap item; no archived changes, no roadmap item states | Answers "what is in flight"; item states need project-log events and stay with `/sdd-project-run`. |
| Contract | New `skills/sdd-run/references/change-state.md`, its tables guarded by a contracts test | One source, guarded like the tracing and structure contracts. |
| Skill wiring | `/sdd-help` calls `status` with a prose fallback; `/sdd-run` and `/sdd-project-run` link the contract | Read-only skill proves the path at low risk. |
| Exit codes | 0 whenever it ran, 2 when it couldn't | Status is a report; gating stays with `validate`. |
| Samples | New `fixtures/status/` family with hand-written `expected-status.tsv` | Built to hit every state; same conventions as the other two families. |
| Parity proof | Bash model with CS cases tied to the samples, plus one on-demand `/sdd-help` scenario mirrored from a sample | Deterministic CI guard plus a real-agent check of the prose path. |
| `review:<path>` resolution | Repository root first, then the change folder | Real changes use both forms today. |

## Scope

**In scope:**

- `change-state.md` contract; freshness and progress-format wording; `fixtures/status/` samples
- `specbound status` (`--root`, `--change`, `--dir`, `--json`), shared root selection, Progress parser with subsections, tests, bundle
- `sdd-cli` docs and `running-the-cli.md` section 6, `/sdd-help` Branch C, links from `/sdd-run` and `project-state.md`, README, structure validator guards
- Bash state model, CS eval cases, `help-reports-change-state` scenario, version 0.14.0

**Out of scope:**

- Fingerprint recomputation, git, any change to the offline guard
- Roadmap item states and `awaiting-merge`; archived changes
- `/sdd-run` or `/sdd-project-run` calling the CLI; exit 1 on drift; `specbound new` / `archive` (S-08)

## Architecture / Approach

Contract first, then code, then prose, then guards. `cli/src/state.ts` is a pure function from one change folder (and the roots' roadmaps) to a state, evaluated top-down like `/sdd-run` Step 2: Progress before `status`, so a status that claims more than Progress shows becomes a note, never a state. `status.ts` reuses `validate`'s root selection (moved to a shared module) and the `read.ts` parsers. The contracts test compares `change-state.md`'s tables with the CLI's maps; the sample test, the bash CS cases and the scenario all read the same `fixtures/status` expected files.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Change-state contract and samples | `change-state.md`, `fixtures/status/` with hand-written expected states | A rule order that lets one change match two states |
| 2. `specbound status` command | State module, command, sample and contract tests, bundle | Refactoring `validate`'s root selection changes its behaviour |
| 3. Skills and docs | `/sdd-help` on the CLI with fallback; contract links; docs; validator guards | Rewording a phrase another validator greps for |
| 4. Parity guards and release | Bash model + CS cases, eval rows, agent scenario, v0.14.0 | Scenario flakiness on its first live batches |

**Prerequisites:** F-01 and F-02 (done); Node.js 22.18+ for contributors.
**Estimated effort:** about 3–4 sessions across 4 phases.

## Requirement Coverage

Coverage shows where the work is planned. It does not show that the work is built.

| Requirement | Priority | Phase(s) |
| --- | --- | --- |
| FR-009 Developer or agent can get the current state of changes from the CLI | must-have | 1, 2, 3, 4 |
| FR-015 Existing `context/` folders keep today's features without a forced upgrade | must-have | 1, 2 |

## Open Risks & Assumptions

- The CLI can say `verified` while a skill that recomputes the fingerprint says stale (code edited after review). Output and docs say the fingerprint was not checked; skills keep the final word on freshness.
- `/sdd-run` and `/sdd-project-run` still derive state in prose; only the shared contract and the CS cases keep them in line until a later change wires them to the CLI.
- Steps outside an `#### Automated` or `#### Manual` subsection are counted as Automated; plans written by `/sdd-plan` always have a subsection.

## Success Criteria (Summary)

- `specbound status` in any repo with a `context/` folder lists each active change with a state and one next command, offline, without writing anything, including in folders that never opted in to tracing.
- The CLI, the bash model and `/sdd-help` without the CLI give the same state on the shared samples.
- No skill restates the state rules: they all link `change-state.md`.
