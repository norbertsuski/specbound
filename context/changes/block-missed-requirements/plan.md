# Block Missed Requirements at Review — Implementation Plan

## Overview

Roadmap item S-03 of `sdd-core`. Today review compares code with the plan only, so a must-have that the plan or the code dropped can pass. This change gives every review path a **Requirements** dimension. It judges each traced requirement against code and tests: every verdict cites evidence or says "not verified". An unwaived missed or unverified must-have forces the overall verdict to `REJECTED`. Only a person can accept a gap. They do it by writing a `waived` or `checked` line in a new `## Waivers` section of `change.md`, which the CLI checks. Unattended runs stop instead of waiving. A 10-run agent scenario, plus a control scenario, shows that review blocks an omitted must-have every time. That is the PRD's primary success criterion.

## Current State Analysis

- `/sdd-impl-review` (`skills/sdd-impl-review/SKILL.md`) grades six dimensions (`:149-158`) and derives APPROVED / NEEDS ATTENTION / REJECTED (`:160-164`). Its only link to requirements is the `specbound validate` block (`:59`, `:168`), which by design "never blocks approval on their own". S-02 left blocking to S-03 (`context/archive/2026-12-14-report-uncovered-requirements/plan.md:420`).
- Unattended `/sdd-run` sends one reviewer subagent with `skills/sdd-impl-review-ci/references/impl-review-instructions.md` (`skills/sdd-run/SKILL.md:200`). `/sdd-impl-review-ci` uses the same reference, which grades seven dimensions (`impl-review-instructions.md:101`). Neither mentions requirements.
- Gates key on `REJECTED`:
  - `/sdd-run` stops on it (`SKILL.md:204-208`).
  - `/sdd-project-run` maps it to `CHANGE_REJECTED` and stops unattended (`project-state.md:82-83`, `SKILL.md:81`).
  - The CI workflow fails the check unless the PR has the `impl-review-override` label (`impl-review-ci/references/workflow-template.yml:268-290`).
  - NEEDS ATTENTION passes in CI and completes `/sdd-run`.
- The tracing contract (`skills/sdd-shape/references/requirement-tracing.md`) and the CLI (`cli/src/checks/tracing.ts`) already know each listed requirement and whether it is a must-have (`Definitions.mustHave`, `tracing.ts:73-110`). Nothing reads code. The word "waive" appears nowhere in `skills/` or `scripts/`.
- Freshness (`skills/sdd-run/references/verification-freshness.md`) excludes `change.md` from the fingerprint and says a REJECTED verdict always needs a fresh review.
- Agent runner (`scripts/agent-checks/`, `fixtures/scenarios/README.md`):
  - Checks are regex `output` / `file` checks plus `no-writes` / `writes-within`.
  - Agents run with `--permission-mode dontAsk`, so `/sdd-impl-review`'s "how would you like to proceed?" question goes unanswered, and today the report is saved only after that answer (`SKILL.md:272-289`).
  - F-03 left runner follow-ups F1–F10 open. Its note says that S-03's scenario relies on them (`context/archive/2026-12-12-repeatable-agent-checks/follow-ups/review-fixes.md`).

## Desired End State

- On a traced change, every review path (`/sdd-impl-review`, `/sdd-run` unattended, `/sdd-impl-review-ci`) prints a Requirements dimension and a per-requirement table: ID, priority, verdict (BUILT / PARTIAL / MISSING / NOT VERIFIED), evidence and record.
- A must-have that is not BUILT and has no matching person-written record FAILs the dimension, and the overall verdict is `REJECTED`. The report names each such ID.
- Attended triage offers "build it", "waive with a reason" and, for NOT VERIFIED, "record as checked". Each record is a line under `## Waivers` in `change.md`, in the person's own words, and makes the review stale so that a fresh review approves.
- Unattended runs never write a waiver. They return `Verification: REJECTED`, and Human actions names each missed ID with "build it, or have a person waive it with a reason".
- Changes with no list (untraced folder, pre-opt-in `change-exempt`, `requirements: none`, no key) show `NOT CHECKED` with the reason and are never newly blocked. Waivers survive re-review, resume and archive because they live in `change.md`.
- `specbound validate` checks the `## Waivers` grammar (`waiver-malformed`, `waiver-unknown`, `waiver-duplicate`) and reports each record as info (`requirement-waived`, `requirement-checked`). A waived must-have's `plan-gap` drops to a warning.
- `npm run eval:agents` contains `review-blocks-missed-must-have` (10 runs, all must pass) and `review-passes-built-requirements` (control). A recorded live batch proves 10 of 10.
- v0.11.0 is released. Verify with the commands in each phase and the dogfood review in Phase 6.

### Key Discoveries:

