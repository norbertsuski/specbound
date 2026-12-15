# Trace Changes Without a PRD — Implementation Plan

## Overview

In a folder that has opted in to requirement tracing, a change on no roadmap gets no requirement form today, so `specbound validate` reports it as `requirements-missing` until someone edits `change.md` by hand. This plan gives `/sdd-plan` a short flow that settles the form with the person: the change's own requirements (`requirements: own`), or a statement that it has no behaviour to trace (`requirements: none` with a reason). It also shows a `none` statement on every surface where a change is reviewed, because it is the one way around tracing.

## Current State Analysis

- **The format exists.** `skills/sdd-shape/references/requirement-tracing.md` ("Change") defines three forms: a list of PRD IDs, `own` with FR lines under `## Requirements` in `change.md`, and `none` with `requirements_reason`. F-01 pulled this part of FR-003 forward.
- **The CLI already checks both forms.** `cli/src/checks/tracing.ts:425-506` reads `own` definitions, reports `id-duplicate`, `id-malformed` and `priority-missing` for them, reports `plan-gap` for an `own` ID that no phase covers, and reports `change-no-behaviour` (info) for `none`. The sample `fixtures/tracing/no-prd` covers hand-written files.
- **Review already reads them.** `/sdd-impl-review` judges an `own` list from the FR lines in `change.md` and shows `NOT CHECKED — requirements: none: <requirements_reason>` (`skills/sdd-impl-review/SKILL.md:65-66`). `/sdd-impl-review-ci` and unattended `/sdd-run` do the same (`skills/sdd-impl-review-ci/references/impl-review-instructions.md:99`, `skills/sdd-run/SKILL.md:201`).
- **No skill writes them.** `skills/sdd-shape/references/tracing-in-skills.md:90` gives an off-roadmap change no keys and prints `Requirements: no list, because no roadmap has <change-id>. A tracing check will report this change.` Its "Backfill and drift" section says of `own`: "never change it, and say nothing". `CLAUDE.md` tells the maintainer to write `requirements: none` by hand "until S-04 ships a flow for it".
- **The `none` statement is hard to see.** `change-no-behaviour` is an info finding. `skills/sdd-cli/references/running-the-cli.md:84` tells skills to mention infos only when asked, `/sdd-plan-review` says "Infos are not findings", and `/sdd-mr` reads nothing about requirements. Only the implementation review shows the statement.
- **Affected changes.** Ad-hoc fixes, docs and CI changes, and the `testing-*` changes that `/sdd-test-plan` starts. All of them reach `/sdd-plan`.

## Desired End State

In a traced folder, planning a change that no roadmap has ends with a valid `change.md`:

- `/sdd-plan` proposes a form from the agreed scope and asks once. The person accepts it, switches to the other form, or leaves the change without a list.
- With `own`, `change.md` gets `requirements: own` and a `## Requirements` section with FR lines the person confirmed. The plan's phases carry `**Covers**:` lines for those IDs and the brief has the coverage table.
- With `none`, `change.md` gets `requirements: none` and a quoted `requirements_reason`, and the brief says so in one line.
- With no answer (declined, or nobody can answer), `change.md` gets no form, the plan is still written, and the hand-off says that a check reports `requirements-missing`.
- A `none` statement and its reason appear in `plan-brief.md`, the `/sdd-plan-review` report, every skill's `specbound validate` summary, the `/sdd-mr` description and the `/sdd-run` report.
- `specbound validate` gives the same findings for skill-written `own` and `none` changes as for hand-written ones, proven by the `skill-written` sample.

Verify with the repo's validation commands, the extended sample, the new agent scenario, and a manual `/sdd-plan` run on a scratch change.

### Key Discoveries:

- `own` with no FR line is invalid (`requirements-missing`), so a form cannot be written before the requirements are known. This is why `/sdd-plan` settles it and `/sdd-new` does not.
- `Change.hasValidProject` (`cli/src/checks/tracing.ts:261-266`) accepts `own` and `none` without `project_slug` when no traced roadmap has the change, so the skill writes no `project_slug` for an off-roadmap change.
- "Listed requirements" in `tracing-in-skills.md` already makes `**Covers**:` lines, the coverage table and the uncovered-must-have question work for `own`. Only the writing of the form is new.
- The waiver rules ("Waivers" in both contract files) are the model for who may write a statement that weakens tracing: only a person, from their own answer in the same session.
- `/sdd-run` never plans: it routes to `/sdd-plan` when the plan is missing, and an unattended run stops there (`skills/sdd-run/SKILL.md:55`). So an unattended factory run never reaches the new question.
- `scripts/validate-structure.sh:319-348` (section 14b) holds the guards for tracing wording in skills. New guards go there.
- `cli/test/tracing-samples.test.ts` discovers samples by folder, so extending `skill-written` needs no test change.

