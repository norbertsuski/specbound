<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Close the Skipped Review Findings on the Requirement-Form Rules

- **Plan**: context/changes/form-rules-followups/plan.md
- **Scope**: Full plan (2 of 2 phases), at 8e765eb
- **Date**: 2026-12-17
- **Verdict**: REJECTED
- **Findings**: 1 critical, 2 warnings, 5 observations

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | WARNING |
| Scope Discipline    | PASS    |
| Safety & Quality    | WARNING |
| Architecture        | PASS    |
| Pattern Consistency | PASS    |
| Success Criteria    | PASS    |
| Requirements        | FAIL    |

## Requirements

| ID     | Priority  | Verdict | Evidence | Record |
| ------ | --------- | ------- | -------- | ------ |
| FR-001 | must-have | PARTIAL | code: tracing-in-skills.md "Backfill and drift" (no-ID keep branch), "Re-planning" intro; test: validate-structure.sh 14b guards. Missing: sdd-plan Step 2 item 7 still sends every roadmap own/none to the drift question; Step 4 writes a re-plan update only off-roadmap; untraced clause and Re-planning pointer unguarded | none |
| FR-002 | must-have | BUILT | code: tracing-in-skills.md non-answers list, late-answer paragraph; test: 14b guards "A reply chooses only when it names a form", the recommendation bullet | none |
| FR-003 | must-have | BUILT | code: tracing-in-skills.md no-wait paragraph, sdd-plan Step 2 item 7; test: 14b and sdd-plan loop guards; scenario plan-leaves-form-to-person 10 of 10 | none |
| FR-004 | must-have | BUILT | code: validate-structure.sh 14b, sdd-plan loop, plain hand-off tail check; test: break-checks of each guard, no false fail on the /sdd-implement clipboard line | none |

Missed must-haves: FR-001

## Document checks (specbound validate)

No findings. A pass means no gaps were found in the documents. It never means that the code is built.

## Findings

### F1 — FR-001 — PARTIAL: no-ID roadmap item keeps the form

- **Severity**: ❌ CRITICAL
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Requirements
- **Location**: skills/sdd-plan/SKILL.md Step 2 item 7, Step 4; skills/sdd-shape/references/tracing-in-skills.md "Backfill and drift"
- **Detail**: The keep branch exists only in the contract. /sdd-plan item 7 says a roadmap change with own or none gets the drift question, and Step 4 writes a re-plan update only for a change on no roadmap. "A check accepts the form there" is false when project_slug is missing or names another project (project-invalid). The untraced clause and the Re-planning pointer had no guard.
- **Fix**: Route item 7 and Step 4 by what "Backfill and drift" settled; keep only when project_slug names the project, else the drift case; guard the new sentences.
- **Decision**: FIXED

### F2 — Late reply rule misreads an in-turn answer

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: skills/sdd-shape/references/tracing-in-skills.md non-answers list, late-answer paragraph
- **Detail**: "whenever it is given" made a plain "go with your recommendation", sent as the direct reply to the form question asked in turn, a non-answer. The two places also worded the condition differently.
- **Fix**: Narrow it: a reply while the form question is the only open question refers to it; the non-answer covers a reply after the hand-off or next to other questions. Same wording in both places.
- **Decision**: FIXED (the person chose "Narrow it")

### F3 — The plan listed only the contract for item 1

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: context/changes/form-rules-followups/plan.md Phase 1 item 1
- **Detail**: Root of F1: /sdd-plan was not in the item's file list.
- **Fix**: Covered by the F1 fix.
- **Decision**: FIXED (via F1)

### F4 — An item listing only undefined IDs also gives no ID

- **Severity**: OBSERVATION
- **Dimension**: Plan Adherence
- **Location**: skills/sdd-shape/references/tracing-in-skills.md "Backfill and drift"
- **Fix**: Say "no FR or US that the PRD defines".
- **Decision**: FIXED

### F5 — Untraced-project none on a roadmap sent to Re-planning

- **Severity**: OBSERVATION
- **Dimension**: Pattern Consistency
- **Location**: skills/sdd-shape/references/tracing-in-skills.md "Backfill and drift"
- **Fix**: Extend the off-roadmap exception (a check skips it).
- **Decision**: FIXED

### F6 — Drift case closing claim still false for a project change

- **Severity**: OBSERVATION
- **Dimension**: Plan Adherence
- **Location**: skills/sdd-shape/references/tracing-in-skills.md drift case
- **Fix**: Name project-invalid for a different project.
- **Decision**: FIXED

### F7 — Plain hand-off check limits

- **Severity**: OBSERVATION
- **Dimension**: Safety & Quality
- **Location**: scripts/validate-structure.sh plain hand-off check
- **Detail**: Catches only the literal <change-id> and /sdd-, and its tail runs to the end of the line.
- **Decision**: ACCEPTED

### F8 — Batches ran on a dirty tree

- **Severity**: OBSERVATION
- **Dimension**: Plan Adherence
- **Location**: .agent-runs/20261216-144558Z…, 20261216-144953Z…
- **Detail**: Only context/ files were dirty; skill text matched the released text.
- **Decision**: ACCEPTED (the re-proof after triage runs on a committed tree)
