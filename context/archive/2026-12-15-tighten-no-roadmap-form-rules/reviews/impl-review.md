<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Tighten the Requirement-Form Rules for Changes on No Roadmap

- **Plan**: context/changes/tighten-no-roadmap-form-rules/plan.md
- **Scope**: Phases 1–3 of 3 (full plan, third fresh review, at 43b8783)
- **Date**: 2026-12-16
- **Verdict**: APPROVED
- **Findings**: 0 critical, 1 warning, 4 observations

Earlier reviews of this change (REJECTED: FR-003 and FR-005, then FR-003) and their triage decisions are in git history at 5ccf6fb and 43b8783. Skipped follow-ups from them: F4 (drift question for a roadmap item with no IDs), F7 ("go with your recommendation" after the hand-off), F8 (the "unattended /sdd-run" example).

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | PASS    |
| Scope Discipline    | WARNING |
| Safety & Quality    | PASS    |
| Architecture        | PASS    |
| Pattern Consistency | PASS    |
| Success Criteria    | PASS    |
| Requirements        | PASS    |

## Requirements

| ID     | Priority  | Verdict | Evidence | Record |
| ------ | --------- | ------- | -------- | ------ |
| FR-001 | must-have | BUILT   | code: tracing-in-skills.md :125-131, :134-135, :138-146, sdd-plan/SKILL.md :387; check: guards "act as the next case says, for `own` as for `none`." and "An `own` form never" (mutations fail) | none |
| FR-002 | must-have | BUILT   | code: tracing-in-skills.md :276-281, :285-287, sdd-plan/SKILL.md :391, :730, :738; check: guards "An answer given after the hand-off counts.", "and the reply chooses", "answers the requirement-form question after the hand-off"; attended reply shown by text and guards only | none |
| FR-003 | must-have | BUILT   | code: tracing-in-skills.md :125-130, :172-173, :323-345, sdd-plan/SKILL.md :387; check: guards on the routing phrase, ", or contradicts a `none`" and the section heading (mutations fail) | none |
| FR-004 | must-have | BUILT   | code: tracing-in-skills.md :247-274, sdd-plan/SKILL.md :392; check: no-wait guards incl. "Stop and wait for a reply when a", "ask and wait for the reply"; scenario plan-leaves-form-to-person 10 of 10 at 5ccf6fb (later edits are off its path) | none |
| FR-005 | must-have | BUILT   | code: sdd-plan/SKILL.md :688, :730, plain-mode.md :44-50, :114-116; check: guard on the plain sentence and the negative check against any `/sdd-plan` in the plain hand-off | none |
| FR-006 | must-have | BUILT   | code/check: validate-structure.sh 14b (:333-357) and :371-391, occurrence-counted exact-once; mutations (deleted row, deleted paragraph, same-line duplicates) fail | none |

Missed must-haves: none

## Document checks (specbound validate)

No problems found in this change's documents (tracing: pass, structure: pass). A pass means no gaps were found in the documents. It never means that the code is built.

## Findings

### F1 — Recorded deviations from the plan

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Scope Discipline
- **Location**: tracing-in-skills.md non-answers list; validate-structure.sh 14b
- **Detail**: The plan kept the non-answers list unchanged and listed only new guard phrases. Review triage added the plan-approval bullet, exact-once on older phrases and further guards, each a recorded decision.
- **Fix**: Accept.
- **Decision**: ACCEPTED (recorded triage decisions)

### F2 — The "ask" half of the Re-planning bullet is not guarded

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: tracing-in-skills.md:331-333
- **Detail**: Turning "show the difference and ask once … or keep it" into an unconditional update passes all checks; the trigger is guarded.
- **Fix**: Guard "show the difference and ask once: update".
- **Decision**: SKIPPED (follow-up)

### F3 — The plain hand-off negative check covers only `/sdd-plan`

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/validate-structure.sh:383-391
- **Detail**: A Change ID placeholder, another command or a finding code added to the plain line still passes; the comment scopes the check to the re-plan command.
- **Fix**: Also reject `<change-id>` in that line.
- **Decision**: SKIPPED (follow-up)

### F4 — Short guard fragment "An `own` form never"

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: tracing-in-skills.md:134-135
- **Detail**: Rewriting the rest of the sentence passes; matches the repo's fragment-guard pattern.
- **Fix**: Guard the full clause "An `own` form never counts as the same IDs".
- **Decision**: SKIPPED (follow-up)

### F5 — README says the batches ran on "that final text"

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: fixtures/scenarios/README.md:29
- **Detail**: One sentence (the `own` never-same-IDs line) landed after the batches; it is off the scenario's path, so the proof stands. Related: with an item that lists no IDs, the drift case's closing claim (`change-gap` or `change-extra`) is false for `own` — belongs with the skipped F4 follow-up of the earlier review.
- **Fix**: Say "on the text it tests" in a later edit.
- **Decision**: SKIPPED (follow-up)