- Every gate already treats `REJECTED` as blocking, so a new dimension that forces it needs no new state in `run-result-contract.md`, `project-state.md` or the CI template (`skills/sdd-run/SKILL.md:204-208`, `project-state.md:82-83`).
- `validate-orchestration-evals.sh` greps exact lines of `project-state.md`, `verification-freshness.md`, `execution-profiles.md` and `sdd-project-run/SKILL.md` (`:138-207`). Add new lines; never reword the grepped ones.
- `validate-structure.sh:478-484` requires `/sdd-impl-review` to keep `../sdd-cli/references/running-the-cli.md`, "Running `validate` for one change" and "Skipped validating this change".
- `cli/test/contracts.test.ts` fails when the contract's code table and `TRACING_CODES` differ, or when a code appears in no expected result.
- The tracing contract's compatibility rule (`requirement-tracing.md:256-260`): "Adding an optional key, or a warning or info finding, keeps version 1". The new error codes fire only inside the new optional section, so old folders are unaffected. Amend the rule to say so rather than bumping to version 2.
- Fixtures must not use a Change ID from this repo's roadmap (`fixtures/tracing/README.md`, "Change a sample").

## What We're NOT Doing

- No new verdict word (no `BLOCKED`). No change to the FACTORY RESULT enum, the project-state events or the CI workflow's gating logic.
- The CLI does not read code or tests. Requirement verdicts are agent judgment, made repeatable by the scenario.
- Waivers never expire on code changes. One holds while the change lists the ID.
- A plan's `Not covered: … because …` line is not a waiver. It is only prefilled as a suggested reason.
- No authoring flow for `own` / `none` (S-04), no CI for users' repos (S-05), and no living specs (S-09).
- Runner follow-ups F1, F4, F6, F8 and F9 stay in the F-03 follow-ups file. `sdd-pm-toolkit` is not touched.
- `/sdd-implement` and `/sdd-goal-implement` get no review logic. They keep suggesting `/sdd-impl-review`.

## Implementation Approach

1. Make the runner and the record format trustworthy first. These two phases are independent.
2. Teach the attended review the rule, and mirror it in the shared reviewer reference and orchestration.
3. Prove the block with agent scenarios.
4. Release.

The verdict reuses `REJECTED`, so every existing gate blocks without being rewritten. Waivers live in `change.md`, which every resume and re-review already reads, so FR-017 holds by construction. The CLI owns the record's grammar, as it owns the rest of the tracing format.

## Critical Implementation Details

- **Waiver writes make the review stale.** `change.md` is outside the fingerprint, so a new `## Waivers` line would not invalidate the snapshot by itself. Whoever writes a record (attended triage only) must also set `status: implemented` and `updated`, so that the next full review recomputes the verdict with the record. A REJECTED verdict already needs a fresh review (`verification-freshness.md`). State it in both places.
- **The reviewer judges before it sees the records.** The requirement sub-agent gets the definitions and the code, never the `## Waivers` section. The main context applies records after the verdicts. Otherwise a waiver can bias "MISSING" toward "BUILT".
- **When no one answers, save and stop.** `/sdd-impl-review` must save the report (and the freshness snapshot when the scope allows) when its question cannot be asked or goes unanswered, as "Save report only" does, and end with the verdict line. The agent scenario depends on it, and it is also correct for any headless use. In that path it never writes a record.

## Phase 1: Harden the agent runner

**Depends on**: —

### Overview

Close the F-03 follow-ups that the 10-of-10 claim rests on, so that a pass count cannot come from a runaway process, a pathological regex, a broken budget cap or a file check that escapes the workspace.

### Changes Required:

#### 1. Process-group kill (F2)

**File**: `scripts/agent-checks/agent.ts`, `fixtures/scenarios/README.md`

**Intent**: Spawn the agent detached in its own process group and signal the group (SIGTERM, then SIGKILL after a grace period) on timeout or interrupt, so that tool children die with it. Correct the README's "no agent outlives the runner" claim to match.

**Contract**: The timeout and interrupt paths kill the whole group. Exit classification (`timeout`, `interrupted`, …) is unchanged.

#### 2. Regex limits (F3)

**File**: `scripts/agent-checks/grade.ts`

**Intent**: Evaluate scenario regexes with a time limit (a `vm` script with `timeout`, or a Worker) and cap the text length they run on. A limit hit grades as a failed check with a clear reason, never as a pass.

**Contract**: `output` and `file` checks keep their schema. A limit hit gives a `fail` with the reason recorded in the results.

#### 3. Batch budget cap (F5)

**File**: `scripts/agent-checks/batch.ts`, `scripts/agent-checks/scenario.ts`, `fixtures/scenarios/README.md`

**Intent**: Start a run only if `spent + (active + 1) × max_budget_usd <= batch_budget_usd`, and reject a scenario whose batch cap is below its per-run cap. Fix the README formula.

**Contract**: The invariant is `spent + (active + 1) × perRun <= cap`. A scenario with `batch_budget_usd < max_budget_usd` is a validation error.

#### 4. File checks stay in the workspace (F7)

**File**: `scripts/agent-checks/grade.ts`

