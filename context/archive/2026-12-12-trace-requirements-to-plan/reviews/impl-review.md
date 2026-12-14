<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Trace Requirements to Plan

- **Plan**: context/changes/trace-requirements-to-plan/plan.md
- **Scope**: All 5 phases (e91ebce..5cbe029)
- **Date**: 2026-12-13
- **Verdict**: APPROVED (fresh re-review after triage; the first pass below was NEEDS ATTENTION)
- **Findings**: first pass 0 critical, 5 warnings, 4 observations; all fixed except F8 (deferred). Re-review: 1 minor warning, 4 observations, all fixed.

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | WARNING |
| Scope Discipline    | PASS    |
| Safety & Quality    | WARNING |
| Architecture        | PASS    |
| Pattern Consistency | WARNING |
| Success Criteria    | PASS    |

Success criteria: every Automated row re-run green (validators, phase greps 1.4–5.6, `npm test` 62/62). Manual 1.6–5.8 have evidence in the run transcript; 5.9 (CI on the PR) is pending until the PR exists.

## Findings

### F1 — /sdd-plan handles the requirement list at the wrong moment

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Adherence
- **Location**: skills/sdd-plan/SKILL.md:100, :428; skills/sdd-shape/references/tracing-in-skills.md:92-97
- **Detail**: (1) When `/sdd-plan <id>` creates the change, the list is written in Step 4, after outline approval, so research and the outline never see the must-haves and "Uncovered requirements" reopens approved phases. (2) "Backfill and drift" writes `change.md` in Step 1; on an exempt change with an existing plan without Covers lines this turns `change-exempt` into `plan-gap` errors, which stay if `/sdd-plan` is abandoned.
- **Fix**: In Step 1, work the list out in memory whenever the folder is traced (new change: Find + Build; existing: Backfill and drift, asking any drift question there). Use it in research and the outline, and write `change.md`'s fields in Step 4 together with `plan.md`.
  - Strength: one rule fixes both; files change only when a covering plan is written.
  - Tradeoff: moves the write moment in two texts.
  - Confidence: HIGH — the step order is in the skill text.
  - Blind spot: the headless runs went through `/sdd-new` first and never exercised this path.
- **Decision**: FIXED — /sdd-plan settles the list in Step 1 (also for a change it creates, when the call names its Change ID) and writes the fields with plan.md in Step 4 (tracing-in-skills.md "Backfill and drift", "Listed requirements"; sdd-plan Step 1, Step 3, Step 4). Re-checked headless: /sdd-plan delete-notes with no /sdd-new wrote project_slug, requirements and Covers lines; check passes.

### F2 — Re-planning a change of an untraced project writes its keys again

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: skills/sdd-shape/references/tracing-in-skills.md:92
- **Detail**: Such a change has `project_slug` and no `requirements` key, so each `/sdd-plan` run takes "No key", may add a second `project_slug` line, and reprints the "Requirements: none, because…" line.
- **Fix**: "No key": a key that already holds the same value is left as it is; print the line only when a key was written.
- **Decision**: FIXED — "No key" writes only keys not already there with that value, and prints only when it writes (or for off-roadmap).

### F3 — CLAUDE.md gives no valid way to create an off-roadmap change here

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Pattern Consistency
- **Location**: CLAUDE.md:36
- **Detail**: "create it with /sdd-new or /sdd-plan, not by hand", but for a change on no `sdd-core` roadmap row those skills write no fields (S-04 deferred), so the `context` check reports `requirements-missing`. CI checks only the samples, so CI is unaffected. A hand-written `requirements: none` plus reason is valid (`change-no-behaviour`, info).
- **Fix**: Reword: roadmap changes get the list from `/sdd-new` or `/sdd-plan`; an off-roadmap change gets `requirements: none` and a quoted `requirements_reason` by hand until S-04.
  - Strength: valid now; stays inside What We're NOT Doing.
  - Tradeoff: two hand-written lines per off-roadmap change.
  - Confidence: HIGH — requirement-tracing.md:130, :222.
  - Blind spot: None significant.
- **Decision**: FIXED — CLAUDE.md: roadmap changes via /sdd-new or /sdd-plan; off-roadmap changes get requirements: none plus a quoted reason by hand until S-04.

