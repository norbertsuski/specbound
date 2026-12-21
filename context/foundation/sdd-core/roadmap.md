---
project: 'SDD Core'
version: 1
status: draft
created: 2026-12-08
updated: 2026-12-21
prd_version: 1
main_goal: quality
top_blocker: decisions
---

# Roadmap: SDD Core

> Derived from `context/foundation/sdd-core/prd.md` (v1) + auto-researched codebase baseline.
> Edit-in-place; archive when superseded.
> Slices below are listed in dependency order. The "At a glance" table is the index.
> Renamed 2026-12-12: the product is now **Specbound** (plugin and marketplace `specbound`, from v0.7.0), and the CLI from F-02 is the `specbound` command. Skills keep their `sdd-*` names. Text written before the rename, including the PRD, uses the old name `sdd-toolkit`.

## Vision recap

Requirements get lost: what was agreed in the PRD is not checked against what gets built. Requirement IDs stop at the roadmap, so a plan that misses a requirement can pass review. SDD Core adds requirement tracing, a CLI that makes the work more deterministic, living specs (documents that describe what the system does now) and project configuration.

## North star

**S-02: user can validate a `context/` folder with the CLI and see every requirement that has no coverage** — chosen because it gives the same answer every time, which suits the quality goal, and shows lost requirements before any code is written.

> "North star" here means the smallest end-to-end slice that would show the product idea works. It is placed as early as its prerequisites allow.

S-02 finds gaps in the plan; it does not prove that code was built. S-03 does that and meets the PRD's primary success criterion, so it comes next.

## At a glance

| ID | Change ID | Outcome (user can …) | Prerequisites | PRD refs | Status |
| --- | --- | --- | --- | --- | --- |
| F-01 | requirement-tracing-format | (foundation) one agreed format says how a `context/` folder opts in, how a change lists its requirements and how a plan shows coverage, with sample folders (old, upgraded and deliberately incomplete) and their expected results | — | FR-002, FR-004, FR-015, Constraints & Compatibility | done |
| F-02 | cli-base | (foundation) an installable CLI runs offline on macOS and Linux, finds `context/` folders and is tested on every pull request to this repo | — | FR-010, FR-016, Quality requirements | done |
| F-03 | repeatable-agent-checks | (foundation) a scenario can be run against an agent a set number of times, with a pass count and saved results | — | FR-005, Success Criteria (Primary) | done |
| S-01 | trace-requirements-to-plan | opt a `context/` folder in to tracing, create a change that carries its roadmap slice's requirement IDs, and see which plan phase covers each one | F-01 | FR-002, FR-004, FR-015, FR-018 | done |
| S-02 | report-uncovered-requirements | validate a `context/` folder with the CLI and see every requirement that has no coverage, including IDs that no longer match the PRD or roadmap | F-01, F-02, S-01 | FR-010, FR-015, FR-016, FR-018 | done |
| S-03 | block-missed-requirements | run a review that checks each requirement against code and tests, names any missed must-have, and blocks approval until it is built or a person waives it with a reason | F-03, S-02 | US-01, FR-005, FR-006, FR-016, FR-017 | done |
| S-04 | trace-changes-without-prd | list requirements in a change that has no PRD, or state that it has no behaviour to trace, and have the CLI check it the same way | S-02 | FR-003, FR-010 | done |
| S-05 | validate-context-in-ci | run the CLI's validation on every pull request in their own repo | S-02 | FR-012 | proposed |
| S-06 | brownfield-requirement-ids | write a PRD for an existing system whose scope items have requirement IDs and priorities | — | FR-001 | done |
| S-07 | cli-change-status | get the current state of changes from the CLI | F-01, F-02 | FR-009, FR-015 | done |
| S-08 | cli-change-lifecycle | create a change, assign IDs and archive a change with the CLI, which refuses when unsure | S-01, S-07 | FR-011, FR-016 | proposed |
| S-09 | living-capability-specs | read what the system does now in specs organized by capability, and draft a spec update during planning that ships in the same pull request as the code | S-03, S-08 | FR-007, FR-008 | proposed |
| S-10 | project-background | have every skill use the project's background by pointing to files the team already keeps | F-01 | FR-013, FR-015 | proposed |
| S-11 | document-rules | set extra rules per document type, such as PRDs, plans or reviews, which only add to the built-in checks | S-10 | FR-014 | proposed |