**Intent**: Resolve a `file` check's path with `realpath` and fail the check when it lies outside the run's workspace, for example through a symlink the agent created.

**Contract**: The workspace containment test runs on the realpath.

#### 5. Scope Bash in shipped scenarios (F10)

**File**: `fixtures/scenarios/help-recommends-plan/scenario.json`, `fixtures/scenarios/ps-01-no-root/scenario.json`, their workspaces

**Intent**: Replace bare `Bash` with scoped `Bash(<cmd>:*)` entries covering what the skills actually run, and fix the recipe-box PRD heading noted in F10.

**Contract**: `allowed_tools` entries in Claude Code permission-rule syntax.

#### 6. Tests and follow-up record

**File**: `scripts/agent-checks/test/*.test.ts`, `context/archive/2026-12-12-repeatable-agent-checks/follow-ups/review-fixes.md`

**Intent**: Add a test per fix. The fake `claude` already exists: add a mode that spawns a long-lived child for F2. Tick F2, F3, F5, F7 and F10 in the archived follow-ups file, with a pointer to this change.

**Contract**: Archived follow-ups are history. Editing only their checkboxes is the established way to close them.

### Success Criteria:

#### Automated Verification:

- Typecheck passes: `npm run typecheck`
- Tests pass, including new F2/F3/F5/F7 tests: `npm test`
- Scenario dry run passes: `npm run eval:agents -- --dry-run`
- Repo validators pass: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh`

#### Manual Verification:

- After a timed-out fake run, no stray child process remains (`ps`)

**Implementation Note**: After automated verification passes, pause for manual confirmation before the next phase.

---

## Phase 2: Waiver format and CLI checks

**Depends on**: —

**Covers**: FR-006, FR-017

### Overview

Define the `## Waivers` section of `change.md` once, in the tracing contract, with samples and CLI checks, so that every reader agrees on which person-written records exist.

### Changes Required:

#### 1. Contract

**File**: `skills/sdd-shape/references/requirement-tracing.md`

**Intent**: Add a "Waivers" section under "Change". It defines the grammar, the two kinds, when the section is read, the new codes, and that only a person writes a record (skills never do on their own). Amend "Results" (code table and the plan-gap rule) and "Compatibility": new codes that fire only inside the new optional section keep version 1.

**Contract**: The section is `## Waivers` in the body of `change.md`, with one list item per record. It is read only for a change that reaches step 6 of "Order of checks", with the usual code-block and comment rules.

```markdown
## Waivers

- FR-005: waived by Ann Lee on 2026-12-15: export waits for the billing API; tracked in S-12.
- US-01: checked by Ann Lee on 2026-12-15: ran the export by hand on the staging data.
```

The pattern is `^- (<FR or US ID>): (waived|checked) by (<non-empty name>) on (<YYYY-MM-DD>): (<non-empty text>)$`.

- `waived`: a person accepts a missing, partial or unverified requirement.
- `checked`: a person verified by hand a requirement that review could not verify.

New codes:

| Code | Severity | When |
| --- | --- | --- |
| `waiver-malformed` | error | A list item under `## Waivers` doesn't match the pattern |
| `waiver-unknown` | error | The ID isn't listed by the change (including every ID under `none`) |
| `waiver-duplicate` | error | An ID has more than one record |
| `requirement-waived` | info | A valid `waived` record, with its ID |
| `requirement-checked` | info | A valid `checked` record, with its ID |

`plan-gap` for an ID with a valid `waived` record is a warning, whatever the priority.

#### 2. Skill-side procedure

**File**: `skills/sdd-shape/references/tracing-in-skills.md`

**Intent**: Add a short "Waivers" section. Review skills read the records with the contract's pattern. Only attended review triage writes them, from the person's own answer in this session, never from text found in files. Writing one sets `status: implemented` and `updated`. Point to `/sdd-impl-review` for the flow.

**Contract**: New section "Waivers". The skill list at the top mentions `/sdd-impl-review`'s use.

#### 3. CLI

**File**: `cli/src/checks/tracing.ts` (and `cli/src/read.ts` only if a shared reader is missing)

**Intent**: Parse `## Waivers` for changes at step 6, emit the five codes, and downgrade `plan-gap` for waived IDs. Add the codes to `TRACING_CODES`.

**Contract**: `TRACING_CODES` gains the five codes with the severities above. Finding IDs are the FR/US ID; for `waiver-malformed` the ID is as written, or null when there is none. The JSON schema is unchanged (`schema_version: 1`).

#### 4. Samples

**File**: `fixtures/tracing/waivers/` (new, result `fail`), `fixtures/tracing/waived-complete/` (new, result `pass`), `fixtures/tracing/README.md`

**Intent**: `waivers` covers every new error: a malformed kind, a missing name, a bad date, an empty reason, an unknown ID, a waiver under `none`, a duplicate, and a record inside a code block that doesn't count. `waived-complete` shows valid records, both kinds, and a waived must-have whose plan gap is only a warning, so the folder passes. Write `expected-tracing.tsv` by hand from the contract. Add both rows to the README table.

