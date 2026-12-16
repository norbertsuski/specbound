<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Tighten the Requirement-Form Rules for Changes on No Roadmap

- **Plan**: context/changes/tighten-no-roadmap-form-rules/plan.md
- **Scope**: Phases 1–3 of 3 (full plan, commits 717e393, 4101139, 664b331)
- **Date**: 2026-12-16
- **Verdict**: REJECTED
- **Findings**: 2 critical, 3 warnings, 3 observations

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | PASS    |
| Scope Discipline    | WARNING |
| Safety & Quality    | WARNING |
| Architecture        | PASS    |
| Pattern Consistency | PASS    |
| Success Criteria    | PASS    |
| Requirements        | FAIL    |

## Requirements

| ID     | Priority  | Verdict      | Evidence | Record |
| ------ | --------- | ------------ | -------- | ------ |
| FR-001 | must-have | BUILT        | code: tracing-in-skills.md "Backfill and drift" :125-145, sdd-plan/SKILL.md :387; check: validate-structure.sh guard "act as the next case says, for `own` as for `none`." | none |
| FR-002 | must-have | BUILT        | code: tracing-in-skills.md "An answer given after the hand-off counts." :273-278, sdd-plan/SKILL.md Step 5 item 5 :738; check: validate-structure.sh guards for both sentences | none |
| FR-003 | must-have | NOT VERIFIED | code: tracing-in-skills.md :125-130, :171, :322-342, sdd-plan/SKILL.md :387; check: none (the reviewer graded PARTIAL but found the text complete; applied NOT VERIFIED per the verdict definitions) | none |
| FR-004 | must-have | BUILT        | code: tracing-in-skills.md no-wait paragraph :263-271, sdd-plan/SKILL.md :392; check: validate-structure.sh exact-once guards, scenario plan-leaves-form-to-person 10 of 10 (.agent-runs/20261216-085503Z…, 20261216-085843Z…) | none |
| FR-005 | must-have | NOT VERIFIED | code: sdd-plan/SKILL.md Step 5 item 1 plain hand-off :688; check: none (the scenario runs audience technical) | none |
| FR-006 | must-have | BUILT        | code/check: validate-structure.sh 14b loop and sdd-plan loop, exact-once; break-checked in Phases 1 and 2 | none |

Missed must-haves: FR-003, FR-005

## Document checks (specbound validate)

No problems found in this change's documents (tracing: pass, structure: pass). A pass means no gaps were found in the documents. It never means that the code is built.

## Findings

### F1 — FR-003 — NOT VERIFIED: re-plan off-roadmap form with a project_slug

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Requirements
- **Location**: skills/sdd-shape/references/tracing-in-skills.md:171
- **Detail**: The text sends `own`/`none` to Re-planning "whatever its `project_slug`", but no validator line, test or scenario guards it.
- **Fix**: Build it now — guard "already has a valid `own` or `none`, whatever its `project_slug`" exactly once in `$TIS`.
- **Decision**: FIXED (Build it now; guard added and break-checked)

### F2 — FR-005 — NOT VERIFIED: plain no-form hand-off without command or Change ID

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Requirements
- **Location**: skills/sdd-plan/SKILL.md:688
- **Detail**: The plain sentence is right but unguarded; the scenario runs audience technical.
- **Fix**: Build it now — guard "until the question is answered, now or the next time the change is planned" exactly once, and fail when the plain hand-off paragraph names `/sdd-plan <change-id>` or is gone.
- **Decision**: FIXED (Build it now; both guards added and break-checked)

### F3 — Plan approval after the hand-off may read as a form answer

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: skills/sdd-shape/references/tracing-in-skills.md:247-253, :273-278
- **Detail**: After the hand-off a person usually replies to the plan ("looks good, start building"); with the late-answer rule and a recommended choice, an agent could write `own` from that.
- **Fix**: Add plan approval that names no form to the non-answers list, and guard it.
  - Strength: Closes the misreading where every path reads the rule.
  - Tradeoff: Rewords text next to what the headless scenario depends on.
  - Confidence: MED — plausible, not observed.
  - Blind spot: Scenario not re-run after the edit.
- **Decision**: FIXED (bullet added, guarded once)

### F4 — First no-wait case has no guard of its own

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: skills/sdd-shape/references/tracing-in-skills.md:265-268
- **Detail**: Deleting the "go on without questions" case from the two-case sentence passed the guards.
- **Fix**: Guard `"don't ask me"), or the run ends`, which spans both cases.
- **Decision**: FIXED

### F5 — Exact-once check also applied to the five older phrases

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Scope Discipline
- **Location**: scripts/validate-structure.sh:333-346
- **Detail**: Beyond the plan's list, but follows the plan's own guard-uniqueness rule.
- **Fix**: Accept.
- **Decision**: ACCEPTED (follows the plan's guard-uniqueness rule)

### F6 — The "unattended /sdd-run" example names a path that never runs /sdd-plan

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: tracing-in-skills.md:267, sdd-plan/SKILL.md:392
- **Detail**: Unattended `/sdd-run` STOPs on a missing plan; a sub-agent whose reply goes to another agent is the real second case.
- **Fix**: Swap the example.
- **Decision**: SKIPPED (the plan's Contract chose it; the headless scenario is sensitive to this sentence — follow-up)

### F7 — sdd-plan no-answer bullet drops the "not told to go on" qualifier

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: skills/sdd-plan/SKILL.md:392
- **Detail**: "When a person is in the conversation, ask and wait" omits "and has not told you to go on without questions".
- **Fix**: Add the qualifier.
- **Decision**: FIXED

### F8 — sdd-plan item 7 says Step 4 writes the answer, without the late path

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: skills/sdd-plan/SKILL.md:391
- **Detail**: Does not mention the answer given after the hand-off.
- **Fix**: Point at Step 5 item 5.
- **Decision**: FIXED

## Triage

Triaged on the person's instruction ("triage on my behalf"). No `## Waivers` record was written: the missed must-haves were built (guards), not waived. Triage edited the skill text and the validator, so this verdict is stale: `change.md` is `implemented` and needs a fresh full review.