## Streams

Navigation aid — groups items that share a Prerequisites chain. Canonical ordering still lives in the dependency graph below; this table is the proposed reading order across parallel tracks.

| Stream | Theme | Chain | Note |
| --- | --- | --- | --- |
| A | Requirement coverage | `F-01` → `S-01` → `S-02` → `S-04` / `S-05` | Contains the north star; `S-02` also needs `F-02` from Stream C. |
| B | Review gate | `F-03` → `S-03` | Joins Stream A at `S-02`; meets the primary success criterion. |
| C | CLI state and specs | `F-02` → `S-07` → `S-08` → `S-09` | Read-only commands come before ones that write. `S-07` needs `F-01`, `S-08` needs `S-01`, `S-09` needs `S-03`. |
| D | Project configuration | `S-10` → `S-11` | Starts after `F-01` from Stream A; no CLI needed. |
| E | PRDs for existing systems | `S-06` | Standalone; can be built at any time. |

## Baseline

What's already in place in the codebase as of `2026-12-08` (auto-researched + user-confirmed).
Foundations below assume these are present and do NOT re-scaffold them.

- **Frontend (user surface):** partial — 28 skills under `skills/`; no CLI and no package manifest.
- **Backend / API (logic):** partial — state rules are prose in `skills/sdd-project-run/references/project-state.md`; `scripts/validate-orchestration-evals.sh` holds a hand-written model of some rules.
- **Data (`context/` formats):** partial — PRD, roadmap and change formats exist. PRD scope items for existing systems have no IDs (`skills/sdd-shape/references/prd-schema.md`), changes have no requirement list (`skills/sdd-new/SKILL.md`), there are no living specs, and `.sdd.yml` holds only the layout.
- **Auth:** absent — not needed; the PRD makes no access control changes.
- **Deploy / infra:** partial — plugin marketplace (`.claude-plugin/marketplace.json`) and CI for this repo (`.github/workflows/validate.yml`); no CLI distribution and no check for users' `context/` folders.
- **Observability:** partial — run logs and saved reviews exist. Agent test cases are written in `skills/sdd-project-run/references/eval-cases.md`, but nothing runs them automatically.

## Foundations

### F-01: Requirement tracing format

- **Outcome:** (foundation) one agreed format says how a `context/` folder opts in, how a change lists its requirements and how a plan shows coverage, with sample folders (old, upgraded and deliberately incomplete) and their expected results.
- **Change ID:** requirement-tracing-format
- **PRD refs:** FR-002, FR-004, FR-015, Constraints & Compatibility
- **Unlocks:** S-01, S-02, S-07, S-10; the shared test cases that FR-009 requires the CLI and skills to agree on
- **Prerequisites:** —
- **Parallel with:** F-02, F-03, S-06
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Everything that traces requirements reads this format, so a mistake here spreads. Settling it first, with old folders among the samples, protects existing projects.
- **Status:** done

### F-02: CLI base

- **Outcome:** (foundation) an installable CLI runs offline on macOS and Linux, finds `context/` folders and is tested on every pull request to this repo.
- **Change ID:** cli-base
- **PRD refs:** FR-010, FR-016, Quality requirements
- **Unlocks:** S-02, S-07
- **Prerequisites:** —
- **Parallel with:** F-01, F-03, S-01, S-06, S-10, S-11
- **Blockers:** —
- **Unknowns:**
  - What may the CLI require on a user's machine, and how is it installed and updated? — Owner: user. Block: no.
  - How do Codex and Cursor copies get the CLI (Open Roadmap Question 2)? — Owner: user. Block: no.
- **Risk:** This is the repo's first application code. A poor install choice is costly to change once teams use it, so settle both questions while planning this item.
- **Status:** done

### F-03: Repeatable agent checks

- **Outcome:** (foundation) a scenario can be run against an agent a set number of times, with a pass count and saved results.
- **Change ID:** repeatable-agent-checks
- **PRD refs:** FR-005, Success Criteria (Primary)
- **Unlocks:** S-03; the check that review blocks an omitted must-have in 10 of 10 runs
- **Prerequisites:** —
- **Parallel with:** F-01, F-02, S-01, S-02, S-04, S-05, S-06, S-07, S-08, S-10, S-11
- **Blockers:** —
- **Unknowns:**
  - Where do repeated agent runs execute, and what usage cost is acceptable? — Owner: user. Block: no.