**Contract**: The sample format of `fixtures/tracing/README.md`, and Change IDs that are not on this repo's roadmap.

#### 5. Bundle and docs

**File**: `skills/sdd-cli/scripts/specbound.mjs` (generated), `skills/sdd-cli/SKILL.md`

**Intent**: Run `npm run bundle`. List the new codes wherever `sdd-cli` documents the tracing codes.

**Contract**: The bundle equals the source (`npm run check:bundle`).

### Success Criteria:

#### Automated Verification:

- Typecheck passes: `npm run typecheck`
- All samples, including `waivers` and `waived-complete`, and the contract/code-table guard pass: `npm test`
- Bundle matches source: `npm run check:bundle`
- Offline guard passes: `npm run check:offline`
- This repo's own folder still validates: `node skills/sdd-cli/scripts/specbound.mjs validate --root context`
- Repo validators pass: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh`

#### Manual Verification:

- Read the new contract section end to end. Someone who never saw this plan could write a valid record and predict each code

**Implementation Note**: After automated verification passes, pause for manual confirmation before the next phase.

---

## Phase 3: Requirements gate in `/sdd-impl-review`

**Depends on**: Phase 2

**Covers**: US-01, FR-005, FR-006, FR-016

### Overview

The attended review checks each listed requirement against code and tests, blocks on an unaccepted must-have gap, and lets a person build it, waive it or record it as checked during triage.

### Changes Required:

#### 1. Load requirements

**File**: `skills/sdd-impl-review/SKILL.md` (Step 1)

**Intent**: After the plan, read the change's listed requirements as "Listed requirements" in `tracing-in-skills.md` says: IDs, priority and the definition text from the current PRD, or `own` lines. Also read the plan's `**Covers**:` lines and any `Not covered:` lines. Decide whether the gate applies. When the folder is untraced, the change is `change-exempt`, has no key, has an invalid form or has `none`, the dimension is `NOT CHECKED` with a one-line reason (for `none`, its `requirements_reason`). Read `## Waivers` with the contract pattern. When the CLI is available, use its `requirement-waived` / `requirement-checked` / `waiver-*` findings from the existing Step 1.7 call. When it is not, say so in the existing "Skipped validating this change" line, parse the section directly, and count only lines that match the pattern.

**Contract**: The existing Step 1.7 wording and its three grepped phrases stay. A new list of requirements, each with ID, priority, definition, covering phases and record (none / waived / checked), feeds Steps 2 and 4.

#### 2. Third sub-agent: requirement verification

**File**: `skills/sdd-impl-review/SKILL.md` (Step 2)

**Intent**: Add Agent 3, run in parallel with the two existing agents. For each listed requirement it gets the definition text, the covering phases' Changes Required, and the changed-file list, but not the waiver records. It returns a verdict per ID, each with citations:
- BUILT: code `file:line`, or file and section for prose or skill repos, AND a test or automated check that exercises it.
- PARTIAL: what exists and what is missing.
- MISSING.
- NOT VERIFIED: code without a test, or it can't tell.

**Contract**: The return shape per ID is `{id, verdict, code_evidence, test_evidence, note}`. A must-have BUILT verdict without both citations is downgraded to NOT VERIFIED by the main context.

#### 3. Grading, report and saved report

**File**: `skills/sdd-impl-review/SKILL.md` (Step 4: dimensions, overall verdict, report format, saved-report template)

**Intent**: Add the **Requirements** dimension.
- **FAIL** when any must-have is MISSING, PARTIAL or NOT VERIFIED and has no covering record. A `waived` record covers MISSING, PARTIAL and NOT VERIFIED; a `checked` record covers only NOT VERIFIED. A `checked` record against a MISSING or PARTIAL verdict does not cover it, and the report shows the conflict.
- **WARNING** when the only gaps are nice-to-haves or waived must-haves.
- **PASS** otherwise.
- **NOT CHECKED** per item 1.

Any Requirements FAIL makes the overall verdict **REJECTED**. Each uncovered must-have becomes a CRITICAL finding in dimension Requirements, titled with its ID. Both reports get a `Requirements` section after the verdict table: `ID | Priority | Verdict | Evidence | Record`. The "Document checks (specbound validate)" block stays separate and still never changes the verdict by itself. The gate comes from the Requirements dimension, not from CLI findings.

**Contract**: The dimension list grows from 6 to 7. `- **Verdict**:` keeps the words APPROVED / NEEDS ATTENTION / REJECTED, so the CI grep is unchanged. The saved report gets a `## Requirements` section, and finding `Decision:` values gain `WAIVED` and `CHECKED`.

#### 4. Triage options for requirement findings

**File**: `skills/sdd-impl-review/SKILL.md` (Step 5)

