<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Close the Skipped Review Findings on the Requirement-Form Rules

- **Plan**: context/changes/form-rules-followups/plan.md
- **Scope**: Full plan (2 of 2 phases), at 471a96f plus the uncommitted README row
- **Date**: 2026-12-17
- **Verdict**: REJECTED
- **Findings**: 2 critical, 2 warnings, 5 observations
- **Earlier pass**: REJECTED at 8e765eb (FR-001 PARTIAL); its fixes landed in 471a96f.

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
| FR-001 | must-have | PARTIAL | code: tracing-in-skills.md "Backfill and drift" no-ID branch, sdd-plan Step 2 item 7, Step 4; test: 14b and sdd-plan guards. Missing: a missing or other `project_slug` sends the change to the drift question, which recommends replacing the form | none |
| FR-002 | must-have | BUILT | code: tracing-in-skills.md non-answers list, in-turn sentence, late-answer paragraph; test: 14b guards | none |
| FR-003 | must-have | BUILT | code: tracing-in-skills.md no-wait paragraph, sdd-plan Step 2 item 7; test: guards in both files; scenario 10 of 10 at 471a96f, clean tree | none |
| FR-004 | must-have | PARTIAL | code: validate-structure.sh 14b, sdd-plan loop, plain hand-off check. Missing: deleting "so keep it and say nothing now" passed; "at least one ID" and the Re-planning keep option were unguarded | none |

Missed must-haves: FR-001, FR-004

## Document checks (specbound validate)

No findings. A pass means no gaps were found in the documents. It never means that the code is built.

## Findings

### F1 — FR-001 — PARTIAL: a slug mismatch still replaces the form

- **Severity**: ❌ CRITICAL
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Requirements
- **Location**: skills/sdd-shape/references/tracing-in-skills.md "Backfill and drift"
- **Detail**: With no ID on the item and `project_slug` missing or naming another project, the change went to the drift question, which recommends rewriting the form. On an untraced project its `project-invalid` claim was false.
- **Fix**: Keep the form always; a traced project gets a missing `project_slug` written alone, and another project asked once; an untraced project keeps its slug.
- **Decision**: FIXED (the person chose "Fix slug, keep form")

### F2 — FR-004 — PARTIAL: keep clause unguarded

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Requirements
- **Location**: scripts/validate-structure.sh 14b
- **Fix**: Guard the keep sentence, "and its item gives at least one ID", the Re-planning keep option and its person-only sentence.
- **Decision**: FIXED

### F3 — Untraced `none` exception and the routes missing in two summaries

- **Severity**: ⚠️ WARNING
- **Dimension**: Plan Adherence
- **Location**: skills/sdd-plan/SKILL.md Step 2 item 7; tracing-in-skills.md Re-planning intro
- **Decision**: FIXED

### F4 — plan.md still stated the old late-reply rule

- **Severity**: ⚠️ WARNING
- **Dimension**: Plan Adherence
- **Location**: context/changes/form-rules-followups/plan.md
- **Decision**: FIXED (plan amended, "Review addenda")

### F5 — In-turn sentence not limited to before the plan is written

- **Severity**: OBSERVATION
- **Decision**: FIXED

### F6 — No-ID branch cited "Build the list"

- **Severity**: OBSERVATION
- **Decision**: FIXED (cites "Write the fields")

### F7 — Plain check no longer caught /sdd-plan before the tail

- **Severity**: OBSERVATION
- **Decision**: FIXED (the whole line is checked for /sdd-plan)

### F8 — Re-planning sits under "Changes on no roadmap"

- **Severity**: OBSERVATION
- **Decision**: FIXED (pointer line in the file's intro)

### F9 — Meaning flips that keep a guarded phrase survive; the plain check sees only literal IDs

- **Severity**: OBSERVATION
- **Decision**: ACCEPTED (phrase guards check presence only)
