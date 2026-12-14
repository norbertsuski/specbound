# Report Uncovered Requirements (`specbound validate`) — Plan Brief

> Full plan: `context/changes/report-uncovered-requirements/plan.md`

## What & Why

Roadmap item S-02, the north star: a user can validate a `context/` folder with the CLI and see every requirement that has no coverage, including IDs that no longer match the PRD or roadmap. A deterministic check finds lost requirements before any code is written. Following OpenSpec's single `validate` command, it also checks the structure of the files the skills read. Results say what was checked and never claim the code is built.

## Starting Point

The tracing rules (`requirement-tracing.md`) and 17 hand-written samples exist. A Python test aid implements them and is meant to be retired by this item. The `specbound` CLI has only `roots`, with exit 1 held back for this command, and a shared rule for how skills find it and say "Skipped". The structural formats are written down across the skills, with a few contradictions.

## Desired End State

`specbound validate` checks every context root, or one with `--root`, or one change's files with `--change`. It reports a tracing state and a structure result, counts of what was read, and findings. Exit codes: 0 clean, 1 an error was found, 2 the check did not run. `/sdd-plan`, `/sdd-plan-review` and `/sdd-impl-review` show its findings, or say they skipped it. The Python checker is gone. v0.10.0 is released, and this repo's own CI runs the command.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| What `validate` checks | Tracing plus structural rules for `change.md`, `plan.md`, roadmap, PRD and `.sdd.yml` | Like OpenSpec, one command grows by rule families; the user chose breadth now. | Plan |
| Structural severity | Error only when a skill already stops or misreads; otherwise a warning | Old folders fail only where they're already broken for the skills (FR-015). | Plan |
| Conflicting formats | Accept every value a current skill writes or reserves | No folder fails for following a skill; no extra skill edits. | Plan |
| Where structural rules live | New `context-format.md` and `fixtures/structure/` with hand-written TSV | Same method as tracing: rules once, judged by samples. | Plan |
| Roots | All roots found; `--root` picks one; exit 1 if any root fails | One CI line covers a monorepo (helps S-05). | Plan |
| One change | `--change <id>` filters findings and the exit code | A skill never blames a plan for another change's gap. | Plan |
| Nested checkouts | Without `--root`, skip roots inside a folder with its own `.git` (e.g. `.claude/worktrees/*`), as `nested-checkout` warnings | A stale worktree must not fail the main checkout's run. | Plan review F2 |
| Plan-review wiring | CLI findings are added to the prose checks, never replace them | The CLI has no code for several checks plan-review makes today. | Plan review F1 |
| What was checked | Counts per root, plus a fixed "pass ≠ built" note | Meets FR-010's "say what was checked". | Plan |
| Skills | `/sdd-plan` (after writing), `/sdd-plan-review`, `/sdd-impl-review`, plus `sdd-help` and `sdd-cli` docs | PRD flow step 4, and FR-016's "Skipped" message. | Plan |
| Python checker | Retire it; its guards move into CLI tests | One implementation of the rules. | Plan |
| Unclosed code block (F-01 F4) | New `code-block-unclosed` warning | Shows hidden requirements without failing folders. | Plan |
| Structure samples | Own folders rather than the tracing samples | Tracing samples are deliberately minimal and would be flooded with findings. | Plan |

## Scope

**In scope:** the `validate` command (tracing and structure), both contracts and their samples, the F-01 follow-ups F3–F5, wiring in three skills, retiring the Python checker, v0.10.0, and running the command in this repo's CI.

**Out of scope:** `--strict` and users' CI (S-05); checking code and tests against requirements, and waivers (S-03); the `own`/`none` authoring flow (S-04); status transition rules; fingerprint checks; fixing contradictions between skills; `/sdd-impl-review-ci` and executor skills; `sdd-pm-toolkit`.

## Architecture / Approach

A shared reader (`cli/src/read.ts`) implements the contract's "Reading files" once. Two check modules use it: `checks/tracing.ts` and `checks/structure.ts`. Each returns `{ result, findings, counts }`. `commands/validate.ts` resolves the roots (reusing `roots.ts`), runs both families once per root (once per app in per-app roots), applies `--change`, and prints text or one JSON document with `schema_version: 1`. Tests run the committed bundle against every sample.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Contracts and samples | Tracing amendments, `context-format.md`, F-01 samples, `fixtures/structure/` | Severity choices that fail real folders |
| 2. `validate` + tracing | Command, scope options, counts, exit codes; every tracing sample passes | The port differs subtly from the Python |
| 3. Structure: change/plan | `change.md` and `plan.md` rules | Older plans misread as broken |
| 4. Structure: roadmap/PRD/marker | Remaining rules; a check of `sdd-pm-toolkit` folders | Contradictions between skills |
| 5. Retire Python | Guards in CLI tests; script and references gone | Losing a guard on the way |
| 6. Skills | Three skills call `validate`; "Skipped" sentence; guard | Skills disagreeing with the CLI |
| 7. Release | v0.10.0, CI smoke test runs `validate`, README | This repo's own folder failing |

**Prerequisites:** F-01, F-02 and S-01 are done (v0.9.1 on `main`). Work happens in the `feat/report-uncovered-requirements` worktree.
**Estimated effort:** about 5–7 sessions over 7 phases; phases 1, 2 and 4 are the largest.

## Requirement Coverage

Coverage shows where the work is planned. It does not show that the work is built.

| Requirement | Priority | Phase(s) |
| --- | --- | --- |
| FR-010 Validate a `context/` folder with the CLI, including requirements with no coverage | must-have | 1, 2, 3, 4 |
| FR-015 Keep using an existing `context/` folder without a forced upgrade | must-have | 1, 2, 4 |
| FR-016 Run everything without the CLI; skills say clearly when checks are skipped | must-have | 6 |
| FR-018 Use skill folders copied into Codex or Cursor as today | must-have | 6, 7 |

## Open Risks & Assumptions

- Structural rules make this item larger than S-02's roadmap outcome. If time is short, Phase 4 (roadmap, PRD, marker) can move to its own change without touching the rest.
- The structural rule set in the plan is a starting list. Phase 1 may merge or rename codes, but every severity must name its source.
- Running on folders the skills wrote (this repo, `sdd-pm-toolkit`) is the main guard against false errors, and there are few such folders.
- Users without Node 22 get "Skipped" lines, the cost already accepted in F-02.

## Success Criteria (Summary)

- `specbound validate` in this repo prints `pass`, says what it checked, and exits 0. A sample with a gap names each uncovered requirement and exits 1.
- A folder that never opted in, written by current skills, never fails.
- A planner sees the CLI's verdict on their plan, or a clear "Skipped …" line, without being asked anything new.