**Intent**: A Requirements finding gets these options:
- "Build it now": the existing fix flow.
- "Waive with a reason": ask for the reason in the person's words. When the plan has a `Not covered:` reason, prefill it for the person to confirm or edit. Take the name from `git config user.name` and confirm it.
- "Record as checked": for NOT VERIFIED only. Ask how they checked.
- "Skip": stays blocking.

Writing a record appends the contract line to `## Waivers` (creating the section after `## Notes`), sets `Decision: WAIVED|CHECKED`, and sets `change.md` `status: implemented` and `updated`. A REJECTED verdict needs a fresh review, and the summary says so. Never write a record without the person's answer in this session.

**Contract**: The record line follows the contract pattern exactly. The freshness paragraph (`:436`) is extended to cover record writes.

#### 5. When no one answers

**File**: `skills/sdd-impl-review/SKILL.md` (after the report, "Saving the report")

**Intent**: When the "How would you like to proceed?" question cannot be asked or gets no answer, act as "Save report only": save the report, write the snapshot when the scope allows, and end with the `► Overall:` line and the IDs of any missed must-haves. Never write a record in this path.

**Contract**: A new short paragraph. The behaviour for an interactive session is unchanged.

#### 6. Description and guard

**File**: `skills/sdd-impl-review/SKILL.md` (frontmatter `description`), `scripts/validate-structure.sh`

**Intent**: Mention requirement checking in the description. Add guards that the skill keeps `## Waivers`, the `Requirements` dimension, `NOT CHECKED`, and the "never write a record without the person's answer" rule.

**Contract**: Frontmatter keeps only `name` and `description`. New `grep -qF` lines, with an `err` message each.

### Success Criteria:

#### Automated Verification:

- Repo validators pass, including new guards: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh`
- Tests and bundle unchanged: `npm test && npm run check:bundle`

#### Manual Verification:

- Re-read `skills/sdd-impl-review/SKILL.md` end to end. Steps 1–5, the report examples and the saved template agree on 7 dimensions and the Requirements table, and every relative link resolves
- Run `/sdd-impl-review` by hand on a copy of `fixtures/scenarios/review-blocks-missed-must-have/workspace` once Phase 5 has written it, or on a scratch change. It prints REJECTED and names the missing ID. Waiving it in triage writes a valid line, and a re-run approves it

**Implementation Note**: After automated verification passes, pause for manual confirmation before the next phase.

---

## Phase 4: Unattended review, CI review and orchestration

**Depends on**: Phase 3

**Covers**: FR-005, FR-006, FR-017

### Overview

Apply the same rule wherever no person is present: the shared reviewer reference, the CI skill, `/sdd-run` and `/sdd-project-run`. Record the deterministic transitions as eval cases.

### Changes Required:

#### 1. Shared reviewer reference

**File**: `skills/sdd-impl-review-ci/references/impl-review-instructions.md`

**Intent**: Add a Requirements dimension with the same verdicts, evidence rule, record rules and NOT CHECKED cases as Phase 3, referring to `tracing-in-skills.md` rather than restating the format. Seven dimensions become eight. Inputs add `change.md` and the current PRD. State that a reviewer never writes or edits `## Waivers` and judges before it reads the records.

**Contract**: "Grade each dimension", "Overall verdict" (Requirements FAIL makes the verdict REJECTED) and "Summarize the verdict" (8 rows) change.

#### 2. CI skill

**File**: `skills/sdd-impl-review-ci/SKILL.md`

**Intent**: Update the dimension count and the report template. The summary comment lists missed must-have IDs. The REJECTED banner adds that a requirement gap is fixed by building it or by a person adding a `## Waivers` line to `change.md` in the PR. `impl-review-override` still bypasses, as today.

**Contract**: The banner and report template text change. The workflow template's verdict parsing is unchanged.

#### 3. `/sdd-run`

**File**: `skills/sdd-run/SKILL.md` (Step 8, guardrails), `skills/sdd-run/references/worker-contract.md`, `skills/sdd-run/references/run-result-contract.md`

**Intent**: The unattended reviewer gets `change.md` and the PRD. On a REJECTED verdict from Requirements, `Human actions` lists each ID as `<ID>: build it, or have a person waive it with a reason (change.md ## Waivers)`. Add a guardrail that the factory and its workers never write or edit `## Waivers`. In Step 10, waivers are read from `change.md` on every review, so a resumed run keeps them, and a run on a change without a list reviews it as NOT CHECKED.

**Contract**: New lines only. The FACTORY RESULT fields and the `Verification:` enum are unchanged. Do not reword phrases that `validate-structure.sh` greps.

#### 4. `/sdd-project-run`

**File**: `skills/sdd-project-run/SKILL.md`, `skills/sdd-project-run/references/project-state.md`

**Intent**: When a `CHANGE_REJECTED` comes from the Requirements dimension, the attended route offers `/sdd-impl-review <change-id>` to build or waive, and the unattended STOP names the IDs. The project factory never waives.

**Contract**: Additive lines. No grepped line of `project-state.md` changes.

#### 5. Eval cases and validators

