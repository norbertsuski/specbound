<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Close the Skipped Review Findings on the Requirement-Form Rules

- **Plan**: context/changes/form-rules-followups/plan.md
- **Scope**: Full plan (2 of 2 phases), at ccddf7f plus the uncommitted README row
- **Date**: 2026-12-17
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical, 3 warnings, 5 observations
- **Earlier passes**: REJECTED at 8e765eb (FR-001); REJECTED at 471a96f (FR-001, FR-004). Fixes landed in 471a96f and ccddf7f.

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | PASS    |
| Scope Discipline    | PASS    |
| Safety & Quality    | WARNING |
| Architecture        | PASS    |
| Pattern Consistency | WARNING |
| Success Criteria    | PASS    |
| Requirements        | PASS    |

## Requirements

| ID     | Priority  | Verdict | Evidence | Record |
| ------ | --------- | ------- | -------- | ------ |
| FR-001 | must-have | BUILT | code: tracing-in-skills.md "Backfill and drift" no-ID branch, Re-planning intro; sdd-plan Step 1, Step 2 item 7, Step 4; walked against the bundled CLI for traced/untraced, own/none, slug correct/missing/other; test: 14b and sdd-plan guards | none |
| FR-002 | must-have | BUILT | code: tracing-in-skills.md non-answers list, in-turn sentence, late-answer paragraph; sdd-plan Step 5 item 5; test: 14b and sdd-plan guards | none |
| FR-003 | must-have | BUILT | code: no-wait paragraph, sdd-plan Step 2 item 7; test: guards in both files; scenario 10 of 10 at ccddf7f, clean tree | none |
| FR-004 | must-have | BUILT | code: validate-structure.sh 14b, sdd-plan loop, plain hand-off tail and whole-line checks; test: break-check of every guard | none |

Missed must-haves: none

## Document checks (specbound validate)

No findings. A pass means no gaps were found in the documents. It never means that the code is built.

## Findings

### F1 — "a check skips" a none on an untraced project is false when project_slug names a traced project

- **Severity**: ⚠️ WARNING
- **Dimension**: Safety & Quality
- **Location**: tracing-in-skills.md no-ID branch, Re-planning intro; sdd-plan Step 2 item 7
- **Fix**: "a `none` whose `project_slug` names no traced project", in all three places; guarded.
- **Decision**: FIXED

### F2 — A blanket instruction given in turn could count as an answer

- **Severity**: ⚠️ WARNING
- **Dimension**: Safety & Quality
- **Location**: tracing-in-skills.md in-turn sentence
- **Fix**: The in-turn reply counts only when it answers the question; a general instruction or a reply that does not choose is still not an answer; guarded.
- **Decision**: FIXED

### F3 — "Writing" said to add no project_slug

- **Severity**: ⚠️ WARNING
- **Dimension**: Pattern Consistency
- **Location**: tracing-in-skills.md "Writing"
- **Fix**: A roadmap change gets the `project_slug` "Backfill and drift" settled; guarded.
- **Decision**: FIXED

### F4 — Unguarded fragments of the no-ID rule

- **Severity**: OBSERVATION
- **Decision**: FIXED ("only `project_slug` may be set", the untraced-slug sentence and the no-project case are guarded)

### F5 — A project_slug that names no project was not covered; a second slug question after "Find the roadmap item"

- **Severity**: OBSERVATION
- **Decision**: FIXED (asked once, with the project-invalid consequence, unless "Find the roadmap item" already asked)

### F6 — "six cases" intro and sdd-plan Step 1 wording

- **Severity**: OBSERVATION
- **Decision**: FIXED

### F7 — plan.md Desired End State still said "whenever it is given"

- **Severity**: OBSERVATION
- **Decision**: FIXED

### F8 — Meaning flips that keep a guarded phrase survive; requirement-tracing.md step 5 wording is looser than the CLI

- **Severity**: OBSERVATION
- **Decision**: ACCEPTED (phrase guards check presence only; requirement-tracing.md is out of scope)
