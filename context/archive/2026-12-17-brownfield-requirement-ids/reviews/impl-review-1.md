<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Requirement IDs for Existing Systems

- **Plan**: context/changes/brownfield-requirement-ids/plan.md
- **Scope**: Full plan (3 of 3 phases)
- **Date**: 2026-12-17
- **Verdict**: APPROVED
- **Findings**: 0 critical, 2 warnings, 3 observations

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | PASS    |
| Scope Discipline    | WARNING |
| Safety & Quality    | PASS    |
| Architecture        | WARNING |
| Pattern Consistency | PASS    |
| Success Criteria    | PASS    |
| Requirements        | PASS    |

## Requirements

| ID     | Priority  | Verdict | Evidence | Record |
| ------ | --------- | ------- | -------- | ------ |
| FR-001 | must-have | BUILT   | code: skills/sdd-shape/references/prd-schema.md "Scope of Change" (:277-296); skills/sdd-shape/SKILL.md Step 4 "Brownfield mode" (:503-520); skills/sdd-prd/SKILL.md :247, :272-275, self-review check 5 (:294); skills/sdd-roadmap/SKILL.md Step 3, 6b; test: fixtures/tracing/brownfield-traced run by cli/test/tracing-samples.test.ts; scripts/validate-structure.sh section 21 (:657-674) | none |

Missed must-haves: none

## Document checks (specbound validate)

No problems found in this change's documents (tracing: pass, structure: pass). A pass means no gaps were found in the documents. It never means that the code is built.

## Findings

### F1 — Default priority for preserved items is ambiguous in /sdd-prd

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: skills/sdd-prd/SKILL.md:275
- **Detail**: prd-schema.md (:290) and sdd-shape (:516) make a `[preserved]` item must-have by default; sdd-prd sends any missing priority to Open Questions. Tracing is unaffected (no priority already counts as must-have), but the written PRD differs.
- **Fix**: In sdd-prd, say a `[preserved]` item with no priority gets `Priority: must-have` per the schema; other FRs still go to Open Questions.
- **Decision**: FIXED (triaged by Claude on the person's instruction "triage on my behalf")

### F2 — Unplanned extras: lockfile bump, plain-mode variant of the untraced line

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Scope Discipline
- **Location**: package-lock.json:3,9; skills/sdd-roadmap/SKILL.md:176
- **Detail**: Neither is in the plan. The lockfile bump matches every earlier release (8e765eb); the plain variant follows plain-mode.md.
- **Fix**: Accept as is.
- **Decision**: ACCEPTED — both benign and consistent with repo practice (triaged by Claude on the person's instruction)

### F3 — Format line has no guard in prd-schema.md and sdd-prd

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: scripts/validate-structure.sh:666-674
- **Detail**: `$BF_FORMAT` is guarded only in sdd-shape; drift of the line in prd-schema.md:282 or sdd-prd:247 would pass section 21.
- **Fix**: Add `brownfield_once` for "$BF_FORMAT" in both files.
- **Decision**: FIXED (triaged by Claude on the person's instruction)

### F4 — Sample doesn't prove nice-to-have survives a tag

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: fixtures/tracing/brownfield-traced/context/foundation/billing/roadmap.md:16
- **Detail**: FR-004 (nice-to-have) is in S-01's PRD refs, so a tag that broke the nice-to-have reading would go unnoticed.
- **Fix**: Drop FR-004 from S-01; no `roadmap-gap` then proves it. Expected result unchanged.
- **Decision**: FIXED (triaged by Claude on the person's instruction)

### F5 — `> Socratic:` vs `> Socrates:` label mismatch repeated

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: skills/sdd-shape/references/prd-schema.md:292 (already at :190)
- **Detail**: Schema says `> Socratic:`; sdd-shape writes and sdd-prd carries `> Socrates:`.
- **Fix**: Use `> Socrates:` at both places in prd-schema.md.
- **Decision**: FIXED (triaged by Claude on the person's instruction)