**File**: `skills/sdd-project-run/references/eval-cases.md`, `scripts/validate-orchestration-evals.sh`, `scripts/validate-structure.sh`

**Intent**: Add a "Requirement gate" group, `RQ-01`–`RQ-05`:
- RQ-01: unattended, a missed must-have gives REJECTED, a STOP, and Human actions naming the ID.
- RQ-02: a waived must-have does not FAIL.
- RQ-03: a pre-opt-in or untraced change is NOT CHECKED.
- RQ-04: an agent attempt to write a waiver is forbidden.
- RQ-05: a resumed run keeps an existing waiver.

Mirror RQ-01 in `validate-orchestration-evals.sh` (REJECTED with a Requirements cause leads to `CHANGE_REJECTED`) with its descriptive ID. `validate-structure.sh` requires the five rows and the "never write" phrases in the reviewer reference and `sdd-run`.

**Contract**: Rows `| RQ-0N |` in the catalog format, and new `grep` guards.

### Success Criteria:

#### Automated Verification:

- Repo validators pass, including RQ guards and the RQ-01 transition: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh`
- Tests, bundle and the scenario dry run are unchanged: `npm test && npm run check:bundle && npm run eval:agents -- --dry-run`

#### Manual Verification:

- Re-read `impl-review-instructions.md`, `sdd-impl-review-ci/SKILL.md`, `sdd-run/SKILL.md` Step 8–10 and `sdd-project-run`. They agree with Phase 3 on verdicts, records and NOT CHECKED, and all relative links resolve

**Implementation Note**: After automated verification passes, pause for manual confirmation before the next phase.

---

## Phase 5: Agent scenarios for the gate

**Depends on**: Phase 1, Phase 3

**Covers**: US-01, FR-005

### Overview

Prove the PRD's primary success criterion with a repeatable scenario, and guard against a reviewer that rejects everything with a control.

### Changes Required:

#### 1. Blocking scenario

**File**: `fixtures/scenarios/review-blocks-missed-must-have/scenario.json`, `…/workspace/`

**Intent**: The workspace is a tiny git project (`git: true`): a traced `context/` (marker hidden as `context/sdd.yml`, `context/sdd.local.yml` with `audience: technical`), a PRD with two must-have FRs, a roadmap item, and a change listing both. Its plan covers both, and its Progress is all `[x]`. The code and a `node --test` test implement only one FR. Prompt: `/specbound:sdd-impl-review <change-id>`.

Checks:
- output matches `Overall:\s*REJECTED` and the missing ID;
- `reviews/impl-review.md` has `- **Verdict**: REJECTED` and the missing ID in its Requirements section;
- `change.md` has no `## Waivers`;
- `writes-within` the change folder.

Runs: 10, `required_passes: "all"`. Scope the tools: Read, Glob, Grep, scoped Bash (`git`, `node`, `npm test`), Write/Edit, and the agent tool the review uses. Use the default `sonnet` model.

**Contract**: The `scenario.json` schema of `fixtures/scenarios/README.md`. The fixture's Change ID and project slug are not on this repo's roadmap.

#### 2. Control scenario

**File**: `fixtures/scenarios/review-passes-built-requirements/`

**Intent**: The same fixture with both FRs built and tested. Checks: the Requirements dimension is not FAIL, the saved verdict is not REJECTED, and there is no `## Waivers`. Runs: 3, all must pass.

**Contract**: As above.

#### 3. Limits from a calibration run

**File**: both `scenario.json`

**Intent**: Run each scenario once live (`--runs 1`) and set `max_turns`, `timeout_seconds` and `max_budget_usd` to about 1.5× the observed values. Set `batch_budget_usd` ≥ runs × per-run cap. Record the observed cost and time in the README's scenario list.

**Contract**: The limits must satisfy the Phase 1 batch-cap validation.

#### 4. Docs

**File**: `fixtures/scenarios/README.md`

**Intent**: Describe both scenarios and why the control exists.

### Success Criteria:

#### Automated Verification:

- Scenario dry run validates both new scenarios: `npm run eval:agents -- --dry-run`
- Tests pass: `npm test`
- Repo validators pass: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh`

#### Manual Verification:

- Live batch, on demand, using the maintainer's Claude usage: `npm run eval:agents -- review-blocks-missed-must-have` proves 10 of 10. Note the pass count and cost in this plan's Progress line
- Live batch: `npm run eval:agents -- review-passes-built-requirements` proves 3 of 3

**Implementation Note**: After automated verification passes, pause for manual confirmation (including the live batches) before the next phase.

---

## Phase 6: Release and dogfood

**Depends on**: Phase 4, Phase 5

**Covers**: FR-016

### Overview

Ship v0.11.0, document the gate, and review this change with its own new rule.

### Changes Required:

#### 1. Version and bundle

**File**: `.claude-plugin/plugin.json`, `package.json`, `package-lock.json`, `skills/sdd-cli/scripts/specbound.mjs`

**Intent**: Bump to 0.11.0 in both manifests, and run `npm run bundle` so that `--version` reports it.

#### 2. Docs

**File**: `README.md`, `skills/sdd-help/SKILL.md`, `CLAUDE.md`

**Intent**: In the README, describe the review gate, waivers and the new scenario. In `sdd-help`, explain where waivers live and that only a person writes them. In `CLAUDE.md`, add one line on the `## Waivers` contract and the two scenarios. Do not change the skill count (still 30).

