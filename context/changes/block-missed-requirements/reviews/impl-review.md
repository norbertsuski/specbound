<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Block Missed Requirements at Review

- **Plan**: context/changes/block-missed-requirements/plan.md
- **Scope**: Full plan (6 phases)
- **Date**: 2026-12-15
- **Verdict**: REJECTED
- **Findings**: 1 critical, 1 warning, 3 observations

Dogfood review (plan item 6.4), run by `/sdd-run` as its Step 8 verification. Its sub-agents were Agent 1 (plan drift), Agent 2 (safety, quality and patterns) and Agent 3 (requirement verification, run without the records). The person delegated triage to the factory ("triage on my behalf"). No `## Waivers` record was written: only a person's own answer can write one.

## Verdicts

| Dimension           | Verdict                       |
| ------------------- | ----------------------------- |
| Plan Adherence      | PASS                          |
| Scope Discipline    | WARNING                       |
| Safety & Quality    | PASS                          |
| Architecture        | PASS                          |
| Pattern Consistency | PASS                          |
| Success Criteria    | PASS                          |
| Requirements        | FAIL                          |

## Requirements

| ID     | Priority  | Verdict      | Evidence | Record |
| ------ | --------- | ------------ | -------- | ------ |
| US-01  | must-have | BUILT        | code: `skills/sdd-impl-review/SKILL.md` ("Overall verdict", "Requirement verdicts and records", "When no one answers", Step 5 options); test: live `review-blocks-missed-must-have` 10/10 and control 3/3 (`.agent-runs/20261215-092140Z-…`, `…092645Z-…`), `validate-structure.sh` §19 | none |
| FR-005 | must-have | BUILT        | code: `sdd-impl-review/SKILL.md` "Agent 3 — Requirement Verification"; `impl-review-instructions.md` "### 4. Requirements"; test: saved scenario reports cite code and test per ID; RQ-missed-must-have-* checks; `validate-structure.sh` §19–20 | none |
| FR-006 | must-have | BUILT        | code: `sdd-impl-review/SKILL.md` Step 5 "Waive with a reason" / "Writing a record"; `cli/src/checks/tracing.ts` checkWaivers; `sdd-run/SKILL.md` guardrail 11; test: `fixtures/tracing/waivers`, `waived-complete` (`cli/test/tracing-samples.test.ts`); RQ-waived-must-have-not-fail, RQ-checked-does-not-cover-missing | none |
| FR-016 | must-have | BUILT        | code: `sdd-impl-review/SKILL.md` Step 1 items 7–8 (no-CLI path, "Waiver records were read without the CLI"); test: `validate-structure.sh` §18; 13 live runs took the no-CLI path and reached the right verdict | none |
| FR-017 | must-have | NOT VERIFIED | code: `skills/sdd-run/SKILL.md:238` "Waivers survive resume"; `verification-freshness.md:46`; test: none for resume (RQ-05 is only a catalog row); untraced → NOT CHECKED is checked by RQ-untraced-not-checked | none |

Missed must-haves: FR-017

## Document checks (specbound validate)

specbound validate (0.11.0): no problems found in this change's documents (tracing: pass, structure: pass). A pass means no gaps were found in the documents. It never means that the code is built.

## Findings

### F1 — FR-017 — NOT VERIFIED: waivers survive resume

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Requirements
- **Location**: skills/sdd-run/SKILL.md:238, skills/sdd-run/references/verification-freshness.md:46
- **Detail**: FR-017 (must-have): "Developer can resume an interrupted `/sdd-run` or `/sdd-project-run` from the files on disk." The text says waivers survive resume, because each review re-reads `change.md` and a record write makes the snapshot stale. No check exercises it: RQ-05 had no model check, and no guard protected the sentence. No record under `## Waivers`.
- **Fix**: Build it now. Add RQ-05 model checks to `validate-orchestration-evals.sh`, tied to the `sdd-run` and freshness sentences.
- **Decision**: FIXED. Added `RQ-05-waiver-write-makes-review-stale` and `RQ-05-resumed-review-counts-waiver`. A deliberate break of the `sdd-run` sentence turns the check red.

### F2 — Additions beyond the plan text

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Scope Discipline
- **Location**: skills/sdd-impl-review/SKILL.md, skills/sdd-impl-review-ci/SKILL.md, scripts/validate-orchestration-evals.sh
- **Detail**: The implementation added the following, none of which is in the plan text:
  - a headless STOP for the root and confirm questions;
  - a "Load the requirements" step and an Agent 4 in the CI skill;
  - six RQ model checks;
  - the `► Missed must-haves` line;
  - the phase-scoped PARTIAL rule;
  - replacing an existing record.

  All of them fit the intent. None touches the CI gating, and none adds a verdict word.
- **Fix**: Record them in plan.md as an addendum.
- **Decision**: FIXED. Added "## Addendum: decisions made during implementation" to plan.md.

### F3 — Evidence downgrade and no-CLI waiver sentence unguarded

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Requirements
- **Location**: skills/sdd-impl-review/SKILL.md (Step 1 item 8, "Requirement verdicts and records")
- **Detail**: No validator guards the BUILT→NOT VERIFIED downgrade or the "Waiver records were read without the CLI" sentence. The triage path that writes a waiver has never run live (manual 3.4 is still open).
- **Fix**: Add `validate-structure.sh` guards for both sentences.
- **Decision**: FIXED. Two guards were added to §19. Manual 3.4 stays open for a person.

### F4 — CI summary pastes unvalidated IDs into the PR comment

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: skills/sdd-impl-review-ci/SKILL.md (Compose and post)
- **Detail**: `MISSED_MUST_HAVES` comes from PR-controlled files and is put into the bot comment as-is. That allows markdown or content injection. There is no shell injection.
- **Fix**: Keep the value only when it is a plain comma-separated list of FR/US IDs.
- **Decision**: FIXED. A whole-value bash `=~` check now drops anything else. Tested on empty, valid, `FR-2`, `FR-002; rm` and multi-line values.

### F5 — Timing-dependent overlap test

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: scripts/agent-checks/test/runner.test.ts
- **Detail**: The overlap test asserts exactly 2 runs overlapping (`most === 2`), with 400 ms delays. It could flake on a loaded CI runner.
- **Fix**: If it flakes, relax it to `most <= 2` and add an assertion that the runs overlap at all.
- **Decision**: SKIPPED. No flake has been seen, and loosening it now would weaken the assertion.
