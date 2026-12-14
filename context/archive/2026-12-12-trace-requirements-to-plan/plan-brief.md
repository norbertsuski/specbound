# Trace Requirements to Plan — Plan Brief

> Full plan: `context/changes/trace-requirements-to-plan/plan.md`

## What & Why

Requirement IDs stop at the roadmap today, so a plan that misses a requirement can pass review. F-01 defined a format for carrying them further; this change makes the skills write it. A folder opts in, a new change copies its roadmap item's FR and US IDs, and the plan says which phase covers each one. This is roadmap item S-01, and S-02's CLI check needs it.

## Starting Point

`requirement-tracing.md` defines the opt-in, the `change.md` fields and the `**Covers**:` line, plus 15 samples and a checker. No skill writes any of it yet. Only the Change ID travels from the roadmap to the change. No skill follows the format's rule for which PRD file is current, so a project with only `prd-vN.md` is invisible to several skills.

## Desired End State

`/sdd-init --tracing` opts a folder in with today's date. In a traced folder, every skill that creates a change writes the project and the roadmap item's IDs without asking anything new. `/sdd-plan` writes a `**Covers**:` line per phase and a coverage table in the brief, and asks once when a must-have is left out. `/sdd-plan-review` reports gaps. All skills use the current PRD. This repo is opted in and passes the checker. Release 0.9.0.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) |
| --- | --- | --- |
| Opt-in | `/sdd-init --tracing` | Reuses the existing per-key backfill, adds no skill, and writes the date so nobody types a wrong one. |
| Who writes the list | One shared procedure used by `/sdd-new`, `/sdd-plan`, `/sdd-research`, `/sdd-frame`; `/sdd-plan` backfills | Every entry point gives the same `change.md`, and changes made by old copies get repaired. |
| No IDs to copy | Factual `none` for roadmap items without FR or US; nothing plus a notice for changes on no roadmap | Nothing is claimed without evidence; the `own`/`none` flow is S-04's. |
| Current PRD | One rule in `prd-schema.md`, applied by every PRD finder | Tracing reads only the current PRD, so a wrong one produces wrong lists. |
| Seeing coverage | `**Covers**:` lines plus a table in `plan-brief.md` | The contract line for the CLI, and a one-glance view for people. |
| Uncovered must-have | Ask once while planning; nice-to-haves only noted | The PRD guardrail allows a question when a requirement is missed. |
| Plan review | Coverage finding, CRITICAL for a must-have | A second catch before code, for hand-edited plans. |
| List differs from roadmap | Show the difference and ask | A person decides; silent re-sync could drop a deliberate removal. |
| This repo | Opt in during the last phase | Real use before release. |
| Testing | New samples, structure checks, manual end-to-end | Skills are prompts; samples prove the format, the end-to-end proves the output. |
| Old Codex/Cursor copies | Warn at opt-in and in the README | Old copies can't learn new rules; the backfill repairs what they miss. |

## Requirement Coverage

Coverage shows where the work is planned. It does not show that the work is built.

| Requirement | Priority | Phase(s) |
| --- | --- | --- |
| FR-002 | must-have | 3 |
| FR-004 | must-have | 4 |
| FR-015 | must-have | 2 |
| FR-018 | must-have | 2 |

## Scope

**In scope:**
- `/sdd-init --tracing` and the old-copy warning
- `tracing-in-skills.md`, used by four change creators, with backfill and drift checks
- `**Covers**:` lines, the brief table, the uncovered question and the plan-review finding
- The current-PRD rule in `prd-schema.md`, `/sdd-prd`, `/sdd-roadmap`, `/sdd-help`, `project-state.md` and `/sdd-archive-project`
- F-01 follow-ups F1, F2 and F4; samples `covers-typo` and `skill-written`
- Structure checks, version 0.9.0, opting this repo in

**Out of scope:** the `own`/`none` flow (S-04), the CLI check (S-02), waivers and code review against requirements (S-03), the four skills whose default PRD path lacks a `<slug>` folder, a version gate for old copies, and the sibling `sdd-pm-toolkit`.

## Architecture / Approach

`requirement-tracing.md` stays the format and keeps its 33 pinned sentences. A new `tracing-in-skills.md` holds the procedure: is the folder traced, find the roadmap item by Change ID, build and write the list, backfill and drift, Covers lines, the coverage table, uncovered requirements. Each skill links it instead of repeating it. Every new behaviour runs only when the folder's marker says `tracing: 1`.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Use the current PRD everywhere | One rule and six fixed readers or writers | Lexical sort picks `prd-v9` over `prd-v10` |
| 2. Opt in with `/sdd-init --tracing` | The flag, contract notes, `covers-typo` sample, docs | Rewording a pinned contract sentence breaks CI |
| 3. Carry requirement IDs into the change | Shared procedure, four change creators, backfill, drift | A question sneaking into the normal flow |
| 4. Show coverage in the plan | Covers lines, brief table, plan-review finding, `skill-written` sample | Misplaced Covers line that the check ignores |
| 5. Guard, release and opt this repo in | §14b checks, 0.9.0, traced `context/` | Merge conflicts with F-03 |

**Prerequisites:** F-01 (done). Start from `main` at v0.8.1.
**Estimated effort:** about 3–4 sessions across 5 phases.

## Open Risks & Assumptions

- Agents follow skill text, not code, so the end-to-end checks are manual until F-03's agent runner is merged.
- F-03 edits the same validator, `CLAUDE.md`, `README.md` and `eval-cases.md`; whichever merges second resolves conflicts.
- After the opt-in, ad-hoc changes and `/sdd-test-plan`'s `testing-*` changes have no list, so S-02's check will report them until S-04.
- A Change ID shared by several roadmaps makes the skill ask which project, a rare extra question.

## Success Criteria (Summary)

- In an opted-in folder, a change created for a roadmap item carries its IDs, and its plan shows which phase covers each one, with no new question unless a requirement is missed.
- Folders that don't opt in behave exactly as before.
- This repo's own folder passes the tracing check, and CI is green.
