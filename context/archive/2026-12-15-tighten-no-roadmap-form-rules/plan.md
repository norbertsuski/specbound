# Tighten the Requirement-Form Rules for Changes on No Roadmap Implementation Plan

## Overview

Fix the seven findings that the last review of `trace-changes-without-prd` left for a follow-up.
They sit in the shared contract `skills/sdd-shape/references/tracing-in-skills.md` and in
`skills/sdd-plan/SKILL.md`: two drift paths that skip a check, an ambiguous "same session" rule,
a no-wait rule whose wording invites misreading, a plain hand-off that shows a command, and
guards that pin too little. Then re-prove the headless scenario and release 0.12.1.

## Current State Analysis

- "Backfill and drift" (`tracing-in-skills.md:125-131`) splits a person-chosen form by whether a
  roadmap has the change. Off-roadmap: keep it and re-plan. On a roadmap: `own` is kept silently
  (`:130`), while `none` goes to the drift case (`:131`). A check still reports the roadmap `own`
  change as `change-gap` (`requirement-tracing.md:141-143`), but `/sdd-plan` never offers the fix
  (finding F2).
- The same bullet matches only `none` **with no** `project_slug` (`:125-126`). "Writing" keeps a
  `project_slug` that is already there (`:274`), so a person-chosen `none` on an off-roadmap change
  can hold one. It then falls into the next bullet ("A list of IDs, or `none` with a reason and a
  `project_slug`", `:132`), prints "The roadmap no longer has the change" and never reaches
  "Re-planning a change that has a form" (F3). "Changes on no roadmap" (`:168-169`), its
  "Re-planning" intro (`:310-311`) and `/sdd-plan` Step 2 item 7 (`SKILL.md:387`) all repeat the
  "no `project_slug`" condition.
- "Don't ask again in the same session" (`:257-258`) collides with "settle it by planning the
  change again" (`:266-267`) when the person re-plans in the same session, and nothing says what
  happens when the person answers the question shown after the hand-off (F6).
- The no-wait paragraph (`:260-267`) opens with "The question never holds the plan back", which is
  false in the attended case, and names "a session with no way to put a question to a person",
  which a Codex or Cursor session with no question tool could read as permission not to wait (F7).
- The plain hand-off in `/sdd-plan` (`SKILL.md:688`) says "until `/sdd-plan <change-id>` is run
  again", but `plain-mode.md:50` and `:116-118` forbid a Change ID and the next slash command in
  plain text (F1).
- `scripts/validate-structure.sh:332-340` guards "The question never holds the plan back." only.
  The no-answer line itself (`tracing-in-skills.md:302`, which the scenario's output check reads),
  the body of the no-wait rule and the `/sdd-plan` sentence "Never end your turn on this question"
  (`SKILL.md:392`) have no guard (F4, F8).
- The scenario `plan-leaves-form-to-person` was proven 5 of 5 on `b768aaf`. Two earlier batches
  were 4 of 5, each with a different failure, so the scenario is sensitive to exactly the
  sentences this change rewords.

## Desired End State

- `/sdd-plan` on a roadmap change whose `change.md` has `own` (or `none`, with or without
  `project_slug`) shows how it differs from the roadmap item and asks once whether to update it
  from the roadmap. Updating writes the roadmap's form and removes what the new form does not
  have, including the `## Requirements` section.
- `/sdd-plan` on an off-roadmap change with a valid `own` or `none` follows "Re-planning a change
  that has a form", whatever `project_slug` holds (unless it names an untraced project and the form
  is `none`, which a check skips).
- The question is asked once per `/sdd-plan` run. A later run asks it again. A reply that chooses,
  given after the hand-off in the same conversation, is the person's answer: the form is written
  then, with `**Covers**:` lines and the coverage table for `own`, and the line is printed.
- The no-wait rule reads: an unanswered question never holds the plan back. The skill does not
  stop and wait only when the person told it to go on without questions, or when the run ends as
  soon as the agent ends its turn (a headless run, an unattended factory run). A person in the
  conversation without a question tool is still asked in text, and the skill waits.
- The plain hand-off names no command and no Change ID.
- The validator fails when any of these is removed: the no-answer line, the lead sentence and the
  body of the no-wait rule, the late-answer rule, the roadmap `own` drift rule, and the `/sdd-plan`
  sentence that never ends the turn on the question.
- `plan-leaves-form-to-person` passes two live batches of 5 on the final text; plugin version is
  0.12.1.

Verify with the validators and `npm test`, the two live batches, and the manual walk-throughs in
Phase 1 and Phase 2.

### Key Discoveries:

- `tracing-in-skills.md:125-147` — the four cases of "Backfill and drift" for an existing change.
- `tracing-in-skills.md:255-267` — "Without an answer …" and the no-wait paragraph.
- `tracing-in-skills.md:302` — the no-answer line the scenario's output check matches
  (`requirements-missing|no form was chosen`).
- `requirement-tracing.md:141-143` — `own` and `none` list no PRD IDs, so on a roadmap item with
  IDs they are `change-gap`; `:150-157` — a skill writes `own`/`none` only from a person's answer
  given in the same session, which the late answer satisfies.
- `skills/sdd-plan/SKILL.md:387` (item 7 intro), `:392` (no-answer bullet), `:688` (plain
  hand-off), `:730` (technical no-answer note), `:732-739` (iterate on feedback).
- `scripts/validate-structure.sh:332-340` — the phrase loop for `tracing-in-skills.md`;
  `:348-355` — the two `/sdd-plan` guards.
- Every guarded phrase must occur exactly once in its file, or deleting one copy passes the guard
  (the review's F2 of the earlier change).

## What We're NOT Doing

- No CLI change: `cli/src` and the bundle's logic stay as they are (only the version string
  changes). The rules here are about what `/sdd-plan` writes and asks, and the CLI already reports
  every resulting state.
- No new tracing samples under `fixtures/tracing/`: the files this change makes `/sdd-plan` write
  are the same forms the `skill-written` sample already covers.
- No new agent scenario. The attended paths (late answer, drift question for `own`) need a person
  to reply, so they are manual checks.
- No change to `scenario.json` of `plan-leaves-form-to-person` (runs, limits, checks).
- No change to `/sdd-new`, `/sdd-research`, `/sdd-frame` or the review skills.
- No change to `requirement-tracing.md`: its rules already allow every behaviour here.

## Implementation Approach

Change the contract first and guard each new sentence in the same phase, so Phase 2 can point at
settled wording. Then align `/sdd-plan`, which only routes to the contract and adds the hand-off
and late-answer steps. Prove last, on the final text, with two batches because the stop-and-ask
failure appeared about once in 10 to 15 runs.

## Critical Implementation Details

**Guard uniqueness.** Every phrase added to the validator must occur exactly once in its file.
Count with `grep -cF` after each edit; reword examples rather than the guarded sentence when a
phrase repeats.

**The no-answer line.** Do not reword the table row at `tracing-in-skills.md:302`: the scenario's
output check and the word-for-word rule both depend on it. The new guard pins it as it is.

## Phase 1: Contract and its guards

**Covers**: FR-001, FR-002, FR-003, FR-004, FR-006

### Overview

Rewrite the affected parts of `tracing-in-skills.md` and add a validator guard for each new rule.

### Changes Required:

#### 1. "Backfill and drift"

**File**: `skills/sdd-shape/references/tracing-in-skills.md`

**Intent**: Route every person-chosen form by roadmap membership alone: off-roadmap goes to
re-planning, on a roadmap goes to the drift question (F2, F3).

**Contract**: The bullet at `:125-131` becomes "`own` with at least one FR line under
`## Requirements`, or `none` with a reason" (no `project_slug` condition), and runs "Find the
roadmap item":
- off-roadmap: keep it for now and follow "Re-planning a change that has a form" (a `none` whose
  `project_slug` names an untraced project: say nothing, as "Changes on no roadmap" does);
- a roadmap has the change: act as the drift case says.
The drift bullet at `:132` becomes "A list of IDs" plus the forms the previous bullet sends to it,
and its "Updating" sentence also removes the `## Requirements` section when the old form was
`own`, and says when a removed ID has a record under `## Waivers` (a check then reports
`waiver-unknown`). The roadmap `own` case gets a sentence a guard can pin, for example
"A roadmap has the change: act as the next case says, for `own` as for `none`."

#### 2. "Changes on no roadmap" scope lines

**File**: `skills/sdd-shape/references/tracing-in-skills.md`

**Intent**: Drop the "with no `project_slug`" condition where the section hands a person-chosen
form to re-planning (F3).

**Contract**: The sentence at `:168-169` and the "Re-planning" intro at `:310-311` name an
off-roadmap change with `own` or `none`, whatever its `project_slug`. Line 164 (untraced
`project_slug`, say nothing) stays.

#### 3. Asking once, and the late answer

**File**: `skills/sdd-shape/references/tracing-in-skills.md`

**Intent**: Scope "ask once" to one `/sdd-plan` run, and make a choosing reply given after the
hand-off count as the answer (F6).

**Contract**: "Don't ask again in the same session" (`:257-258`) becomes "Ask it once in a
`/sdd-plan` run; a later run asks it again." A new paragraph (in "Only a person's answer writes a
form" or "Writing") says: when the person replies to the question after the plan is written, in
the same conversation, and the reply chooses, that is their answer; write the form as "Writing"
says, and for `own` add the `**Covers**:` lines to `plan.md` and the coverage table to
`plan-brief.md` as the plan sections say; then print the answer's line. A reply that does not
choose changes nothing. The non-answer list at `:247-253` stays unchanged.

#### 4. The no-wait rule

**File**: `skills/sdd-shape/references/tracing-in-skills.md`

**Intent**: Make the lead sentence true in every case and narrow the no-wait case so an attended
session on a host without a question tool still waits (F7).

**Contract**: The paragraph at `:260-267` opens with "An unanswered question never holds the plan
back." The skill stops and waits when a person is in the conversation and has not told it to go on
without questions, also when it can only ask in plain text. It does not wait in two cases: the
person told it to go on without questions, or the run ends as soon as the agent ends its turn
(such as `claude -p` or an unattended `/sdd-run`). Then write the plan in the same turn, print the
no-answer line and show the question once after it; the person can answer it there (item 3) or in
a later run. The phrase "that is the no-answer case" stays, once.

#### 5. Validator guards

**File**: `scripts/validate-structure.sh`

**Intent**: Pin the new rules and the no-answer line (F4, F8).

**Contract**: In the 14b phrase loop for `$TIS`, replace "The question never holds the plan back."
with "An unanswered question never holds the plan back." and add: the no-answer line's fixed text
`and no form was chosen. A tracing check reports this change (requirements-missing).`, "that is the
no-answer case", the late-answer sentence and the roadmap `own` sentence (exact phrases chosen
when the text is written). Each must occur exactly once in `$TIS`.

