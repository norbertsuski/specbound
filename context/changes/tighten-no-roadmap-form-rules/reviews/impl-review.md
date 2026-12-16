<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Tighten the Requirement-Form Rules for Changes on No Roadmap

- **Plan**: context/changes/tighten-no-roadmap-form-rules/plan.md
- **Scope**: Phases 1–3 of 3 (full plan, fresh review after triage; commits 717e393, 4101139, 664b331, 5ccf6fb and the README batch record)
- **Date**: 2026-12-16
- **Verdict**: REJECTED
- **Findings**: 1 critical, 2 warnings, 5 observations

The first review (REJECTED; missed FR-003, FR-005) is in git history at 5ccf6fb with its triage decisions. This report replaces it.

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | PASS    |
| Scope Discipline    | WARNING |
| Safety & Quality    | PASS    |
| Architecture        | WARNING |
| Pattern Consistency | PASS    |
| Success Criteria    | PASS    |
| Requirements        | FAIL    |

## Requirements

| ID     | Priority  | Verdict      | Evidence | Record |
| ------ | --------- | ------------ | -------- | ------ |
| FR-001 | must-have | BUILT        | code: tracing-in-skills.md "Backfill and drift" :125-145, sdd-plan/SKILL.md :387; check: validate-structure.sh guard "act as the next case says, for `own` as for `none`." (the `## Requirements` removal clause is unguarded) | none |
| FR-002 | must-have | BUILT        | code: tracing-in-skills.md :275-280, sdd-plan/SKILL.md :391, :730, :738; check: guards "An answer given after the hand-off counts." and "answers the requirement-form question after the hand-off"; attended reply shown by text only | none |
| FR-003 | must-have | NOT VERIFIED | code: tracing-in-skills.md :125-130, :171, "Re-planning a change that has a form" :322-344, sdd-plan/SKILL.md :387; check: only the routing phrase; deleting ", or contradicts a `none`" or the whole Re-planning section passes the validator | none |
| FR-004 | must-have | BUILT        | code: tracing-in-skills.md :248-273, sdd-plan/SKILL.md :392; check: exact-once guards incl. "the host has no question tool", "Never end your turn on this question"; scenario plan-leaves-form-to-person 10 of 10 at 5ccf6fb (.agent-runs/20261216-103403Z…, 20261216-103746Z…) | none |
| FR-005 | must-have | BUILT        | code: sdd-plan/SKILL.md Step 5 item 1 :688, plain-mode.md :49-50, :116-118; check: guard "until the question is answered, now or the next time the change is planned" and the negative check on `/sdd-plan <change-id>` (break-checked) | none |
| FR-006 | must-have | BUILT        | code/check: validate-structure.sh 14b and sdd-plan exact-once guards; mutation runs in a scratch copy fail on each deleted rule | none |

Missed must-haves: FR-003

## Document checks (specbound validate)

No problems found in this change's documents (tracing: pass, structure: pass). A pass means no gaps were found in the documents. It never means that the code is built.

## Findings

### F1 — FR-003 — NOT VERIFIED: asked when the new scope contradicts a `none`

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Requirements
- **Location**: skills/sdd-shape/references/tracing-in-skills.md:322-344
- **Detail**: FR-003 (must-have): "A developer can re-plan a change on no roadmap that has `requirements: none` and a `project_slug`, and is asked when the new scope contradicts it." The routing to Re-planning is guarded; the asking is not. Deleting ", or contradicts a `none`" or the whole section passes the validator, and no scenario covers it.
- **Fix**: Build it now — guard "### Re-planning a change that has a form" (heading line) and ", or contradicts a `none`" exactly once in `$TIS`.
- **Decision**: FIXED (Build it now; heading and ", or contradicts a `none`" guarded once, break-checked)

### F2 — A roadmap change with `own` can still be kept silently

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: skills/sdd-shape/references/tracing-in-skills.md:131-136
- **Detail**: `own` now goes to the drift case, whose first branch is "The same project and the same IDs: say nothing". An own FR-001 can be read as matching a roadmap FR-001, though `requirement-tracing.md:147-148` says own IDs are never compared with a roadmap, and the check then reports `change-gap`.
- **Fix**: Add "An `own` form never counts as the same IDs." to the drift case, and guard it. Skill-text change: the scenario path (off-roadmap, no form) does not read it.
- **Decision**: FIXED ("An `own` form never counts as the same IDs" added and guarded)

