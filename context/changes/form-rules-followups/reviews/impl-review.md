<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Close the Skipped Review Findings on the Requirement-Form Rules

- **Plan**: context/changes/form-rules-followups/plan.md
- **Scope**: Full plan (2 of 2 phases), at ccddf7f plus the uncommitted README row
- **Date**: 2026-12-17
- **Verdict**: APPROVED (final pass at ca6e326; earlier passes below)
- **Findings**: 0 critical, 3 warnings, 5 observations
- **Earlier passes**: REJECTED at 8e765eb (FR-001); REJECTED at 471a96f (FR-001, FR-004). Fixes landed in 471a96f and ccddf7f.
- **Later pass**: REJECTED at 216efa9 (FR-001, FR-004). See "Round 4" below; fixes landed in ca6e326.
- **Final pass**: APPROVED at ca6e326. See "Final focused review" at the end; it is the verdict the snapshot records.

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

## Round 4 (at 216efa9): REJECTED, missed must-haves FR-001, FR-004

| ID | Verdict | Gap |
| --- | --- | --- |
| FR-001 | PARTIAL | "a `none` whose `project_slug` names no traced project, which a check skips" was false on a traced roadmap with a kept wrong slug (the CLI reports `project-invalid`); the answer of "Find the roadmap item" was never written to `project_slug` |
| FR-002 | BUILT | |
| FR-003 | BUILT | |
| FR-004 | PARTIAL | the slug sub-rules, the in-turn acceptance and "changes nothing" survived deletion |

### R4-F1 — FR-001 — PARTIAL: false skip claim, unwritten project answer

- **Severity**: ❌ CRITICAL
- **Dimension**: Requirements
- **Fix**: Split the no-ID branch by project kind, matching the CLI (verified for traced/untraced, own/none, slug missing/right/other/untraced/none existing, and off-roadmap): a traced project needs `project_slug` to name it; write a missing one or the "Find the roadmap item" answer, ask once otherwise. An untraced project keeps its slug; only `own` with a slug naming no project gets `project-invalid`. Skip re-planning only for a `none` on an untraced project whose slug names no traced project. Carry the off-roadmap untraced-`none` exception into "When" and `/sdd-plan` Step 2 item 7.
- **Decision**: FIXED

### R4-F2 — FR-004 — PARTIAL: unguarded fragments

- **Severity**: ❌ CRITICAL
- **Dimension**: Requirements
- **Fix**: Guard each slug sub-rule, the in-turn acceptance, "A reply that does not choose changes" (both files) and the new sentences; every guard break-checked.
- **Decision**: FIXED

### R4-F3 — A blanket instruction after the hand-off was not clearly a non-answer

- **Severity**: ⚠️ WARNING
- **Dimension**: Safety & Quality
- **Fix**: The general-instruction non-answer holds whenever it is given; after the hand-off a reply refers to the question only when it names the requirements, the list or form, `own` or `none`. `/sdd-plan` item 7 uses "don't ask me" instead of "just write the plan" as the go-on example.
- **Decision**: FIXED

### R4-O — Observations

- Phrase guards check presence, not meaning; the plain check sees only literal IDs; requirement-tracing.md step 5 and the change-gap wording are looser than the CLI (out of scope). **Decision**: ACCEPTED

## Final focused review (at ca6e326): APPROVED

Scope: `git diff 216efa9..ca6e326 -- skills scripts`, judged within the full files, plus the README row for the batches `.agent-runs/20261217-113039Z-…` and `…113418Z-…` (both 5 of 5 at ca6e326, clean tree).

| ID | Priority | Verdict | Evidence | Record |
| --- | --- | --- | --- | --- |
| FR-001 | must-have | BUILT | code: tracing-in-skills.md "Backfill and drift" no-ID branch (keep the form; slug rules by project kind); sdd-plan Step 1, Step 2 item 7, Step 4; 60-case CLI matrix matches every claim; test: 14b and sdd-plan guards | none |
| FR-002 | must-have | BUILT | code: non-answers list (general instruction whenever given; "go with your recommendation" after the hand-off), late-answer paragraph (refers only when it names the requirements, list, form, `own` or `none`); sdd-plan Step 5 item 5; test: guards | none |
| FR-003 | must-have | BUILT | code: no-wait paragraph, sdd-plan Step 2 item 7; test: guards in both files; scenario 10 of 10 at ca6e326 | none |
| FR-004 | must-have | BUILT | code: validate-structure.sh 14b (48 phrases), sdd-plan loop (11), plain hand-off checks; test: every phrase occurs once, break-checks fail as required | none |

Missed must-haves: none

Document checks (specbound validate): no findings.

Findings: none critical, none warning.

- **O1** sdd-plan Step 2 item 7: the untraced-`none` exception could read as "re-planning follows on an untraced project"; parentheses would help. **Decision**: ACCEPTED
- **O2** tracing-in-skills.md no-ID branch: "names no project" means a set slug (a missing one is its own case). **Decision**: ACCEPTED
- **O3** tracing-in-skills.md "Write the fields", untraced row (older text): "a check skips" holds for that row's change only. **Decision**: ACCEPTED