- **Risk:** Today's agent test cases are written down but nothing runs them. Without this, the PRD's primary success criterion can't be measured.
- **Status:** done

## Slices

### S-01: Trace requirements into the plan

- **Outcome:** user can opt a `context/` folder in to tracing, create a change that carries its roadmap slice's requirement IDs, and see which plan phase covers each one.
- **Change ID:** trace-requirements-to-plan
- **PRD refs:** FR-002, FR-004, FR-015, FR-018
- **Prerequisites:** F-01
- **Parallel with:** F-02, F-03, S-06, S-07, S-10, S-11
- **Blockers:** —
- **Unknowns:**
  - What happens when an old Codex or Cursor copy meets an upgraded folder (Open Roadmap Question 2)? — Owner: user. Block: no.
- **Risk:** IDs stop at the roadmap today, so the north star has nothing to check below that level until this lands. It must not add questions to the normal flow. Before anyone can opt in, `/sdd-roadmap` must read the current PRD rather than only `prd.md`. F-01 left more points for this slice in its plan and its `follow-ups/review-fixes.md`.
- **Status:** done

### S-02: Report uncovered requirements

- **Outcome:** user can validate a `context/` folder with the CLI and see every requirement that has no coverage, including IDs that no longer match the PRD or roadmap.
- **Change ID:** report-uncovered-requirements
- **PRD refs:** FR-010, FR-015, FR-016, FR-018
- **Prerequisites:** F-01, F-02, S-01
- **Parallel with:** F-03, S-06, S-07, S-08, S-10, S-11
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Placed as early as its prerequisites allow. Results must say what was checked and never imply the code is done. Folders that predate tracing must not fail, and skills must say when the check is skipped because the CLI is missing. F-01 left points for this slice in its `follow-ups/review-fixes.md`.
- **Status:** done

### S-03: Block missed requirements at review

- **Outcome:** user can run a review that checks each requirement against code and tests, names any missed must-have, and blocks approval until it is built or a person waives it with a reason.
- **Change ID:** block-missed-requirements
- **PRD refs:** US-01, FR-005, FR-006, FR-016, FR-017
- **Prerequisites:** F-03, S-02
- **Parallel with:** S-04, S-05, S-06, S-07, S-08, S-10, S-11
- **Blockers:** —
- **Unknowns:**
  - How do runs started before the upgrade resume, and are waivers kept on resume (Open Roadmap Question 1)? — Owner: user. Block: no.
- **Risk:** This slice meets the PRD's primary success criterion, so it follows the north star directly. Agent judgment varies between runs, and an unattended run must stop rather than waive its own gap.
- **Status:** done

### S-04: Trace changes without a PRD

- **Outcome:** user can list requirements in a change that has no PRD, or state that it has no behaviour to trace, and have the CLI check it the same way.
- **Change ID:** trace-changes-without-prd
- **PRD refs:** FR-003, FR-010
- **Prerequisites:** S-02
- **Parallel with:** F-03, S-03, S-05, S-06, S-07, S-08, S-09, S-10, S-11
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Reuses the checks from S-02. The "no behaviour to trace" statement could become an easy way around tracing, so it must stay visible to the reviewer.
- **Status:** done

### S-05: Validate on every pull request

- **Outcome:** user can run the CLI's validation on every pull request in their own repo.
- **Change ID:** validate-context-in-ci
- **PRD refs:** FR-012
- **Prerequisites:** S-02
- **Parallel with:** F-03, S-03, S-04, S-06, S-07, S-08, S-09, S-10, S-11
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Enforces the rules even when someone skips the review. It follows S-02 so that teams don't automate checks that are still changing.
- **Status:** proposed

### S-06: Requirement IDs for existing systems

- **Outcome:** user can write a PRD for an existing system whose scope items have requirement IDs and priorities.
- **Change ID:** brownfield-requirement-ids
- **PRD refs:** FR-001
- **Prerequisites:** —
- **Parallel with:** F-01, F-02, F-03, S-01, S-02, S-03, S-04, S-05, S-07, S-08, S-09, S-10, S-11
- **Blockers:** —
- **Unknowns:**
  - When does the sibling sdd-pm-toolkit, which shares the PRD format, adopt the same change? — Owner: user. Block: no.