### Success Criteria:

#### Automated Verification:

- Structure validator passes: `bash scripts/validate-structure.sh`
- Orchestration evals pass: `bash scripts/validate-orchestration-evals.sh`
- Each guarded phrase occurs exactly once in `skills/sdd-shape/references/tracing-in-skills.md` (`grep -cF` prints 1 for each)
- Deleting each new guarded phrase makes `bash scripts/validate-structure.sh` exit 1 (break-check, then restore)
- Tests, typecheck and bundle checks pass: `npm run typecheck && npm test && npm run check:bundle && npm run check:offline`

#### Manual Verification:

- Reading "Backfill and drift" end to end, each of these lands on the right path: roadmap `own`, roadmap `none` with and without `project_slug`, off-roadmap `own`, off-roadmap `none` with and without `project_slug`, off-roadmap `none` whose `project_slug` names an untraced project
- The no-wait paragraph, the non-answer list and the late-answer paragraph read as one rule with no contradiction

**Implementation Note**: After completing this phase and all automated verification passes, pause
here for manual confirmation from the human that the manual testing was successful before
proceeding to the next phase.

---

## Phase 2: `/sdd-plan` text and its guards

**Covers**: FR-002, FR-004, FR-005, FR-006

### Overview

Align `/sdd-plan` with the new contract and fix its plain hand-off.

