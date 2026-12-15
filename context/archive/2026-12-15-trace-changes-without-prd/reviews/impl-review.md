<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Trace Changes Without a PRD

- **Plan**: context/changes/trace-changes-without-prd/plan.md
- **Scope**: Full plan (6 phases)
- **Date**: 2026-12-15
- **Verdict**: APPROVED
- **Findings**: 0 critical, 1 warning, 7 observations

Third full review, after one more fix (`b768aaf`). The second review (APPROVED) was made stale by that fix: a live batch of `plan-leaves-form-to-person` on the reviewed text scored 4 of 5, because one run printed the form question, ended its turn and wrote no plan (it wrote no form either). The person chose to fix the skill first. `b768aaf` adds the rule that the question never holds the plan back; a live batch on it was 5 of 5 (`.agent-runs/20261215-131137Z-plan-leaves-form-to-person`, all five runs wrote `plan.md` and no form), and an independent reviewer read the edit, judged both requirements again and re-ran the checks. Findings F6 to F8 below are from this pass; F1 to F5 stand as they were.

History: the second review was a fresh full review (`/sdd-run` Step 8), after the first review. The first review was NEEDS ATTENTION (0 critical, 3 warnings, 5 observations; both requirements BUILT). The person delegated its triage to the factory, which fixed seven findings in `6640de1`. This pass re-ran every automated criterion on the fixed tree and had an independent reviewer read the changed contracts end to end, walk ten cases through "Backfill and drift", check `6640de1` for regressions and judge both requirements again. No `## Waivers` record was written.

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | PASS    |
| Scope Discipline    | PASS    |
| Safety & Quality    | PASS    |
| Architecture        | PASS    |
| Pattern Consistency | WARNING |
| Success Criteria    | PASS    |
| Requirements        | PASS    |

## Requirements

| ID     | Priority  | Verdict | Evidence | Record |
| ------ | --------- | ------- | -------- | ------ |
| FR-003 | must-have | BUILT   | code: skills/sdd-shape/references/tracing-in-skills.md "Changes on no roadmap"; skills/sdd-shape/references/requirement-tracing.md "Change" ("Who chooses `own` or `none`"); skills/sdd-plan/SKILL.md Step 2 item 7 and Step 4; cli/src/checks/tracing.ts:443-499. test: cli/test/tracing-samples.test.ts on fixtures/tracing/skill-written (`fix-empty-title` with `own`, `tidy-readme` with `none`) and fixtures/tracing/no-prd; scripts/validate-structure.sh:329-355 (14b guards); scenario `plan-leaves-form-to-person`, 5 of 5 (fixtures/scenarios/README.md) | none |
| FR-010 | must-have | BUILT   | code: cli/src/commands/validate.ts; cli/src/checks/tracing.ts:394-499 (`roadmap-gap`, `change-gap`, `plan-gap`). test: cli/test/tracing-samples.test.ts (expected `warning plan-gap changes/fix-empty-title/plan.md FR-002`), cli/test/contracts.test.ts, cli/test/validate.test.ts | none |

Missed must-haves: none

Limits of the evidence for FR-003, as both reviewers noted:

- The attended path (a person answers the question and `/sdd-plan` writes the form) has no end-to-end run. Wording guards and the hand-written samples cover it; manual rows 2.3 to 2.5 are still open.
- The scenario was run again on the final text (`b768aaf`): 5 of 5. It tests only the no-answer branch: the plan is written and no form is.

## Document checks (specbound validate)

No findings for this change (tracing: pass, structure: pass). A pass means no gaps were found in the documents. It never means that the code is built.

## Success criteria

All automated criteria pass on the fixed tree: `bash scripts/validate-structure.sh`, `bash scripts/validate-orchestration-evals.sh`, `npm run typecheck`, `npm test` (216 of 216), `npm run check:bundle`, `npm run check:offline`, `npm run eval:agents -- --dry-run`, `specbound --version` (0.12.0), `specbound validate --root context`, and `git diff --stat 8eb5167..HEAD -- cli/src` prints nothing.

Manual rows still open for a person: 2.3, 2.4, 2.5, 2.6, 3.3, 3.4, 3.5 and 6.4. Row 6.5 was accepted on evidence: outside `context/archive/`, only this change's own `plan.md` still quotes "until S-04", and it moves to the archive with the change.

## Findings

### F1 — Plain hand-off names a command and a Change ID

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: skills/sdd-plan/SKILL.md:688
- **Detail**: The plain hand-off says "a check will flag this change until `/sdd-plan <change-id>` is run again and the question answered". `plain-mode.md` never shows a Change ID or a slash command to a plain audience. The plain question in `tracing-in-skills.md` already has the right form ("until it is settled").
- **Fix**: Say "a check will flag this change until the question is answered the next time it is planned", with no command or ID.
- **Decision**: SKIPPED (delegated triage: left for a follow-up, because an edit after this pass would make it stale again)

### F2 — A roadmap change with `own` is kept silently

- **Severity**: OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Architecture
- **Location**: skills/sdd-shape/references/tracing-in-skills.md:130
- **Detail**: A roadmap change with `none` and no `project_slug` gets the drift question; the same change with `own` is kept and nothing is said. This is the behaviour from before the change, kept on purpose in `6640de1` (Fix A). The CLI still reports it (`change-gap` or `project-invalid`), which shows in `/sdd-plan`'s validate summary.
- **Fix**: Send a roadmap `own` to the drift question too, or print one line about it.
- **Decision**: SKIPPED (delegated triage: new behaviour beyond the plan)

