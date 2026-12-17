<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Requirement IDs for Existing Systems

- **Plan**: context/changes/brownfield-requirement-ids/plan.md
- **Scope**: Full plan (3 of 3 phases), fresh review after triage of `reviews/impl-review-1.md`
- **Date**: 2026-12-17
- **Verdict**: APPROVED
- **Findings**: 0 critical, 1 warning, 1 observation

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
| FR-001 | must-have | BUILT   | code: skills/sdd-shape/references/prd-schema.md "Scope of Change"; skills/sdd-shape/SKILL.md Step 4 "Brownfield mode"; skills/sdd-prd/SKILL.md :247, "Brownfield-specific content rules" (:272-275), self-review check 5; skills/sdd-roadmap/SKILL.md Step 3 signals, Step 6b; skills/sdd-shape/references/requirement-tracing.md "Projects, PRDs and roadmaps"; test: fixtures/tracing/brownfield-traced run by cli/test/tracing-samples.test.ts; scripts/validate-structure.sh section 21 (format line guarded in prd-schema.md, sdd-shape and sdd-prd) | none |

Missed must-haves: none

## Document checks (specbound validate)

No problems found in this change's documents (tracing: pass, structure: pass). A pass means no gaps were found in the documents. It never means that the code is built.

## Findings

### F1 — Unplanned extras: lockfile bump, plain-mode variant of the untraced line

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Scope Discipline
- **Location**: package-lock.json:3,9; skills/sdd-roadmap/SKILL.md:176
- **Detail**: Carried from `impl-review-1.md` F2. Both benign: the lockfile bump matches earlier releases (8e765eb); the plain variant follows plain-mode.md.
- **Fix**: Accept as is.
- **Decision**: ACCEPTED (carried from impl-review-1.md F2)

### F2 — General priority rules in /sdd-prd don't name the preserved default

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: skills/sdd-prd/SKILL.md:282, :454
- **Detail**: The brownfield rule (:275) gives a `[preserved]` item with no priority `Priority: must-have`, the schema's default. Line 282 ("Same rule applies to: … FR priorities … goes to Open Questions") and guardrail 1 (:454, "does not invent … FR priorities") state no exception. Not a real contradiction (the value comes from the schema, not invented); if an agent follows :282, tracing still counts the item as must-have and adds only `priority-missing`.
- **Fix**: Add "(except a `[preserved]` item, which takes the schema's must-have default)" at :282, optionally at :454.
- **Decision**: PENDING