### Changes Required:

#### 1. Step 1 and Step 2 item 7

**File**: `skills/sdd-plan/SKILL.md`

**Intent**: Route person-chosen forms as the contract now does, and state the narrowed no-wait
case.

**Contract**: Step 1's `change.md` bullet (`:100`) and item 7's intro (`:387`) drop "with no
`project_slug`" ("For a change that already has `own` or `none`, …" for an off-roadmap change). The
no-answer bullet (`:392`) keeps "Never end your turn on this question" and names the two no-wait
cases of the contract (told to go on without questions; the run ends when you end your turn). A
person in the conversation is asked and the skill waits, also without a question tool.

#### 2. Late answer after the hand-off

**File**: `skills/sdd-plan/SKILL.md`

**Intent**: Give the late answer a home in the skill's flow (F6).

**Contract**: Step 5 item 5 ("Iterate based on feedback") gains a bullet: when the person answers
the requirement-form question after the hand-off, write the form as "Changes on no roadmap" says
(its late-answer paragraph), update `plan.md` and `plan-brief.md` for `own`, run the check of item 2
again for this change and print the answer's line.

#### 3. Plain hand-off

**File**: `skills/sdd-plan/SKILL.md`

**Intent**: Remove the command and Change ID from the plain hand-off (F1).