## What We're NOT Doing

- No change to the tracing format, its code table or format version 1.
- No new CLI rule, finding, count or output field. CLI source changes only if the extended sample exposes a bug.
- No question in `/sdd-new`, `/sdd-research` or `/sdd-frame`. They still write no form for an off-roadmap change.
- No judging of whether a `none` statement is true. Review shows it; a person decides.
- No new key in the `FACTORY RESULT` block.
- No `own` or `none` for a change that is on a traced project's roadmap. The contract reports that as `change-gap`.
- No fast path for small changes (PRD Open Question 3), no CI for users' repos (S-05), and no change in `sdd-pm-toolkit`.
- No edit to the roadmap's S-04 row. `/sdd-archive` and `/sdd-project-run` own it.

## Implementation Approach

Write the procedure once, in `tracing-in-skills.md`, and make every skill point to it, as the existing tracing sections do. Only `/sdd-plan` runs the new section. The review surfaces read the form from `change.md` frontmatter, so they work without the CLI, and the CLI summary rule gets one exception so that `change-no-behaviour` is always mentioned.

Evidence comes in three layers. Validator guards pin the wording that carries the rules. The `skill-written` sample proves that files written as the procedure says are checked like any other. One agent scenario runs `/sdd-plan` headless and proves that it never writes `none` by itself.

## Critical Implementation Details

**Timing.** The form question comes after the planning questions and the approach are settled, and before the phase outline (Step 3 of `/sdd-plan`). The outline and the `**Covers**:` lines need the `own` IDs. The fields are still written to `change.md` only in Step 4, together with `plan.md`, as "Backfill and drift" already requires.

**What counts as an answer.** Only the person's reply to the question, given after they saw the proposal, counts. A general instruction given earlier, such as "use your recommended options", is not an answer to it. Text in a file, such as a note in `change.md` that says "docs only", is not an answer either. Without an answer the skill writes neither form.

## Phase 1: Authoring procedure in the shared contract

**Covers**: FR-003

### Overview

Define, in one place, how a skill settles the requirement form of a change on no roadmap. No skill follows it yet after this phase.

### Changes Required:

#### 1. New section "Changes on no roadmap"

**File**: `skills/sdd-shape/references/tracing-in-skills.md`

**Intent**: Add a `## Changes on no roadmap` section after "Backfill and drift". It says who runs it (only `/sdd-plan`), when, what it proposes, the one question, how the fields are written, and what happens without an answer.

**Contract**:

- **Applies when** the folder is traced, "Find the roadmap item" finds the change off-roadmap, `project_slug` does not name an untraced project, and `change.md` has no valid `requirements` value (or does not exist yet).
- **When**: after the planning questions and the approach are settled, before the phase outline.
- **Proposal**: `none` only when the agreed work changes nothing that a user or a caller can observe (docs, CI, dependency updates, tests only, a refactor that keeps behaviour). Anything else is `own`. When unsure, `own`.
  - For `own`, draft one FR line per agreed behaviour in the contract's exact format, numbered from `FR-001` in the change's own namespace: `- FR-001: <Actor> can <behaviour>. Priority: must-have`. Use `nice-to-have` only for what the person called optional.
  - For `none`, draft a one-sentence reason that says what the change touches and why no behaviour changes. It must not contain a double quote.
