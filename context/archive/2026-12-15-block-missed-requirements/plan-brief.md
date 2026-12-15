# Block Missed Requirements at Review — Plan Brief

> Full plan: `context/changes/block-missed-requirements/plan.md`

## What & Why

Roadmap item S-03 of `sdd-core`. A user can run a review that checks each requirement against code and tests, names any missed must-have, and blocks approval until it is built or a person waives it with a reason. This meets the PRD's primary success criterion: review blocks a deliberately omitted must-have in 10 of 10 repeated runs.

## Starting Point

Review compares code with the plan across six dimensions (seven in the shared reviewer reference). Its only link to requirements is the `specbound validate` block, which never blocks. Every gate (CI, `/sdd-run`, `/sdd-project-run`) already stops on `REJECTED`. There is no waiver concept anywhere. The F-03 agent runner works, but its follow-ups F1–F10 are open.

## Desired End State

Every review prints a **Requirements** dimension and a table that gives each traced requirement BUILT / PARTIAL / MISSING / NOT VERIFIED with code and test citations. An unaccepted must-have gap makes the review `REJECTED` and names the ID. In attended triage a person can build it, waive it, or record that they checked it. That record is a line under `## Waivers` in `change.md`, which the CLI checks. Unattended runs stop and name the IDs, and never waive. Old or untraced changes show `NOT CHECKED`.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Which reviews | `/sdd-impl-review` + shared reviewer reference (`/sdd-run` unattended, CI) | Every path that can approve applies the same rule. | Plan |
| Verdict | New Requirements dimension; FAIL forces `REJECTED` | Every gate already blocks on `REJECTED`, so there is no new state and no CI grep changes. | Plan |
| Where waivers live | `## Waivers` section in `change.md` | Survives re-review, resume and archive, and the CLI can check it. | Plan |
| "Not verified" | Same section, kind `checked` (beside `waived`) | One mechanism, but accepted gaps stay distinct from verified ones. | Plan |
| Evidence | BUILT needs code AND test; otherwise PARTIAL / MISSING / NOT VERIFIED | Matches FR-005 and is hardest to rubber-stamp. | Plan |
| Unattended | `Verification: REJECTED` + Human actions per ID; never waives | No new FACTORY RESULT state; `/sdd-project-run` already stops. | Plan |
| Plan's "Not covered" reason | Still blocks; prefilled as the suggested waiver reason | Only a person waives at review; plans may be written unattended. | Plan |
| Old changes | `NOT CHECKED` with reason; never newly blocked | FR-015/FR-017: in-flight and pre-opt-in work keeps working. | Plan |
| CLI role | Grammar check: 3 errors, 2 infos; waived `plan-gap` becomes a warning | Deterministic record format; a waived change can still pass `validate`. | Plan |
| Waiver lifetime | Holds while the change lists the ID | Kept on resume; simple and deterministic. | Plan |
| Proof | Blocking scenario (10/10) + control (3/3) | Shows it blocks, and that it isn't "always reject". | Plan |
| Runner debt | Fix F2, F3, F5, F7, F10 first | The 10/10 claim needs a trustworthy runner. | Plan |
| Headless review | No answer → save report only, end on the verdict | The scenario runs non-interactively, and this is correct for any headless use. | Plan |

## Scope

**In scope:** runner fixes (5); the waiver contract, CLI checks and samples; the Requirements gate in `/sdd-impl-review`, the reviewer reference, `/sdd-impl-review-ci`, `/sdd-run` and `/sdd-project-run`; eval cases RQ-01–05; two agent scenarios; v0.11.0; a dogfood review.

**Out of scope:** a new verdict word; the CLI reading code; waiver expiry; `own`/`none` authoring (S-04); CI in users' repos (S-05); living specs (S-09); runner fixes F1, F4, F6, F8 and F9; `sdd-pm-toolkit`.

## Architecture / Approach

The contract owns the `## Waivers` grammar, and the CLI enforces it. `/sdd-impl-review` adds a third parallel sub-agent that judges each requirement against code and tests without seeing waivers. The main context then applies person-written records and grades the dimension. The shared reviewer reference mirrors the rule for unattended and CI review. All gates already treat `REJECTED` as blocking, so orchestration gains only Human-action text, a never-waive guardrail and eval cases.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Harden runner | F2, F3, F5, F7, F10 fixed and tested | Process-group handling differs on macOS and Linux |
| 2. Waiver format + CLI | Contract section, 5 codes, 2 samples, bundle | Grammar too strict for hand-written lines |
| 3. Gate in `/sdd-impl-review` | Requirements dimension, evidence, triage records, headless save | Agent over-calls BUILT; mitigated by the dual-citation rule |
| 4. Unattended, CI, orchestration | Reviewer reference (8 dims), CI text, `/sdd-run` and `/sdd-project-run`, RQ cases | Rewording a phrase the validators grep |
| 5. Agent scenarios | Blocking 10/10 + control 3/3 | Cost and flakiness of a two- or three-agent review per run |
| 6. Release + dogfood | v0.11.0, docs, review of this change | The gate's own review is REJECTED on a real gap |

**Prerequisites:** F-03 and S-02 are done (v0.10.0 on `main`). The live scenario batches use the maintainer's Claude usage.
**Estimated effort:** about 5–7 sessions over 6 phases. Phases 1 and 2 can run in parallel; Phases 3 and 5 are the largest.

## Requirement Coverage

Coverage shows where the work is planned. It does not show that the work is built.

| Requirement | Priority | Phase(s) |
| --- | --- | --- |
| US-01 Review catches a missed requirement | must-have | 3, 5 |
| FR-005 Check each requirement against code and tests; evidence or "not verified"; a missed must-have blocks | must-have | 3, 4, 5 |
| FR-006 A person can waive a missed must-have with a reason; an unattended run stops | must-have | 2, 3, 4 |
| FR-016 Everything runs without the CLI; skills say when checks are skipped | must-have | 3, 6 |
| FR-017 Resume interrupted `/sdd-run` / `/sdd-project-run` from files on disk | must-have | 2, 4 |

## Open Risks & Assumptions

- Agent judgment varies between runs. The dual-citation rule and the control scenario reduce this but don't remove it. If 10/10 fails, tighten the Agent 3 instructions before raising limits.
- Without the CLI, the review parses `## Waivers` itself, so a typo'd record silently doesn't count. That is safe, because it keeps blocking.
- Roadmap Open Question 1 is answered here: pre-upgrade runs resume as before, with Requirements `NOT CHECKED`, and waivers are kept because they live in `change.md`.
- Old Codex and Cursor copies won't apply the gate until they are re-copied.

## Success Criteria (Summary)

- A review of a change with an unbuilt must-have says `REJECTED` and names the ID, in 10 of 10 live runs, and never in the control.
- A person can waive the gap with a reason, and the next review honours it, also after a resumed `/sdd-run`.
- Old and untraced folders review exactly as before, with `NOT CHECKED` shown.