- **Risk:** Has no prerequisites and can be built at any time. It isn't needed for the north star because this project's PRD already has IDs. Until it ships, other PRDs for existing systems can't be traced.
- **Status:** done

### S-07: See the state of changes

- **Outcome:** user can get the current state of changes from the CLI.
- **Change ID:** cli-change-status
- **PRD refs:** FR-009, FR-015
- **Prerequisites:** F-01, F-02
- **Parallel with:** F-03, S-01, S-02, S-03, S-04, S-05, S-06, S-10, S-11
- **Blockers:** —
- **Unknowns:** —
- **Risk:** State rules are prose today. The CLI and skills must give the same answer on the shared sample folders, or agents will act on conflicting states.
- **Status:** done

### S-08: Create and archive changes with the CLI

- **Outcome:** user can create a change, assign IDs and archive a change with the CLI, which refuses when unsure.
- **Change ID:** cli-change-lifecycle
- **PRD refs:** FR-011, FR-016
- **Prerequisites:** S-01, S-07
- **Parallel with:** F-03, S-02, S-03, S-04, S-05, S-06, S-10, S-11
- **Blockers:** —
- **Unknowns:**
  - What does "never overwrites existing files" allow (Open Roadmap Question 4)? — Owner: user. Block: no.
- **Risk:** The first CLI commands that write to users' work, so they follow the read-only ones. Archiving needs edits that the current no-overwrite wording appears to forbid; answer that question before planning.
- **Status:** proposed

### S-09: Living specs by capability

- **Outcome:** user can read what the system does now in specs organized by capability, and draft a spec update during planning that ships in the same pull request as the code.
- **Change ID:** living-capability-specs
- **PRD refs:** FR-007, FR-008
- **Prerequisites:** S-03, S-08
- **Parallel with:** S-04, S-05, S-06, S-10, S-11
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Needs review to check the final spec against the code, and permanent IDs from the CLI. An update must never drop a requirement without showing it. Parallel edits to one spec may conflict in git, which the PRD accepts.
- **Status:** proposed

### S-10: Shared project background

- **Outcome:** user can have every skill use the project's background by pointing to files the team already keeps.
- **Change ID:** project-background
- **PRD refs:** FR-013, FR-015
- **Prerequisites:** F-01
- **Parallel with:** F-02, F-03, S-01, S-02, S-03, S-04, S-05, S-06, S-07, S-08, S-09
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Independent of the CLI. It touches every skill, so it is likely to conflict with other work in progress even though nothing depends on it except S-11.
- **Status:** proposed

### S-11: Extra rules per document type

- **Outcome:** user can set extra rules per document type, such as PRDs, plans or reviews, which only add to the built-in checks.
- **Change ID:** document-rules
- **PRD refs:** FR-014
- **Prerequisites:** S-10
- **Parallel with:** F-02, F-03, S-01, S-02, S-03, S-04, S-05, S-06, S-07, S-08, S-09
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Extends the configuration from S-10. A rule that weakens a built-in check would undermine the review gate, so conflicts must resolve in favour of the built-in check.
- **Status:** proposed

## Backlog Handoff

| Roadmap ID | Change ID | Suggested issue title | Ready for `/sdd-plan` | Notes |
| --- | --- | --- | --- | --- |
| F-01 | requirement-tracing-format | Define the requirement tracing format and sample folders | done | Archived 2026-12-08 → `context/archive/2026-12-08-requirement-tracing-format/` |
| F-02 | cli-base | Create the installable CLI base | done | Archived 2026-12-12 → `context/archive/2026-12-12-cli-base/` |
| F-03 | repeatable-agent-checks | Run agent scenarios repeatedly and count passes | done | Archived 2026-12-13 → `context/archive/2026-12-12-repeatable-agent-checks/` |
| S-01 | trace-requirements-to-plan | Carry requirement IDs from roadmap to plan | done | Archived 2026-12-14 → `context/archive/2026-12-12-trace-requirements-to-plan/` |
| S-02 | report-uncovered-requirements | Report requirements with no coverage from the CLI | done | Archived 2026-12-14 → `context/archive/2026-12-14-report-uncovered-requirements/` |
| S-03 | block-missed-requirements | Block approval when a must-have requirement is missing | done | Archived 2026-12-15 → `context/archive/2026-12-15-block-missed-requirements/` |
| S-04 | trace-changes-without-prd | Support requirements in changes that have no PRD | done | Archived 2026-12-15 → `context/archive/2026-12-15-trace-changes-without-prd/` |
| S-05 | validate-context-in-ci | Run context validation on users' pull requests | no | Needs S-02 |
| S-06 | brownfield-requirement-ids | Add requirement IDs to PRDs for existing systems | done | Archived 2026-12-17 → `context/archive/2026-12-17-brownfield-requirement-ids/` |
| S-07 | cli-change-status | Report the state of changes from the CLI | done | Archived 2026-12-21 → `context/archive/2026-12-17-cli-change-status/` |
| S-08 | cli-change-lifecycle | Create changes, assign IDs and archive from the CLI | no | Needs S-01, S-07 |
| S-09 | living-capability-specs | Keep living specs organized by capability | no | Needs S-03, S-08 |
| S-10 | project-background | Let skills use existing project background files | no | Needs F-01 |
| S-11 | document-rules | Support extra rules per document type | no | Needs S-10 |