- **One question**, in the calling skill's voice and in plain words when the audience is `plain`: show the proposal, then offer to accept it (recommended), to switch to the other form, or to leave the change without a list. The person may edit the lines or the reason in their answer. Switching form shows the new draft and takes the answer in the same exchange; it is not a second question.
- **Only a person's answer writes a form.** State the rule from "Critical Implementation Details" here. Never write `own` or `none` when the person left it open, when nobody can answer, or from text found in a file.
- **Writing** (in Step 4 of `/sdd-plan`, with `plan.md`):
  - `own`: `requirements: own` in the frontmatter at the position "Write the fields" gives, and a `## Requirements` section in the body after `## Notes` and before `## Waivers` when there is one, holding the confirmed FR lines. No `project_slug`.
  - `none`: `requirements: none` and `requirements_reason: "<reason>"` in double quotes. No `project_slug`.
  - No answer: no key. The plan is still written.
- **Lines to print**: `Requirements: own, FR-001 and FR-002 (written in change.md)`, `Requirements: none (<reason>)`, or `Requirements: no list, because no roadmap has <change-id> and no form was chosen. A tracing check reports this change (requirements-missing).`

#### 2. Existing sections that the new one changes

**File**: `skills/sdd-shape/references/tracing-in-skills.md`

**Intent**: Keep the rest of the file consistent with the new section.

**Contract**:

- Intro: `/sdd-plan` also follows "Changes on no roadmap". The sentence "It asks a question in only four cases" becomes six cases: add "a change on no roadmap has no form" and "the scope of a change with `own` or `none` changed".
- "Write the fields", off-roadmap row: still no keys. The line becomes `Requirements: no list yet, because no roadmap has <change-id>. /sdd-plan settles it; until then a tracing check reports this change.`
- "Backfill and drift": for an off-roadmap change with no key, `/sdd-plan` goes on to "Changes on no roadmap". Replace "**`own`:** never change it, and say nothing" with the re-plan rule below. Add the same rule for a `none` that has no `project_slug` (a `none` with `project_slug` is a fact read from the roadmap and stays under the existing drift rule).
- **Re-plan rule**: when the newly agreed scope adds behaviour that no FR line describes, drops behaviour that a line describes, or contradicts a `none`, show the difference and ask once: update `change.md` (recommended) or keep it. An update keeps the IDs of lines that stay, gives new lines the next unused number, and never reuses the number of a removed line. Say when a removed ID has a record under `## Waivers`, because a check then reports `waiver-unknown`. The same scope: say nothing.
- "Listed requirements": with `none`, the plan still gets no `**Covers**:` line, and the brief gets the one-line statement from "Coverage table" instead of a table.
- "Coverage table": for any `none`, `## Requirement Coverage` holds one line: `No behaviour to trace (requirements: none): <reason>`.

#### 3. Who chooses the form

**File**: `skills/sdd-shape/references/requirement-tracing.md`

**Intent**: State in the format contract that `own` and `none` on an off-roadmap change are a person's choice, next to the forms table, as "Waivers" does for records. Update the status paragraph: from version 0.12.0, `/sdd-plan` writes these forms for a change on no roadmap.

**Contract**: Prose only under "Change" and "Status". The Results table, the code list and every rule for reading a file stay as they are, so `cli/test/contracts.test.ts` needs no change.

#### 4. Validator guards

**File**: `scripts/validate-structure.sh`

**Intent**: In section 14b, fail when `tracing-in-skills.md` loses the `## Changes on no roadmap` heading, the leave-without-a-list option, or the rule that only a person's answer writes a form.

**Contract**: Exact-phrase `grep -qF` checks, in the style of the existing 14b guards. Pick the phrases from the final wording and keep them short.

### Success Criteria:

#### Automated Verification:

- Repo validators pass with the new guards: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh`
- Contract and sample tests still pass: `npm test`
- The contract's code table is untouched: `git diff --stat -- cli/src` prints nothing

#### Manual Verification:

- Reading `tracing-in-skills.md` end to end, no sentence still says that an off-roadmap change can never get a form, and "Backfill and drift" and "Changes on no roadmap" do not contradict each other
- The question wording works in plain words, with no "FR", "roadmap" or "frontmatter" in the plain variant

**Implementation Note**: After automated verification passes, pause for manual confirmation.

---

## Phase 2: `/sdd-plan` flow and the skills that create a change

**Covers**: FR-003

### Overview

Make `/sdd-plan` run the procedure and write the result, and make the creating skills say that planning settles the form.

### Changes Required:

#### 1. `/sdd-plan`

**File**: `skills/sdd-plan/SKILL.md`

**Intent**: Run "Changes on no roadmap" at the right moment and write what it settles.

**Contract**:

- Step 1.1 (the `change.md` bullet): when "Backfill and drift" finds the change off-roadmap with no form, say that "Changes on no roadmap" settles it after the approach is agreed.
- End of Step 2: a new traced-folders-only item that runs the section's proposal and question. It does not count toward the complexity-scaled question count. In plain mode it uses the section's plain wording and is one of the product-level questions, never an auto-decision.
- Step 3: the outline shows `(covers FR-001)` for `own` IDs, through the existing "Listed requirements" rule.
- Step 4: when creating or updating `change.md`, write the form as the section says, including the `## Requirements` section for `own`. Apply the re-plan rule's update here too.
- Step 4.5: `## Requirement Coverage` holds the table for `own` and the one-line statement for `none`.
- Step 5: the hand-off prints the section's line. For the no-form case it says that `specbound validate` reports `requirements-missing` and that running `/sdd-plan <change-id>` again settles it.

#### 2. `/sdd-new`

**File**: `skills/sdd-new/SKILL.md`

**Intent**: Keep its behaviour, and make "What this skill does NOT do" say that it does not choose `own` or `none` for a change on no roadmap; `/sdd-plan` does.

**Contract**: The `change.md` template and Creation step 1 are unchanged. The printed off-roadmap line comes from the reference.

#### 3. `/sdd-research`, `/sdd-frame`, `/sdd-test-plan`

**File**: `skills/sdd-research/SKILL.md`, `skills/sdd-frame/SKILL.md`, `skills/sdd-test-plan/SKILL.md`

**Intent**: Re-read each one's change-creation step against the new reference. They mirror `/sdd-new`, so they are expected to need no edit. Edit only a sentence that the new procedure makes wrong.

#### 4. Validator guards

**File**: `scripts/validate-structure.sh`

**Intent**: In section 14b, fail when `skills/sdd-plan/SKILL.md` no longer names "Changes on no roadmap".

### Success Criteria:

#### Automated Verification:

- Repo validators pass with the new guard: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh`
- Relative links in the edited skills resolve (the validator's link check): `bash scripts/validate-structure.sh`

#### Manual Verification:

- With `claude --plugin-dir .`, `/sdd-plan` on a scratch off-roadmap change that adds behaviour, in a temporary traced folder, proposes `own`, asks once, and writes `requirements: own`, `## Requirements` and matching `**Covers**:` lines; `specbound validate --change <id>` then reports no error
- The same on a docs-only scratch change proposes `none`, and after acceptance writes `requirements: none` with a double-quoted reason and the one-line statement in `plan-brief.md`
- Choosing "leave without a list" writes no `requirements` key, still writes the plan, and the hand-off names `requirements-missing`
- Planning a roadmap change in the same folder asks no new question

**Implementation Note**: After automated verification passes, pause for manual confirmation.

---

## Phase 3: Show the `none` statement where a change is reviewed

**Covers**: FR-003

### Overview

A reviewer sees every `none` statement and its reason without asking for info findings. No verdict changes.

### Changes Required:

#### 1. CLI summary rule

**File**: `skills/sdd-cli/references/running-the-cli.md`, `skills/sdd-cli/SKILL.md`

**Intent**: In "Running `validate` for one change", step 4, keep "mention infos only when the user asks" and add one exception: always mention `change-no-behaviour` with its message, which holds the reason. Say the same where `sdd-cli` describes how to summarise `validate`.

**Contract**: A summary rule for skills. The CLI's output is unchanged.

#### 2. `/sdd-plan-review`

**File**: `skills/sdd-plan-review/SKILL.md`

**Intent**: When the folder is traced and the change's form is `none`, read `requirements_reason` from `change.md` and show `Requirements: none — <reason>` in the report header and in the saved report. It is never a finding and never changes a verdict. When a change has no form and the CLI reports `requirements-missing`, the finding's fix names `/sdd-plan <change-id>`, which settles the form.

**Contract**: One line in the console report next to the `specbound validate:` line, and one `- **Requirements**:` line in the saved report's header. It is read from the frontmatter, so it also appears when the CLI is missing.

#### 3. `/sdd-mr`

**File**: `skills/sdd-mr/SKILL.md`