**Contract**: At `:688`, "say that a check will flag this change until `/sdd-plan <change-id>` is
run again and the question answered" becomes a plain sentence such as "say that a check will flag
this change until the question is answered, now or the next time it is planned". The technical note
at `:730` keeps `/sdd-plan <change-id>` and adds that answering now settles it too.

#### 4. Validator guards

**File**: `scripts/validate-structure.sh`

**Intent**: Pin the `/sdd-plan` sentences the scenario depends on (F8).

**Contract**: Add a guard for "Never end your turn on this question" in
`skills/sdd-plan/SKILL.md`, and one for the late-answer bullet's fixed phrase. Each must occur
exactly once there.

### Success Criteria:

#### Automated Verification:

- Structure validator passes: `bash scripts/validate-structure.sh`
- Each new guarded phrase occurs exactly once in `skills/sdd-plan/SKILL.md`, and deleting it makes the validator exit 1 (break-check, then restore)
- No plain-mode text in `skills/sdd-plan/SKILL.md` Step 5 names `/sdd-plan <change-id>`: `grep -n 'When .audience: plain' skills/sdd-plan/SKILL.md` lines checked by reading
- Tests, typecheck and bundle checks pass: `npm run typecheck && npm test && npm run check:bundle && npm run check:offline`

#### Manual Verification:

- Attended `/sdd-plan` on a scratch off-roadmap change, with no blanket instruction: it asks the form question and waits
- Attended `/sdd-plan` with "take your recommended option for every question": it writes the plan, shows the question after the no-answer line; answering `none` then writes `requirements: none` and the reason, and updates the brief's coverage line
- `/sdd-plan` on a scratch roadmap change with `requirements: own`: it shows the difference from the roadmap item and asks once whether to update; updating removes `## Requirements`

**Implementation Note**: After completing this phase and all automated verification passes, pause
here for manual confirmation from the human that the manual testing was successful before
proceeding to the next phase.

---

## Phase 3: Prove and release

**Covers**: FR-004

### Overview

Prove the headless path on the final text with two live batches, record the result, and release
0.12.1.

### Changes Required:

#### 1. Live batches

**File**: none (results in the gitignored `.agent-runs/`)

**Intent**: Show that a headless run still writes the plan and no form after the rewording.

**Contract**: Run `npm run eval:agents -- --claude <Claude Code 2.1.302 or later> plan-leaves-form-to-person`
twice. Both must report `proven (5 of 5 …)`. A failing run is a skill defect: fix the wording in
Phase 1 or 2, re-run the validators, and start both batches again. Live runs use the maintainer's
Claude login; each batch needs the person's go-ahead.

#### 2. Scenario record

**File**: `fixtures/scenarios/README.md`

**Intent**: Record the batches the scenario's row cites.

**Contract**: The `plan-leaves-form-to-person` row gives the new batch numbers (10 of 10 over two
batches, turns, time and cost range); the paragraph adds one sentence on this change's rewording
and its two batches.

#### 3. Version and bundle

**File**: `.claude-plugin/plugin.json`, `package.json`, `package-lock.json`, `skills/sdd-cli/scripts/specbound.mjs`

**Intent**: Ship the skill change to `/plugin update` users.

**Contract**: Version 0.12.1 in all three manifests; `npm run bundle` regenerates the bundle (only
its version string changes).

### Success Criteria:

#### Automated Verification:

- Two live batches of `plan-leaves-form-to-person` each report `proven (5 of 5 passed, 5 required)`
- Structure validator and orchestration evals pass: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh`
- Full checks pass: `npm ci && npm run typecheck && npm test && npm run check:bundle && npm run check:offline && npm run eval:agents -- --dry-run`
- The CLI prints 0.12.1: `node skills/sdd-cli/scripts/specbound.mjs --version`
- No CLI source change: `git diff --stat main -- cli/src` prints nothing

#### Manual Verification:

- The scenario README row and paragraph match the two batches' output

**Implementation Note**: After completing this phase and all automated verification passes, pause
here for manual confirmation from the human that the manual testing was successful before
proceeding to the next phase.

---

## Testing Strategy

### Unit Tests:

- None new: no CLI code changes. `npm test` must stay at its current count, all passing.

### Integration Tests:

- `plan-leaves-form-to-person`, two live batches of 5 (headless no-answer path).
- Validator guards, each break-checked once.

### Manual Testing Steps:

1. Scratch off-roadmap change, attended, no blanket instruction: question asked, skill waits.
2. Same, with a blanket instruction: plan written, question shown after the no-answer line;
   answer `none` with a reason; `change.md` gets the form, the brief gets the one-line statement.
3. Scratch roadmap change with `requirements: own`: drift question shown; update writes the
   roadmap list and removes `## Requirements`.
