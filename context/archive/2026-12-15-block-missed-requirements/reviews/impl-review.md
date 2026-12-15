<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Block Missed Requirements at Review

- **Plan**: context/changes/block-missed-requirements/plan.md
- **Scope**: Full plan (6 phases)
- **Date**: 2026-12-15
- **Verdict**: APPROVED
- **Findings**: 0 critical, 0 warnings, 4 observations

Fresh full review (plan item 6.4, `/sdd-run` Step 8), after the first review. That review is in git at `b5940b6` and was REJECTED, because FR-017 was NOT VERIFIED. Its triage, which the person delegated to the factory, built the missing RQ-05 checks, added two guards, validated the CI ID list and wrote the plan addendum. No `## Waivers` record was written.

Agent 3 judged all five IDs again from scratch, without the records, the Progress section, the addendum or earlier reviews. Agents 1 and 2 checked the triage commit `b5940b6`. Their earlier full-plan results stand for the unchanged code: no drift, no missing items, no CRITICAL or WARNING safety issues.

## Verdicts

| Dimension           | Verdict                       |
| ------------------- | ----------------------------- |
| Plan Adherence      | PASS                          |
| Scope Discipline    | PASS                          |
| Safety & Quality    | PASS                          |
| Architecture        | PASS                          |
| Pattern Consistency | PASS                          |
| Success Criteria    | PASS                          |
| Requirements        | PASS                          |

## Requirements

| ID     | Priority  | Verdict | Evidence | Record |
| ------ | --------- | ------- | -------- | ------ |
| US-01  | must-have | BUILT   | code: `skills/sdd-impl-review/SKILL.md` Step 1 item 8, "Requirement verdicts and records", "Overall verdict", Step 5 options; test: live `review-blocks-missed-must-have` 10/10 and control 3/3; RQ-waived-must-have-not-fail, RQ-05-resumed-review-counts-waiver; `validate-structure.sh` §19 | none |
| FR-005 | must-have | BUILT   | code: `sdd-impl-review/SKILL.md` Agent 3 and evidence rule (line 176); `impl-review-instructions.md` dimension 4; test: saved scenario reports cite code and test per ID; RQ-missed-must-have-grade, RQ-unverified-must-have-human-action; downgrade guard (`validate-structure.sh` §19) | none |
| FR-006 | must-have | BUILT   | code: `requirement-tracing.md` "Waivers"; `cli/src/checks/tracing.ts` checkWaivers; `sdd-impl-review/SKILL.md` "Writing a record"; `sdd-run/SKILL.md` guardrail 11; test: `fixtures/tracing/waivers`, `waived-complete` (`npm test`); RQ-missed-must-have-rejected; §19–20 guards; 13 live runs wrote no waiver | none |
| FR-016 | must-have | BUILT   | code: `sdd-impl-review/SKILL.md` Step 1 items 7–8 (Skipped sentence; "Waiver records were read without the CLI"); test: `validate-structure.sh` §18 and the new §19 no-CLI guard; live runs took the no-CLI path and reached the right verdict | none |
| FR-017 | must-have | BUILT   | code: `skills/sdd-run/SKILL.md:238` "Waivers survive resume"; `verification-freshness.md:46`; `project-state.md:89`; test: RQ-05-waiver-write-makes-review-stale, RQ-05-resumed-review-counts-waiver, RQ-untraced-not-checked; sample `fixtures/tracing/upgraded-complete` | none |

Missed must-haves: none

## Document checks (specbound validate)

specbound validate (0.11.0): no problems found in this change's documents (tracing: pass, structure: pass). A pass means no gaps were found in the documents. It never means that the code is built.

## Findings

### F1 — Live runs never started the separate requirement sub-agent

- **Severity**: OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Requirements
- **Location**: .agent-runs/20261215-092140Z-…, …092645Z-… (all 13 transcripts)
- **Detail**: No run called the Agent or Task tool. The main agent judged the requirements itself, so "Agent 3 judges before it sees the records" was never exercised live. None of the fixtures had records, so the verdicts are still correct.
- **Fix**: Add a scenario whose fixture has a `## Waivers` record, or require the sub-agent in headless runs. Follow-up work.
- **Decision**: PENDING

### F2 — Waive and resume paths only model-checked

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Requirements
- **Location**: skills/sdd-impl-review/SKILL.md Step 5; scripts/validate-orchestration-evals.sh RQ-05-*
- **Detail**: Writing a record in attended triage, reviewing a change that has a record, and resuming with one are checked by the reference model and by sentence guards, not by a live run. Manual 3.4 stays open for a person.
- **Fix**: Run manual 3.4 by hand. A live "waived" scenario could follow.
- **Decision**: PENDING

### F3 — CI drops a malformed missed-ID list silently

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: skills/sdd-impl-review-ci/SKILL.md:442-448, :526
- **Detail**: When the list doesn't parse, the "Missed must-haves" line and the waiver hint are left out without notice. The REJECTED banner and the report still carry the verdict. Line 526 says the line "names every ID".
- **Fix**: Optionally print a warning to stderr when a non-empty value is dropped.
- **Decision**: PENDING

### F4 — Timing-dependent overlap test (carried over)

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: scripts/agent-checks/test/runner.test.ts
- **Detail**: The overlap test asserts `most === 2`. It was skipped in the first review's triage because no flake has been seen.
- **Fix**: Relax it only if it flakes.
- **Decision**: SKIPPED