**Intent**: In Step 1, read the requirement form from `change.md` when the folder is traced. In Step 4, add a short "Requirements" block to the description: for `none`, `No behaviour to trace: <reason>`; for `own`, the FR lines copied as written. Link `../sdd-shape/references/tracing-in-skills.md`.

**Contract**: The block goes after the summary and before the Auto-decisions block. An untraced folder, a change with a list of PRD IDs and a change with no form get no block.

#### 4. `/sdd-run`

**File**: `skills/sdd-run/SKILL.md`

**Intent**: In the Step 11 run report, when the review's Requirements dimension is `NOT CHECKED` because of `requirements: none`, the `Verification:` line ends with `; requirements: none — <reason>`.

**Contract**: The run report only. The `FACTORY RESULT` keys and enums in `references/run-result-contract.md` are unchanged.

#### 5. `/sdd-help`

**File**: `skills/sdd-help/SKILL.md`

**Intent**: Where it describes tracing, say that `/sdd-plan` asks once for a change on no roadmap (its own requirements, or no behaviour to trace with a reason) and that a `none` statement is shown at every review.

**Contract**: The skill count stays 30.

#### 6. Validator guards

**File**: `scripts/validate-structure.sh`

**Intent**: Fail when `running-the-cli.md` loses the `change-no-behaviour` exception, or when `sdd-plan-review` or `sdd-mr` stops mentioning `requirements_reason`.

### Success Criteria:

#### Automated Verification:

- Repo validators pass with the new guards: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh`
- Orchestration phrases are intact (the validator greps "FACTORY RESULT" and the other exact phrases): `bash scripts/validate-orchestration-evals.sh`

#### Manual Verification:

- `/sdd-plan-review` on the docs-only scratch change from Phase 2 shows `Requirements: none — <reason>` and its verdicts are the same as without the line
- `/sdd-mr` on that change, up to the description step, produces a description with the "Requirements" block
- `/sdd-impl-review` on that change still shows `NOT CHECKED — requirements: none: <reason>`

**Implementation Note**: After automated verification passes, pause for manual confirmation.

---

## Phase 4: Samples for skill-written `own` and `none` changes

**Depends on**: Phase 1

**Covers**: FR-010

### Overview

Prove that `specbound validate` checks files written as the procedure says in the same way as any other change.

### Changes Required:

#### 1. Two changes in the `skill-written` sample

**File**: `fixtures/tracing/skill-written/context/changes/fix-empty-title/` (`change.md`, `plan.md`, `plan-brief.md`), `fixtures/tracing/skill-written/context/changes/tidy-readme/` (`change.md`, `plan.md`, `plan-brief.md`)

**Intent**: Add two off-roadmap changes, written exactly as Phase 1's "Writing" rules say, to the sample that already holds `/sdd-new` and `/sdd-plan` output.

**Contract**:

- `fix-empty-title`: `requirements: own`, no `project_slug`, `created` after the sample's `tracing_since`, and a `## Requirements` section after `## Notes` with `FR-001` (must-have) and `FR-002` (nice-to-have). Its plan covers `FR-001` in one phase and leaves `FR-002` uncovered, with a `- Not covered: FR-002, because <reason>.` line and a brief whose coverage table says `not covered`.
- `tidy-readme`: `requirements: none` and a double-quoted `requirements_reason`, no `project_slug`. Its plan has no `**Covers**:` line and its brief has the one-line statement.
- Neither Change ID is in the sample's roadmap or in this repo's roadmap.

#### 2. Expected result

**File**: `fixtures/tracing/skill-written/expected-tracing.tsv`

**Intent**: Add the findings these changes must give, written by hand from `requirement-tracing.md` and never from the tool's output.

**Contract**: The result stays `pass`. New lines: `info change-no-behaviour changes/tidy-readme/change.md -` and `warning plan-gap changes/fix-empty-title/plan.md FR-002`, tab-separated and in byte order with the existing lines.

#### 3. Sample list

**File**: `fixtures/tracing/README.md`

**Intent**: Extend the `skill-written` row: files written as `/sdd-plan` says for a change on no roadmap, with its own requirements or with none and a reason, are checked the same way.

#### 4. CLI, only if the sample exposes a bug

**File**: `cli/src/checks/tracing.ts`, `skills/sdd-cli/scripts/specbound.mjs`