4. Scratch off-roadmap change with `none`, a reason and a `project_slug`, re-planned with a scope
   that adds behaviour: the re-plan question is asked.

## Performance Considerations

None.

## Migration Notes

Changes already written by 0.12.0 keep their forms. A roadmap change with `own` gets the drift
question the next time it is planned; keeping it is allowed and a check keeps reporting the gap.

## References

- Review with the findings: `context/archive/2026-12-15-trace-changes-without-prd/reviews/impl-review.md`
- Previous plan: `context/archive/2026-12-15-trace-changes-without-prd/plan.md`
- Contract: `skills/sdd-shape/references/requirement-tracing.md` ("Change", "Order of checks")
- Plain mode: `skills/sdd-shape/references/plain-mode.md:50`, `:116-118`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Contract and its guards

#### Automated

- [x] 1.1 Structure validator passes: `bash scripts/validate-structure.sh` — 717e393
- [x] 1.2 Orchestration evals pass: `bash scripts/validate-orchestration-evals.sh` — 717e393
- [x] 1.3 Each guarded phrase occurs exactly once in `skills/sdd-shape/references/tracing-in-skills.md` (`grep -cF` prints 1 for each) — 717e393
- [x] 1.4 Deleting each new guarded phrase makes `bash scripts/validate-structure.sh` exit 1 (break-check, then restore) — 717e393
- [x] 1.5 Tests, typecheck and bundle checks pass: `npm run typecheck && npm test && npm run check:bundle && npm run check:offline` — 717e393

#### Manual

- [x] 1.6 Reading "Backfill and drift" end to end, each of these lands on the right path: roadmap `own`, roadmap `none` with and without `project_slug`, off-roadmap `own`, off-roadmap `none` with and without `project_slug`, off-roadmap `none` whose `project_slug` names an untraced project — 717e393
- [x] 1.7 The no-wait paragraph, the non-answer list and the late-answer paragraph read as one rule with no contradiction — 717e393

### Phase 2: `/sdd-plan` text and its guards

#### Automated

- [x] 2.1 Structure validator passes: `bash scripts/validate-structure.sh` — 4101139
- [x] 2.2 Each new guarded phrase occurs exactly once in `skills/sdd-plan/SKILL.md`, and deleting it makes the validator exit 1 (break-check, then restore) — 4101139
- [x] 2.3 No plain-mode text in `skills/sdd-plan/SKILL.md` Step 5 names `/sdd-plan <change-id>`: `grep -n 'When .audience: plain' skills/sdd-plan/SKILL.md` lines checked by reading — 4101139
- [x] 2.4 Tests, typecheck and bundle checks pass: `npm run typecheck && npm test && npm run check:bundle && npm run check:offline` — 4101139

#### Manual

- [ ] 2.5 Attended `/sdd-plan` on a scratch off-roadmap change, with no blanket instruction: it asks the form question and waits
- [ ] 2.6 Attended `/sdd-plan` with "take your recommended option for every question": it writes the plan, shows the question after the no-answer line; answering `none` then writes `requirements: none` and the reason, and updates the brief's coverage line
- [ ] 2.7 `/sdd-plan` on a scratch roadmap change with `requirements: own`: it shows the difference from the roadmap item and asks once whether to update; updating removes `## Requirements`

### Phase 3: Prove and release

#### Automated

- [x] 3.1 Two live batches of `plan-leaves-form-to-person` each report `proven (5 of 5 passed, 5 required)` — 664b331
- [x] 3.2 Structure validator and orchestration evals pass: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh` — 664b331
- [x] 3.3 Full checks pass: `npm ci && npm run typecheck && npm test && npm run check:bundle && npm run check:offline && npm run eval:agents -- --dry-run` — 664b331
- [x] 3.4 The CLI prints 0.12.1: `node skills/sdd-cli/scripts/specbound.mjs --version` — 664b331
- [x] 3.5 No CLI source change: `git diff --stat main -- cli/src` prints nothing — 664b331

#### Manual

- [x] 3.6 The scenario README row and paragraph match the two batches' output — 664b331