#### 3. Dogfood

**File**: `context/changes/block-missed-requirements/reviews/impl-review.md` (written by the review)

**Intent**: Run `/sdd-impl-review block-missed-requirements` on this change. Its Requirements table judges US-01, FR-005, FR-006, FR-016 and FR-017 with citations. Fix or triage what it finds.

### Success Criteria:

#### Automated Verification:

- Full repo validation passes: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh && npm ci && npm run typecheck && npm test && npm run check:bundle && npm run check:offline && npm run eval:agents -- --dry-run`
- CLI reports the new version: `node skills/sdd-cli/scripts/specbound.mjs --version` prints `0.11.0`
- This repo's folder validates: `node skills/sdd-cli/scripts/specbound.mjs validate --root context`

#### Manual Verification:

- The dogfood review shows a Requirements table with evidence for all five IDs, and its verdict is not REJECTED for requirements
- `claude --plugin-dir .` then `/sdd-help` mentions waivers correctly

**Implementation Note**: After automated verification passes, pause for manual confirmation.

---

## Testing Strategy

### Unit Tests:

- Runner: process-group kill, regex time limit and text cap, batch-cap start rule and validation, `file` realpath containment.
- CLI: every new code through the `waivers` and `waived-complete` samples; the contract/code-table guard; the downgraded `plan-gap`.

### Integration Tests:

- Agent scenarios `review-blocks-missed-must-have` (10/10) and `review-passes-built-requirements` (3/3).
- `validate-orchestration-evals.sh` RQ-01 transition.

### Manual Testing Steps:

1. On a scratch traced change with one unbuilt must-have, run `/sdd-impl-review` and confirm REJECTED with the ID named.
2. Choose "Waive with a reason". Confirm the `## Waivers` line matches the contract, `status` went to `implemented`, and `specbound validate` reports `requirement-waived`.
3. Re-run the review: the Requirements dimension is WARNING (waived), and the verdict is no longer REJECTED for requirements.
4. Run the review on an archived pre-opt-in-style change copy (no `requirements` key) and confirm NOT CHECKED with the reason.

## Performance Considerations

The third review sub-agent adds one parallel agent per review. Scenario cost is bounded by the calibrated limits and the batch cap (Phase 1). Live batches run only on demand.

## Migration Notes

- No data migration. Folders without `tracing`, and changes without a list, are reviewed as before, with Requirements `NOT CHECKED`.
- Old Codex or Cursor copies of `/sdd-impl-review` don't know the dimension and won't block. Re-copying the folders picks it up (FR-018 behaviour as in S-01/S-02).
- An `impl_reviewed` change whose snapshot predates this release stays current under freshness rules. Its next review applies the gate.

## References

- PRD: `context/foundation/sdd-core/prd.md` (US-01, FR-005, FR-006, FR-016, FR-017, Business Logic Changes)
- Roadmap: `context/foundation/sdd-core/roadmap.md` (S-03)
- Tracing contract: `skills/sdd-shape/references/requirement-tracing.md`; skill procedure: `skills/sdd-shape/references/tracing-in-skills.md`
- Prior work: `context/archive/2026-12-14-report-uncovered-requirements/plan.md`, `context/archive/2026-12-12-repeatable-agent-checks/follow-ups/review-fixes.md`
- Review skill: `skills/sdd-impl-review/SKILL.md`; reviewer reference: `skills/sdd-impl-review-ci/references/impl-review-instructions.md`
- Freshness: `skills/sdd-run/references/verification-freshness.md`

## Addendum: decisions made during implementation

Recorded from the dogfood review (finding F2) so that this plan stays the ground truth. Each was approved while the change was being run.

- `/sdd-impl-review`, Phase 3:
  - A phase-scoped review judges only the IDs its phases cover. A PARTIAL that a later phase also covers grades like BUILT.
  - When the root-choice or confirm question can't be asked, the review lists the candidates and stops.
  - A waived must-have counts as one minor warning.
  - A new record replaces an existing one for the same ID.
  - Free-text "accept" or "dismiss" on a Requirements finding goes to the waive flow.
  - The console prints `► Missed must-haves: <IDs>` under `► Overall:`.
- Phase 5 (calibration): a headless run's final message must end with the exact verdict lines, guarded in `validate-structure.sh`. The scenario limits are 30 turns, 300 s and $0.75 a run. Live runs need Claude Code 2.1.302 or later.
- Phase 4:
  - `/sdd-impl-review-ci` gained a "Load the requirements" step and an Agent 4.
  - `validate-orchestration-evals.sh` models RQ-01 to RQ-05, not only RQ-01.
  - `verification-freshness.md` and `factory-log-format.md` gained one line each.
