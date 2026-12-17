# Close the Skipped Review Findings on the Requirement-Form Rules Implementation Plan

## Overview

Close the five findings that the reviews of `tighten-no-roadmap-form-rules` (0.12.1) skipped on
purpose: a drift question that recommends deleting a valid `own` list, an ambiguous late reply, a
wrong no-wait example, three guard gaps and one README sentence. Then re-prove the headless
scenario and release 0.12.2.

## Current State Analysis

- "Backfill and drift" (`skills/sdd-shape/references/tracing-in-skills.md:125-146`) sends a
  person-chosen `own` or `none` on a roadmap change to the drift case (`:131`), which asks to
  update `change.md` "to match the roadmap (recommended)". When the roadmap item lists no FR or
  US, "Build the list" gives `none` with a reason, and when the project is untraced it gives only
  `project_slug`. In both cases a check accepts the person's form: the CLI reports `change-gap`
  only for the item's must-have refs (`cli/src/checks/tracing.ts:467-475`), and skips a `none`
  change of an untraced project ("Order of checks" step 2 in `requirement-tracing.md`). The drift
  question still recommends replacing it, and its closing claim ("a check will report the
  difference as `change-gap` or `change-extra`", `:145-146`) is false there.
- The non-answers list (`:253-259`) covers a blanket instruction "given earlier", a reply that
  does not choose, and plan approval that names no form. A reply such as "go with your
  recommendation", given after the hand-off showed the question, fits none of them clearly, and
  the late-answer paragraph (`:276-281`) can read it as choosing option 1.
- The no-wait rule (`:266-274`) and `/sdd-plan` Step 2 item 7 (`skills/sdd-plan/SKILL.md:392`)
  give "an unattended `/sdd-run`" as a run that ends when the agent ends its turn. Unattended
  `/sdd-run` STOPs on a missing plan (`skills/sdd-run/SKILL.md`, Step 2 routing table) and never
  runs `/sdd-plan`. The real second case is a sub-agent whose reply goes to another agent.
- `scripts/validate-structure.sh` 14b (`:333-357`) guards the Re-planning trigger
  ", or contradicts a `none`" but not "show the difference and ask once: update" (`:332`); guards
  the fragment "An `own` form never" but not the whole clause (`:134-135`); and the plain hand-off
  check (`:384-391`) rejects only `/sdd-plan`, not a `<change-id>`.
- `fixtures/scenarios/README.md:29` says the last batches ran "on that final text", though one
  sentence landed after them (off the scenario's path).

## Desired End State

- `/sdd-plan` on a roadmap change with a person-chosen `own` or `none`, whose roadmap item gives no
  ID (it lists no FR or US, or its project is untraced), keeps the form and follows "Re-planning a
  change that has a form", as for an off-roadmap change. The drift question is asked only when the
  roadmap item gives IDs, and its closing claim is true.
- A reply after the hand-off writes a form only when it names a form or refers to the
  requirements question; "go with your recommendation" alone is not an answer after the hand-off
  (an in-turn reply to the question counts; see "Review addenda").
- The no-wait examples are `claude -p` and a sub-agent whose reply goes back to another agent, in
  the contract and in `/sdd-plan`.
- The validator fails when any rule of this change, the Re-planning question or the whole
  own-never-matches clause is removed, and when the no-roadmap part of the plain hand-off names a
  Change ID or a slash command.
- `plan-leaves-form-to-person` passes two live batches of 5 on the final text; version 0.12.2.

### Key Discoveries:

- `tracing-in-skills.md:131` — the roadmap branch of the person-chosen case.
- `tracing-in-skills.md:91` — "Untraced project" writes only `project_slug`; `:89-90` — "Traced
  project, no ID left" writes `none` with a reason.
- `cli/src/checks/tracing.ts:467-480` — `change-gap`/`change-extra` only from the item's refs.
- `skills/sdd-plan/SKILL.md:688` — the plain hand-off line also names
  `/sdd-implement <change-id> phase 1` (as a clipboard instruction), so a `<change-id>` check must
  look only at its "For a change on no roadmap" tail.
- Every guarded phrase must occur exactly once in its file (occurrence count, `grep -oF | wc -l`).

## What We're NOT Doing

- No CLI change: `cli/src` and the bundle's logic stay as they are (only the version string).
- No change to `requirement-tracing.md`, `plain-mode.md`, `scenario.json` or the scenario
  workspace, and no new scenario or tracing sample.
- No change to `/sdd-new`, `/sdd-research`, `/sdd-frame`, the review skills or `/sdd-run`.
- No new behaviour for a roadmap item that gives IDs: the drift question stays as it is there.

## Implementation Approach

Edit the contract and `/sdd-plan` together, guard each new sentence in the same phase, then
prove on the final text with two batches and release.

## Critical Implementation Details

**Plain hand-off check.** The plain hand-off line legitimately names `/sdd-implement <change-id>`
as a clipboard instruction. Check only the text from "For a change on no roadmap" to the end of
that line for `<change-id>` and `/sdd-`, and fail when that tail is missing.

**Guard uniqueness.** Count each new phrase with `grep -oF | wc -l` after every edit; reword an
example rather than a guarded sentence when a phrase repeats.

## Phase 1: Rules and guards

**Covers**: FR-001, FR-002, FR-003, FR-004

### Overview

Rewrite the three rules in the contract and `/sdd-plan`, and guard every new sentence and the
three older gaps.

### Changes Required:

#### 1. No-ID roadmap item keeps the form

**File**: `skills/sdd-shape/references/tracing-in-skills.md`

**Intent**: Stop recommending to replace a person-chosen form that a check accepts (finding 1).

**Contract**: In "Backfill and drift", the roadmap branch at `:131` splits: when "Build the list"
gives at least one ID, act as the next case says; when it gives none (the item lists no FR or US,
or the project is untraced), keep the form and follow "Re-planning a change that has a form",
saying nothing more now. The drift case's closing sentence stays true for the cases that reach
it. "Re-planning"'s intro names this case too.

#### 2. A late reply counts only when it names the form

**File**: `skills/sdd-shape/references/tracing-in-skills.md`

**Intent**: Settle "go with your recommendation" after the hand-off (finding 2).

**Contract**: The non-answers list gains: a reply that names no form and does not refer to the
requirements question, such as "go with your recommendation" after the hand-off (amended by the review, F2: an in-turn reply counts). The
late-answer paragraph says the reply must name a form or refer to that question.

#### 3. Sub-agent example

**File**: `skills/sdd-shape/references/tracing-in-skills.md`, `skills/sdd-plan/SKILL.md`

**Intent**: Replace the example that names a path which never runs `/sdd-plan` (finding 3).

**Contract**: "an unattended `/sdd-run`" becomes "a sub-agent whose reply goes back to another
agent" in the no-wait rule (`:272`) and in Step 2 item 7 (`SKILL.md:392`). "the run ends as soon
as you end your turn" and the other guarded phrases stay word for word.

#### 4. Validator guards

**File**: `scripts/validate-structure.sh`

**Intent**: Close the three older gaps and pin this change's rules (finding 4).

**Contract**: In the 14b loop add, each exactly once: "show the difference and ask once: update",
the full "An `own` form never counts as the same IDs" (replacing the fragment), the no-ID keep
sentence, the late-reply non-answer, and the sub-agent example. Add the sub-agent example to the
`/sdd-plan` loop. Replace the plain hand-off check by one on its "For a change on no roadmap" tail
that fails when the tail is missing or names `<change-id>` or `/sdd-`.

### Success Criteria:

#### Automated Verification:

- Structure validator passes: `bash scripts/validate-structure.sh`
- Orchestration evals pass: `bash scripts/validate-orchestration-evals.sh`
- Each new guarded phrase occurs exactly once in its file (`grep -oF … | wc -l` prints 1)
- Deleting each new guarded phrase, and adding `<change-id>` to the no-roadmap tail of the plain hand-off, makes `bash scripts/validate-structure.sh` exit 1 (break-check, then restore)
- Tests, typecheck and bundle checks pass: `npm run typecheck && npm test && npm run check:bundle && npm run check:offline`

#### Manual Verification:

- Reading "Backfill and drift": a roadmap change with `own` whose item lists no FR or US, and one whose project is untraced, both land on Re-planning; one whose item lists IDs lands on the drift question
- The non-answers list, the no-wait rule and the late-answer paragraph read as one rule with no contradiction

**Implementation Note**: After completing this phase and all automated verification passes, pause
here for manual confirmation from the human that the manual testing was successful before
proceeding to the next phase.

---

## Phase 2: Prove and release

**Covers**: FR-002, FR-003

### Overview

Prove the headless path on the final text with two live batches, record them, and release 0.12.2.

### Changes Required:

#### 1. Live batches

**File**: none (results in the gitignored `.agent-runs/`)

**Intent**: Show that a headless run still writes the plan and no form after the rewording.

**Contract**: Run `npm run eval:agents -- --claude <Claude Code 2.1.302 or later> plan-leaves-form-to-person`
twice on a clean tree. Both must report `proven (5 of 5 …)`. A failing run is a skill defect: fix
the wording in Phase 1, re-run the validators and start both batches again.

#### 2. Scenario record

**File**: `fixtures/scenarios/README.md`

**Intent**: Record the batches and correct the "final text" wording (finding 5).

**Contract**: The `plan-leaves-form-to-person` row gives the new batch numbers; the paragraph adds
one sentence on this change and says the batches ran on the text they test.

#### 3. Version and bundle

**File**: `.claude-plugin/plugin.json`, `package.json`, `package-lock.json`, `skills/sdd-cli/scripts/specbound.mjs`

**Intent**: Ship the skill change to `/plugin update` users.

**Contract**: Version 0.12.2 in all three manifests; `npm run bundle` regenerates the bundle (only
its version string changes).

### Success Criteria:

#### Automated Verification:

- Two live batches of `plan-leaves-form-to-person` each report `proven (5 of 5 passed, 5 required)`
- Structure validator and orchestration evals pass: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh`
- Full checks pass: `npm ci && npm run typecheck && npm test && npm run check:bundle && npm run check:offline && npm run eval:agents -- --dry-run`
- The CLI prints 0.12.2: `node skills/sdd-cli/scripts/specbound.mjs --version`
- No CLI source change: `git diff --stat main -- cli/src` prints nothing

#### Manual Verification:

- The scenario README row and paragraph match the two batches' output

**Implementation Note**: After completing this phase and all automated verification passes, pause
here for manual confirmation from the human that the manual testing was successful before
proceeding to the next phase.

---

## Testing Strategy

### Unit Tests:

- None new: no CLI code changes. `npm test` stays at 216, all passing.

### Integration Tests:

- `plan-leaves-form-to-person`, two live batches of 5 (headless no-answer path).
- Each new validator guard break-checked once.

### Manual Testing Steps:

1. Walk "Backfill and drift" for a roadmap change with `own` and an item with no IDs, an untraced
   project, and an item with IDs.
2. Read the non-answers list against "go with your recommendation" given after the hand-off.

## Performance Considerations

None.

## Migration Notes

None: changes written by 0.12.1 keep their forms. A roadmap change with `own` whose item lists no
IDs is no longer asked to replace it.

## Review addenda

- The implementation reviews (`reviews/impl-review.md`) widened Phase 1 item 1 to `skills/sdd-plan/SKILL.md` (Step 2 item 7, Step 4), added the `project_slug` handling and the untraced-`none` exception to the no-ID branch, and narrowed item 2: a reply given in turn, before the plan is written, while the form question is the only open one, counts.

## References

- Reviews with the findings: `context/changes/tighten-no-roadmap-form-rules/reviews/impl-review.md` (earlier reports at `5ccf6fb`, `549226a`)
- Previous plan: `context/changes/tighten-no-roadmap-form-rules/plan.md`
- Contract: `skills/sdd-shape/references/requirement-tracing.md` ("Change", "Order of checks")

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Rules and guards

#### Automated

- [x] 1.1 Structure validator passes: `bash scripts/validate-structure.sh` — 78e00db
- [x] 1.2 Orchestration evals pass: `bash scripts/validate-orchestration-evals.sh` — 78e00db
- [x] 1.3 Each new guarded phrase occurs exactly once in its file (`grep -oF … | wc -l` prints 1) — 78e00db
- [x] 1.4 Deleting each new guarded phrase, and adding `<change-id>` to the no-roadmap tail of the plain hand-off, makes `bash scripts/validate-structure.sh` exit 1 (break-check, then restore) — 78e00db
- [x] 1.5 Tests, typecheck and bundle checks pass: `npm run typecheck && npm test && npm run check:bundle && npm run check:offline` — 78e00db

#### Manual

- [x] 1.6 Reading "Backfill and drift": a roadmap change with `own` whose item lists no FR or US, and one whose project is untraced, both land on Re-planning; one whose item lists IDs lands on the drift question — 78e00db
- [x] 1.7 The non-answers list, the no-wait rule and the late-answer paragraph read as one rule with no contradiction — 78e00db

### Phase 2: Prove and release

#### Automated

- [x] 2.1 Two live batches of `plan-leaves-form-to-person` each report `proven (5 of 5 passed, 5 required)` — 8e765eb
- [x] 2.2 Structure validator and orchestration evals pass: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh` — 8e765eb
- [x] 2.3 Full checks pass: `npm ci && npm run typecheck && npm test && npm run check:bundle && npm run check:offline && npm run eval:agents -- --dry-run` — 8e765eb
- [x] 2.4 The CLI prints 0.12.2: `node skills/sdd-cli/scripts/specbound.mjs --version` — 8e765eb
- [x] 2.5 No CLI source change: `git diff --stat main -- cli/src` prints nothing — 8e765eb

#### Manual

- [x] 2.6 The scenario README row and paragraph match the two batches' output — 8e765eb