### F3 — An off-roadmap `none` that holds a `project_slug` skips the re-plan check

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: skills/sdd-shape/references/tracing-in-skills.md:132-136, 265, 301-303
- **Detail**: "Writing" keeps a `project_slug` that is already there, so a person-chosen `none` on an off-roadmap change can hold one. On the next plan, "Backfill and drift" sends it to the drift case, which prints "the roadmap no longer has the change" and never reaches "Re-planning a change that has a form". A narrow case.
- **Fix**: Send any off-roadmap `none` with a reason to "Re-planning", with or without `project_slug`.
- **Decision**: SKIPPED (delegated triage: narrow case, left for a follow-up)

### F4 — The no-answer line itself has no guard

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: scripts/validate-structure.sh:352-355
- **Detail**: The guard pins the instruction "print that line word for word", not the line the scenario reads (`no form was chosen`, `requirements-missing`) in `tracing-in-skills.md`. Rewording that line passes the validator and can break `plan-leaves-form-to-person`.
- **Fix**: Add a 14b guard for "and no form was chosen. A tracing check reports this change (requirements-missing)." in `tracing-in-skills.md`.
- **Decision**: SKIPPED (delegated triage: left for a follow-up)

### F5 — Manual checks open, and 6.5 ticked on evidence

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: context/changes/trace-changes-without-prd/plan.md (Progress)
- **Detail**: Rows 2.3 to 2.6, 3.3 to 3.5 and 6.4 need live sessions and are unchecked. Row 6.5 is checked although `git grep "until S-04"` still matches this change's own `plan.md` until it is archived.
- **Fix**: Run the manual steps of the plan; no edit.
- **Decision**: ACCEPTED (the person chose to leave these rows pending and accepted 6.5 on the evidence)

### F6 — "Don't ask again in the same session" can block settling the form

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: skills/sdd-shape/references/tracing-in-skills.md:257-258, 266-267; skills/sdd-plan/SKILL.md:730
- **Detail**: With the new rule, a person who gave a blanket instruction sees the question after the hand-off and settles it "by planning the change again". "Don't ask again in the same session" can be read as blocking that when it happens in the same session, and nothing says what to do with a reply given in the same conversation. It fails safe: no form is written and a check keeps reporting the change.
- **Fix**: Scope "Don't ask again" to one `/sdd-plan` run, and say that a later reply is settled by running `/sdd-plan` again.
- **Decision**: SKIPPED (delegated triage: fails safe, left for a follow-up)

### F7 — The lead sentence of the new rule invites misreading

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: skills/sdd-shape/references/tracing-in-skills.md:260, 264
- **Detail**: "The question never holds the plan back" is literally false in the attended case, where the outline waits for the answer; the next sentence makes it clear. "A session with no way to put a question to a person" could be read in a host with no question tool as permission not to wait, in the safe direction.
- **Fix**: Say "An unanswered question never holds the plan back", and describe the case as "a run that ends when you end your turn".
- **Decision**: SKIPPED (delegated triage: the batch was proven on this wording, so it is left for a follow-up)

### F8 — The new rule is guarded only by its lead sentence

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: scripts/validate-structure.sh:336; skills/sdd-plan/SKILL.md:392
- **Detail**: Deleting the body of the rule, or the sentence in `/sdd-plan` Step 2 item 7, still passes the validator.
- **Fix**: Also guard "Never end your turn on this question" in `skills/sdd-plan/SKILL.md` and "that is the no-answer case" in `tracing-in-skills.md`.
- **Decision**: SKIPPED (delegated triage: left for a follow-up)

The reviewer's warning that the scenario's recorded result was out of date is FIXED: `fixtures/scenarios/README.md` now records the 4 of 5 batch and the 5 of 5 batch on `b768aaf`.

## First review (same day, before `6640de1`)

Verdict NEEDS ATTENTION. Requirements: FR-003 BUILT, FR-010 BUILT. Findings and decisions, by delegated triage:

| # | Finding | Decision |
| --- | --- | --- |
| 1 | WARNING, Plan Adherence: "Backfill and drift" kept `none` without `project_slug` on a roadmap change without checking the roadmap | FIXED via Fix A (the bullet now applies to off-roadmap changes only) |
| 2 | WARNING, Safety & Quality: the guard "leave the change without a list" could pass with the choice deleted | FIXED (guard is now "3. leave the change without a list") |
| 3 | WARNING, Safety & Quality: the word-for-word hand-off rule conflicted with the plain hand-off | FIXED (the rule is for a technical audience) |
| 4 | OBSERVATION: two rules for where `## Waivers` goes | FIXED (after `## Requirements` when the change has one) |
| 5 | OBSERVATION: the `(change-exempt)` ending was too broad | FIXED (only for a change with no `requirements` key) |
| 6 | OBSERVATION: a guard comment named this change's Phase 3 | FIXED |
| 7 | OBSERVATION: the word-for-word instruction had no guard | FIXED (new 14b guard) |
| 8 | OBSERVATION: the attended path has no end-to-end run; manual rows open | ACCEPTED (see F5) |