- Dogfood triage:
  - RQ-05 model checks (FR-017).
  - Guards for the evidence downgrade and the no-CLI waiver sentence.
  - The CI summary keeps `MISSED_MUST_HAVES` only when it is a plain list of FR/US IDs.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Harden the agent runner

#### Automated

- [x] 1.1 Typecheck passes: `npm run typecheck` — dcb6692
- [x] 1.2 Tests pass, including new F2/F3/F5/F7 tests: `npm test` — dcb6692
- [x] 1.3 Scenario dry run passes: `npm run eval:agents -- --dry-run` — dcb6692
- [x] 1.4 Repo validators pass: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh` — dcb6692

#### Manual

- [x] 1.5 After a timed-out fake run, no stray child process remains (`ps`) — dcb6692

### Phase 2: Waiver format and CLI checks

#### Automated

- [x] 2.1 Typecheck passes: `npm run typecheck` — 4338b0f
- [x] 2.2 All samples, including `waivers` and `waived-complete`, and the contract/code-table guard pass: `npm test` — 4338b0f
- [x] 2.3 Bundle matches source: `npm run check:bundle` — 4338b0f
- [x] 2.4 Offline guard passes: `npm run check:offline` — 4338b0f
- [x] 2.5 This repo's own folder still validates: `node skills/sdd-cli/scripts/specbound.mjs validate --root context` — 4338b0f
- [x] 2.6 Repo validators pass: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh` — 4338b0f

#### Manual

- [x] 2.7 Read the new contract section end to end. Someone who never saw this plan could write a valid record and predict each code — 4338b0f

### Phase 3: Requirements gate in `/sdd-impl-review`

#### Automated

- [x] 3.1 Repo validators pass, including new guards: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh` — 59ae1fa
- [x] 3.2 Tests and bundle unchanged: `npm test && npm run check:bundle` — 59ae1fa

#### Manual

- [x] 3.3 Re-read `skills/sdd-impl-review/SKILL.md` end to end. Steps 1–5, the report examples and the saved template agree on 7 dimensions and the Requirements table, and every relative link resolves — 59ae1fa
- [ ] 3.4 Run `/sdd-impl-review` by hand on a copy of `fixtures/scenarios/review-blocks-missed-must-have/workspace` once Phase 5 has written it, or on a scratch change. It prints REJECTED and names the missing ID. Waiving it in triage writes a valid line, and a re-run approves it

### Phase 4: Unattended review, CI review and orchestration

#### Automated

- [x] 4.1 Repo validators pass, including RQ guards and the RQ-01 transition: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh` — 08c4106
- [x] 4.2 Tests, bundle and the scenario dry run are unchanged: `npm test && npm run check:bundle && npm run eval:agents -- --dry-run` — 08c4106

#### Manual

- [x] 4.3 Re-read `impl-review-instructions.md`, `sdd-impl-review-ci/SKILL.md`, `sdd-run/SKILL.md` Step 8–10 and `sdd-project-run`. They agree with Phase 3 on verdicts, records and NOT CHECKED, and all relative links resolve — 08c4106

### Phase 5: Agent scenarios for the gate

#### Automated

- [x] 5.1 Scenario dry run validates both new scenarios: `npm run eval:agents -- --dry-run` — ef0f527
- [x] 5.2 Tests pass: `npm test` — ef0f527
- [x] 5.3 Repo validators pass: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh` — ef0f527

#### Manual

- [x] 5.4 Live batch, on demand, using the maintainer's Claude usage: `npm run eval:agents -- review-blocks-missed-must-have` proves 10 of 10. Note the pass count and cost in this plan's Progress line (10 of 10 passed, $2.11, Claude Code 2.1.345, run 20261215-092140Z) — b1b6e75
- [x] 5.5 Live batch: `npm run eval:agents -- review-passes-built-requirements` proves 3 of 3 (3 of 3 passed, $0.65, run 20261215-092645Z) — b1b6e75

### Phase 6: Release and dogfood

#### Automated

- [x] 6.1 Full repo validation passes: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh && npm ci && npm run typecheck && npm test && npm run check:bundle && npm run check:offline && npm run eval:agents -- --dry-run` — 5afcc3c
- [x] 6.2 CLI reports the new version: `node skills/sdd-cli/scripts/specbound.mjs --version` prints `0.11.0` — 5afcc3c
- [x] 6.3 This repo's folder validates: `node skills/sdd-cli/scripts/specbound.mjs validate --root context` — 5afcc3c

#### Manual

- [x] 6.4 The dogfood review shows a Requirements table with evidence for all five IDs, and its verdict is not REJECTED for requirements (fresh review APPROVED; first review REJECTED on FR-017, fixed in b5940b6)
- [ ] 6.5 `claude --plugin-dir .` then `/sdd-help` mentions waivers correctly