### F3 — Recorded deviations from the plan

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Scope Discipline
- **Location**: tracing-in-skills.md:249-258; validate-structure.sh:333-350
- **Detail**: The plan said the non-answers list stays unchanged, and listed only new phrases for exact-once. First-review triage (F3, F5) changed both on purpose.
- **Fix**: Accept; the decisions are recorded in 5ccf6fb.
- **Decision**: ACCEPTED (first-review triage decisions, recorded in 5ccf6fb)

### F4 — The drift question recommends replacing a valid `own` when the roadmap gives no IDs

- **Severity**: 💡 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Architecture
- **Location**: tracing-in-skills.md:131, :137-145
- **Detail**: When the roadmap item lists no FR/US, or belongs to an untraced project, `own` passes the check, but routing by membership still asks, recommending an update that deletes `## Requirements`. The plan chose membership alone on purpose.
- **Fix**: When the roadmap gives no IDs, say nothing (or recommend "keep").
  - Strength: Never recommends deleting a form a check accepts.
  - Tradeoff: Adds a branch to a rule this change just simplified.
  - Confidence: MED — edge case; no project here hits it today.
  - Blind spot: How sdd-pm-toolkit roadmaps express items with no IDs.
- **Decision**: SKIPPED (the plan chose routing by membership alone; follow-up)

### F5 — The exact-once check counts lines, not occurrences

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/validate-structure.sh:347, :371
- **Detail**: Two copies on one long SKILL.md line count as 1.
- **Fix**: Count with `grep -oF -- "$phrase" FILE | wc -l | tr -d ' '`.
- **Decision**: FIXED (both loops count occurrences; same-line duplicate break-checked)

### F6 — Some rule bodies can be deleted with guards still passing

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: tracing-in-skills.md:265-266, :275-280; sdd-plan/SKILL.md:392; validate-structure.sh:375-383
- **Detail**: Unguarded: "Stop and wait for a reply when a person …", "and the reply chooses", the sdd-plan "ask and wait" sentence. The plain hand-off check catches only the literal `/sdd-plan <change-id>`.
- **Fix**: Guard "Stop and wait for a reply when a" and "and the reply chooses"; widen the negative check to any `/sdd-plan`.
- **Decision**: FIXED (guards for "Stop and wait for a reply when a", "and the reply chooses", "ask and wait for the reply"; negative check widened to any /sdd-plan)

### F7 — "Go with your recommendation" after the hand-off is ambiguous

- **Severity**: 💡 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: tracing-in-skills.md:249-258, :275-277
- **Detail**: The first non-answer covers a blanket instruction "given earlier"; a later "go with your recommendation" could be read as choosing option 1 or as plan approval.
- **Fix**: "A reply counts only when it refers to this question; 'your recommendation' that does not mention the requirements is not an answer, whenever it is given."
  - Strength: One reading for every run.
  - Tradeoff: Another sentence in the rule the scenario reads.
  - Confidence: MED.
  - Blind spot: Needs another live batch to re-prove.
- **Decision**: SKIPPED (rewording the rule the scenario reads; follow-up)

### F8 — The "unattended /sdd-run" example (first review F6, skipped)

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: tracing-in-skills.md:271, sdd-plan/SKILL.md:392
- **Detail**: Unchanged; unattended `/sdd-run` STOPs on a missing plan, so the example names a path that never runs `/sdd-plan`.
- **Fix**: Swap for "a sub-agent whose reply goes to another agent".
- **Decision**: SKIPPED (scenario-sensitive sentence; follow-up)

## Triage

Triaged on the person's instruction ("triage on my behalf again"). No `## Waivers` record was written: FR-003 was built (guards), not waived. Triage edited the skill text and the validator, so this verdict is stale: `change.md` is `implemented` and needs a fresh full review. The live batches at 5ccf6fb predate only the F2 sentence, which sits in "Backfill and drift", a case the scenario (an off-roadmap change with no form) never reaches.