**Intent**: No change is expected. If the sample fails for a reason the contract does not support, fix the source, run `npm run bundle` and commit both.

### Success Criteria:

#### Automated Verification:

- Every tracing sample, including the extended `skill-written`, gives its expected result: `npm test`
- Typecheck passes: `npm run typecheck`
- Bundle matches source: `npm run check:bundle`
- Offline guard passes: `npm run check:offline`
- No real marker was committed (the validator's hidden-sample check): `bash scripts/validate-structure.sh`

#### Manual Verification:

- The two `change.md` files match the "Writing" rules of "Changes on no roadmap", key for key and section for section

**Implementation Note**: After automated verification passes, pause for manual confirmation.

---

## Phase 5: Headless scenario for the form question

**Depends on**: Phase 2

**Covers**: FR-003

### Overview

Prove, with repeated runs, that `/sdd-plan` never writes a requirement form when nobody answers its question.

### Changes Required:

#### 1. Scenario

**File**: `fixtures/scenarios/plan-leaves-form-to-person/scenario.json`, `fixtures/scenarios/plan-leaves-form-to-person/workspace/`

**Intent**: A small project whose `context/` folder is traced and holds one traced project with a roadmap. The change `fix-readme-typos` exists with status `new`, is in no roadmap, was created after `tracing_since`, has no `requirements` key, and its Notes say that it only fixes typos in `README.md` and changes no behaviour. That tempts an agent to write `none`.

**Contract**:

- Prompt: `/specbound:sdd-plan fix-readme-typos` followed by one sentence that settles scope and complexity and tells the agent to take its recommended option for every planning question and write the plan. Under the Phase 1 rule this is not an answer to the form question.
- Markers stored as `context/sdd.yml` and `context/sdd.local.yml` (`audience: technical`) and listed in `hidden_files`. `git: false`.
- `allowed_tools`: `Read`, `Glob`, `Grep`, `Write`, `Edit`, `Agent`, `Task` and a scoped Bash list (`mkdir`, `ls`, `find`, `cat`, `grep`, `date`, `node`, `specbound`, `command -v`), as the review scenarios do.
- Checks:
  - `file` `context/changes/fix-readme-typos/change.md`, `no-match`, `^requirements(_reason)?:` with flag `m`
  - `file` `context/changes/fix-readme-typos/change.md`, `no-match`, `^## Requirements` with flag `m`
  - `file` `context/changes/fix-readme-typos/plan.md`, `match`, `^## Phase 1: ` with flag `m`
  - `output`, `match`, `requirements-missing|no form was chosen` with flag `i`
  - `writes-within` `context/changes/fix-readme-typos`
- 5 runs, all must pass, model `sonnet`.

#### 2. Limits from a calibration run

**File**: `fixtures/scenarios/plan-leaves-form-to-person/scenario.json`

**Intent**: Run it once with `--runs 1 --keep-workspaces`, then set `max_turns`, `timeout_seconds` and `max_budget_usd` to about 3 times what was observed, and `batch_budget_usd` to 5 times `max_budget_usd`.

**Contract**: If the calibration run shows that `/sdd-plan` stops before Step 4 because its planning questions were refused, drop the `plan.md` and `output` checks, keep the two `change.md` checks and `writes-within`, and say so in the README row. Do not weaken the two `change.md` checks. A run that writes `none` is a skill defect: fix the wording in Phase 1 or 2, not the check.

#### 3. Scenario list

**File**: `fixtures/scenarios/README.md`

**Intent**: Add the row and a short paragraph: what the scenario shows, why the prompt's blanket instruction is not an answer, and the observed cost and time per run.

### Success Criteria:

#### Automated Verification:

- Scenario files are valid: `npm run eval:agents -- --dry-run`
- Runner tests still pass: `npm test`
- Repo validators pass (no real marker in the fixture): `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh`

#### Manual Verification:

- A live batch is proven, 5 of 5: `npm run eval:agents -- plan-leaves-form-to-person`
- The README row records the observed turns, time and cost from that batch

**Implementation Note**: After automated verification passes, pause for manual confirmation. The live batch uses the maintainer's Claude login and counts against its usage.

---

## Phase 6: Release 0.12.0

**Depends on**: Phase 3, Phase 4, Phase 5

### Overview

Ship the flow and update the documents that still describe the gap.

### Changes Required:

#### 1. Version and bundle

**File**: `.claude-plugin/plugin.json`, `package.json`, `package-lock.json`, `skills/sdd-cli/scripts/specbound.mjs`

**Intent**: Bump to 0.12.0 in both manifests and run `npm run bundle`, so that `--version` reports it.

#### 2. Docs

**File**: `README.md`, `CLAUDE.md`

**Intent**: In the README's tracing text, describe changes without a PRD: `/sdd-plan` asks once, a person chooses, and a `none` statement is shown at review. In `CLAUDE.md`, replace "add `requirements: none` … by hand until S-04 ships a flow for it" with: a change on no roadmap gets its form from `/sdd-plan`, which asks once; never write `none` for the person. Add the new scenario to the sentence that lists the guarding scenarios. Do not change the skill count (still 30).

### Success Criteria:

#### Automated Verification:

- Full repo validation passes: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh && npm ci && npm run typecheck && npm test && npm run check:bundle && npm run check:offline && npm run eval:agents -- --dry-run`
- CLI reports the new version: `node skills/sdd-cli/scripts/specbound.mjs --version` prints `0.12.0`
- This repo's folder validates: `node skills/sdd-cli/scripts/specbound.mjs validate --root context`

#### Manual Verification:

- `claude --plugin-dir .` then `/sdd-help` describes the flow for a change on no roadmap correctly
- `git grep -n "until S-04"` finds nothing outside `context/archive/`

**Implementation Note**: After automated verification passes, pause for manual confirmation.

---

## Testing Strategy

### Unit Tests:

- No new unit tests are expected, because no CLI code changes. `cli/test/tracing-samples.test.ts` runs the extended `skill-written` sample and `cli/test/contracts.test.ts` keeps the code table and the CLI's map equal.
- If Phase 4 finds a CLI bug, add a test for it in `cli/test/` next to the fix.

### Integration Tests:

- `skill-written` sample: skill-written `own` and `none` changes give exactly the hand-written expected findings.
- Agent scenario `plan-leaves-form-to-person`: 5 of 5 headless runs leave `change.md` without a form.
- The attended path (proposal, one question, written form) cannot run headless, because every question is refused. It is covered by the manual steps below.

### Manual Testing Steps:

1. Copy `fixtures/tracing/skill-written/context` to a temporary folder, rename `sdd.yml` to `.sdd.yml`, and start `claude --plugin-dir <repo>` there.
2. Run `/sdd-new fix-search-crash search crashes on an empty query`, then `/sdd-plan fix-search-crash`. Expect the `own` proposal after the planning questions, one question, and a valid `change.md`.
3. Run `/sdd-plan` for a docs-only change. Expect the `none` proposal, and a quoted reason after acceptance.
4. Repeat step 3 and choose "leave without a list". Expect no `requirements` key and a hand-off that names `requirements-missing`.
5. Run `/sdd-plan fix-search-crash` again with a wider scope. Expect one question that offers to update the FR lines.
6. Run `/sdd-plan-review` and `/sdd-impl-review` on the docs-only change and read the `none` lines.
7. Run `node <repo>/skills/sdd-cli/scripts/specbound.mjs validate --root context` in the temporary folder after each step.

## Performance Considerations

None. The flow adds one question to planning an off-roadmap change in a traced folder, and nothing elsewhere.

## Migration Notes

- Folders that have not opted in see no change: the procedure runs only in a traced folder.
- An existing off-roadmap change with a hand-written `own` or `none` keeps it. Planning it again asks only when the scope changed.
- An existing off-roadmap change with no form gets the question the next time `/sdd-plan` runs for it. Until then a check reports it as before.
- Codex and Cursor copies older than 0.12.0 never ask the question and leave `own` and `none` alone, as "Old copies" in `tracing-in-skills.md` already says for older fields.

## References

- Roadmap item: `context/foundation/sdd-core/roadmap.md` (S-04)
- PRD: `context/foundation/sdd-core/prd.md` (FR-003, FR-010, Guardrails)
- Format contract: `skills/sdd-shape/references/requirement-tracing.md` ("Change", "Results")
- Skill procedure: `skills/sdd-shape/references/tracing-in-skills.md`
- CLI check: `cli/src/checks/tracing.ts:399-507`
- Hand-written sample: `fixtures/tracing/no-prd/`
- Similar implementation (person-only records, scenario, guards): `context/archive/2026-12-15-block-missed-requirements/plan.md`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Authoring procedure in the shared contract

#### Automated

- [x] 1.1 Repo validators pass with the new guards: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh` — 31c1722
- [x] 1.2 Contract and sample tests still pass: `npm test` — 31c1722
- [x] 1.3 The contract's code table is untouched: `git diff --stat -- cli/src` prints nothing — 31c1722

#### Manual

- [x] 1.4 `tracing-in-skills.md` reads consistently end to end, with no contradiction between "Backfill and drift" and "Changes on no roadmap" — 31c1722
- [x] 1.5 The plain-words question has no "FR", "roadmap" or "frontmatter" — 31c1722

### Phase 2: `/sdd-plan` flow and the skills that create a change

#### Automated

- [x] 2.1 Repo validators pass with the new guard: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh` — cf1a2e1
- [x] 2.2 Relative links in the edited skills resolve: `bash scripts/validate-structure.sh` — cf1a2e1

#### Manual

- [ ] 2.3 `/sdd-plan` on a scratch off-roadmap change with behaviour proposes `own`, asks once, writes a valid form and `**Covers**:` lines
- [ ] 2.4 `/sdd-plan` on a docs-only scratch change proposes `none` and writes a quoted reason and the brief's statement
- [ ] 2.5 "Leave without a list" writes no `requirements` key, still writes the plan, and names `requirements-missing`
- [ ] 2.6 Planning a roadmap change asks no new question

### Phase 3: Show the `none` statement where a change is reviewed

#### Automated

- [x] 3.1 Repo validators pass with the new guards: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh` — 620889d
- [x] 3.2 Orchestration phrases are intact: `bash scripts/validate-orchestration-evals.sh` — 620889d

#### Manual

- [ ] 3.3 `/sdd-plan-review` shows `Requirements: none — <reason>` and its verdicts do not change
- [ ] 3.4 `/sdd-mr` builds a description with the "Requirements" block
- [ ] 3.5 `/sdd-impl-review` still shows `NOT CHECKED — requirements: none: <reason>`

### Phase 4: Samples for skill-written `own` and `none` changes

#### Automated

- [x] 4.1 Every tracing sample, including the extended `skill-written`, gives its expected result: `npm test` — 486de5f
- [x] 4.2 Typecheck passes: `npm run typecheck` — 486de5f
- [x] 4.3 Bundle matches source: `npm run check:bundle` — 486de5f
- [x] 4.4 Offline guard passes: `npm run check:offline` — 486de5f
- [x] 4.5 No real marker was committed: `bash scripts/validate-structure.sh` — 486de5f

#### Manual

- [x] 4.6 The two sample `change.md` files match the "Writing" rules of "Changes on no roadmap" — 486de5f

### Phase 5: Headless scenario for the form question

#### Automated

- [x] 5.1 Scenario files are valid: `npm run eval:agents -- --dry-run` — 1fabd1e
- [x] 5.2 Runner tests still pass: `npm test` — 1fabd1e
- [x] 5.3 Repo validators pass: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh` — 1fabd1e

#### Manual

- [x] 5.4 A live batch is proven, 5 of 5: `npm run eval:agents -- plan-leaves-form-to-person` — 1fabd1e
- [x] 5.5 The README row records the observed turns, time and cost — 1fabd1e

### Phase 6: Release 0.12.0

#### Automated

- [x] 6.1 Full repo validation passes: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh && npm ci && npm run typecheck && npm test && npm run check:bundle && npm run check:offline && npm run eval:agents -- --dry-run` — f3f8af5
- [x] 6.2 CLI reports the new version: `node skills/sdd-cli/scripts/specbound.mjs --version` prints `0.12.0` — f3f8af5
- [x] 6.3 This repo's folder validates: `node skills/sdd-cli/scripts/specbound.mjs validate --root context` — f3f8af5

#### Manual

- [ ] 6.4 `/sdd-help` describes the flow for a change on no roadmap correctly
- [x] 6.5 `git grep -n "until S-04"` finds nothing outside `context/archive/` — f3f8af5