## Open Roadmap Questions

Copied from the PRD, where none is marked as blocking.

1. **How do runs started before the upgrade resume, and are waivers kept on resume (FR-017)?** Owner: user. Block: no. Affects: S-03.
2. **How do Codex and Cursor copies get the CLI, and what happens when an old copy meets an upgraded folder (FR-018)?** Owner: user. Block: no. Affects: F-02, S-01, S-02.
3. **Is a fast path for small changes a later project or ruled out?** It was neither selected for scope nor marked as a non-goal. Owner: user. Block: no. Affects: none; not in scope.
4. **What does "never overwrites existing files" allow (FR-011)?** Archiving has to update `change.md` and the roadmap, so the CLI needs some edits to existing files. Owner: user. Block: no. Affects: S-08.
5. **Who uses sdd-toolkit today, and roughly how many people?** Not captured during shaping; only the target after release was (the maintainer or a handful of people). Owner: user. Block: no. Affects: none.

## Parked

- **Hooks and custom workflows** — Why parked: PRD §Non-Goals; teams can't add actions around steps or reorder the process.
- **Automatic spec merging** — Why parked: PRD §Non-Goals; agents edit spec text and the CLI checks the result.
- **Documenting a whole existing system up front** — Why parked: PRD §Non-Goals; specs grow one change at a time.

## Done

- **F-01: (foundation) one agreed format says how a `context/` folder opts in, how a change lists its requirements and how a plan shows coverage, with sample folders (old, upgraded and deliberately incomplete) and their expected results** — Archived 2026-12-08 → `context/archive/2026-12-08-requirement-tracing-format/`. Lesson: —.
- **F-02: (foundation) an installable CLI runs offline on macOS and Linux, finds `context/` folders and is tested on every pull request to this repo** — Archived 2026-12-12 → `context/archive/2026-12-12-cli-base/`. Lesson: —.
- **F-03: (foundation) a scenario can be run against an agent a set number of times, with a pass count and saved results** — Archived 2026-12-13 → `context/archive/2026-12-12-repeatable-agent-checks/`. Lesson: —.
- **S-01: user can opt a `context/` folder in to tracing, create a change that carries its roadmap slice's requirement IDs, and see which plan phase covers each one** — Archived 2026-12-14 → `context/archive/2026-12-12-trace-requirements-to-plan/`. Lesson: —.
- **S-02: user can validate a `context/` folder with the CLI and see every requirement that has no coverage, including IDs that no longer match the PRD or roadmap** — Archived 2026-12-14 → `context/archive/2026-12-14-report-uncovered-requirements/`. Lesson: —.
- **S-03: user can run a review that checks each requirement against code and tests, names any missed must-have, and blocks approval until it is built or a person waives it with a reason** — Archived 2026-12-15 → `context/archive/2026-12-15-block-missed-requirements/`. Lesson: —.
- **S-04: user can list requirements in a change that has no PRD, or state that it has no behaviour to trace, and have the CLI check it the same way** — Archived 2026-12-15 → `context/archive/2026-12-15-trace-changes-without-prd/`. Lesson: —.
- **S-06: user can write a PRD for an existing system whose scope items have requirement IDs and priorities** — Archived 2026-12-17 → `context/archive/2026-12-17-brownfield-requirement-ids/`. Lesson: —.
- **S-07: user can get the current state of changes from the CLI** — Archived 2026-12-21 → `context/archive/2026-12-17-cli-change-status/`. Lesson: —.