### F4 — Two §14b guards are looser than their messages say

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: scripts/validate-structure.sh:337, :347
- **Detail**: `grep -qF '**Covers**:'` also matches the prose bullet at sdd-plan:432, so deleting the template line passes. The prd.md guard catches only the exact glob `foundation/*/prd.md`, yet its message says "current PRD rule".
- **Fix**: Anchor to the template line (`grep -qE '^\*\*Covers\*\*: '`) and reword the prd.md message to name exactly what it checks.
- **Decision**: FIXED — Covers guard anchored to ^\*\*Covers\*\*: , plan-review guard matches the bullet, prd.md message names what it checks. Negative test: deleting the template line now fails.

### F5 — Two deviations from the plan are not recorded

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: skills/sdd-archive-project/SKILL.md:136; skills/sdd-shape/references/tracing-in-skills.md:101-102
- **Detail**: The `created` fallback reads the oldest PRD (plan: current), which is the better date. "Backfill and drift" gained an unplanned branch: the roadmap no longer has the change → keep fields, print one line. Both sound, neither recorded.
- **Fix**: Add a short "Deviations" note to plan.md recording both.
- **Decision**: FIXED — plan.md ## Deviations records both, plus the accepted ones.

### F6 — /sdd-plan reads `own` definitions from the PRD

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: skills/sdd-plan/SKILL.md:100
- **Detail**: For `own`, definitions are under `## Requirements` in `change.md`; tracing-in-skills.md:118 is right.
- **Fix**: Add "(for `own`, under `## Requirements` in `change.md`)".
- **Decision**: FIXED — sdd-plan Step 1 reads own definitions under ## Requirements in change.md.

### F7 — Moving from `none` to a list may leave requirements_reason behind

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: skills/sdd-shape/references/tracing-in-skills.md:105-107
- **Detail**: "Updating rewrites project_slug, requirements and requirements_reason" does not say to delete a stale reason.
- **Fix**: Add "and removes requirements_reason when the new form has none".
- **Decision**: FIXED — updating removes a requirements_reason the new form lacks.

### F8 — Skills that pick a stack still read a fixed prd.md (out of scope)

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: sdd-tech-stack-selector, sdd-stack-assess, sdd-test-plan, sdd-health-check; sdd-roadmap:136; sdd-help rows naming prd.md
- **Detail**: project-state.md now routes a project whose only PRD is versioned (PS-10) to these skills, which won't find that PRD. Scoped out by the plan.
- **Fix**: Follow-up roadmap item.
- **Decision**: DEFERRED — out of scope per What We Are NOT Doing; queued in follow-ups/review-fixes.md.

### F9 — This change's own plan-brief coverage table predates Phase 4

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: context/changes/trace-requirements-to-plan/plan-brief.md:33
- **Detail**: No "planned, not built" sentence. No checker reads it.
- **Fix**: Add the sentence.
- **Decision**: FIXED — the brief already said planned-not-built in other words; aligned with the template wording and position.

## Re-review after triage (2026-12-13)

A fresh, independent read of the whole fix diff (uncommitted on top of 5cbe029) against F1–F9, with every check re-run. Verdict: **APPROVED**.

- F1–F7 and F9: RESOLVED, with evidence quoted for each. F8: deferred to `follow-ups/review-fixes.md`.
- Checks: `validate-structure.sh`, `validate-orchestration-evals.sh`, `validate-tracing-samples.py` and `validate-tracing-samples.py context` all exit 0. The tightened Covers guard fails when the template line is deleted (checked in a scratch copy). A headless `/sdd-plan delete-notes` with no `/sdd-new` first wrote `project_slug`, `requirements` and `**Covers**:` lines, and the tracing check passes.
- Items the re-review raised, all fixed in the same change:
  - WARNING (minor): `/sdd-plan` Step 4 derived the ID from the topic even when the call named a Change ID. Now it uses the named ID.
  - New change: Step 4 writes the fields Step 1 settled, without looking them up or asking again, and the line is printed once.
  - Step 1 resolves `CONTEXT_ROOT` for the no-folder branch.
  - Existing change: the fields are written just before `plan.md`, after the coverage question. "Until a plan that covers its list exists" now reads "until a new plan for it is written".
  - "No key": a key with a different value is replaced in place, never written twice.
- Residual, accepted: when the call names no Change ID and the ID derived from the topic happens to match a roadmap row, the list is built in Step 4, after the outline. That is rare, and the coverage question still runs before `plan.md` is written.
