# Trace Requirements to Plan Implementation Plan

## Overview

Teach the skills to write the tracing format that F-01 defined. A `context/` folder opts in with `/sdd-init --tracing`. A new change copies the FR and US IDs of its roadmap item into `change.md`. `/sdd-plan` names the requirements each phase covers and shows coverage in the plan brief, and `/sdd-plan-review` reports gaps. Every skill agrees on which PRD file is current. Finally this repo opts in to its own feature.

This is roadmap item S-01 (FR-002, FR-004, FR-015, FR-018). Folders that don't opt in see no change in behaviour.

## Current State Analysis

- The format is defined in `skills/sdd-shape/references/requirement-tracing.md`, but its Status line says no skill writes it yet (`:7-8`). No skill writes `tracing`, `tracing_since`, `project_slug`, `requirements` or `**Covers**:`.
- Four skills create `change.md`: `/sdd-new` owns the template (`skills/sdd-new/SKILL.md:88-104`), and `/sdd-plan` (`:425`), `/sdd-research` (`:111`) and `/sdd-frame` (`:187`) say they mirror it. None reads a roadmap or PRD.
- Only the Change ID travels down the chain: `/sdd-project-run` → `/sdd-run <change-id>` → `/sdd-new <change-id>` → `/sdd-plan <change-id>`. The roadmap item has to be found from the Change ID. `/sdd-archive` does such a lookup (`skills/sdd-archive/SKILL.md:166-180`), but it assumes one roadmap and one row, while the format allows several.
- No skill follows the format's rule for the current PRD (highest-numbered `prd-vN.md`, else `prd.md`, version from the file name):
  - `/sdd-roadmap` globs only `foundation/*/prd.md` (`:60`, `:97-108`) and copies `prd_version` from the PRD frontmatter (`:460`).
  - `/sdd-prd` checks only `prd.md` before saving and offers to overwrite it even when a newer `prd-vN.md` exists (`:336-351`).
  - `/sdd-help` (`:240-271`), `project-state.md` (`:14-26`) and `/sdd-archive-project` (`:49`, `:105`, `:136`) find projects by `prd.md` only, so a project with only `prd-vN.md` is invisible.
  - `prd-schema.md` says the frontmatter `version` lets tooling "sort by recency" (`:60`), which contradicts the format.
- `/sdd-roadmap`'s must-have checks (`:150`, `:617`) differ from the format: they accept a lower-case `priority:` key and miss `Priority: Must-have`, text after the value, and an FR with no priority (F-01 follow-up F4).
- `/sdd-init` takes only `[target-dir]` (`:10`). Its Step 2.5 already backfills a missing `layout:` key in an existing `.sdd.yml` without touching other keys (`:96-101`), and says it writes only `layout:` (`:83`, `:166`).
- Hand-copied Codex and Cursor skill folders leave unknown frontmatter keys and the `**Covers**:` line alone (they read keys by name and edit single fields). An old copy's `/sdd-new` writes no list, which the format already accepts (`requirement-tracing.md:39-40`).

## Desired End State

- `/sdd-init --tracing` opts a folder in with `tracing: 1` and today's `tracing_since`, never overwrites an existing value, and warns that Codex and Cursor copies must be re-copied first.
- In a traced folder, every skill that creates a change writes `project_slug` and the roadmap item's FR and US IDs into `change.md` without asking anything new. A roadmap item with no FR or US gets `requirements: none` with a factual reason. A change on no roadmap gets no list and one line that says so.
- `/sdd-plan` adds a missing list, shows and asks about a list that differs from the roadmap, writes a `**Covers**:` line per phase, adds a coverage table to `plan-brief.md`, and asks once when a must-have is left uncovered.
- `/sdd-plan-review` reports a listed requirement that no phase covers.
- Every skill that looks for a PRD uses the current PRD as defined in `prd-schema.md`.
- This repo's `context/` is opted in, this change carries its list, and `python3 scripts/validate-tracing-samples.py context` reports `pass`.
- Plugin version 0.9.0.

### Key Discoveries:

- The tracing checker pins 33 sentences of `requirement-tracing.md` word for word (`scripts/validate-tracing-samples.py:80-113`, `check_sentences` at `:626-629`), including "The `prd-vN.md` with the highest number, or `prd.md` when there is none." The Status line, the opt-in example and the `**Covers**` example are not pinned.
- The checker reads a `**Covers**:` line only at column 0, between a `## Phase N: ` heading and the phase's first `###` heading, outside code fences and comments (`:564-574`). A `requirements` list must be one line, and one entry that isn't an FR or US ID makes the whole form invalid (`:133-159`), so NFRs and section names from a roadmap row must be dropped.
- In a per-app folder the marker is `R/.sdd.yml`, one level above `CONTEXT_ROOT` (`context-resolution.md:37-44`).
- `plan.md` and `change.md` are outside the verification fingerprint (`skills/sdd-run/references/verification-freshness.md:35`), so adding `**Covers**:` lines or a list to a reviewed change doesn't make its review stale.
- A version bump touches `plugin.json` and `package.json` together and needs `npm run bundle`, because the bundle carries the version string (`scripts/validate-structure.sh` §15).
- The unmerged F-03 branch (`feat/repeatable-agent-checks`) edits `validate-structure.sh` §14, adds a §17, and edits `CLAUDE.md`, `README.md` and `eval-cases.md`. Whichever merges second resolves small conflicts.

## What We're NOT Doing

- No `requirements: own` flow and no way to state "no behaviour" for a change outside a roadmap (S-04). Such a change gets no list and the skill says so.
- No CLI command and no check of users' folders (S-02). The CLI stays read-only.
- No waivers and no review of code against requirements (S-03). A must-have left uncovered stays a gap that a later check reports.
- No fix for the skills whose default PRD path has no `<slug>` folder (`/sdd-tech-stack-selector`, `/sdd-stack-assess`, `/sdd-health-check`, `/sdd-test-plan`). That bug predates tracing.
- No minimum-version gate for old Codex or Cursor copies; a printed warning only.
- No change to how `/sdd-project-run` selects items or to the profile block it passes down.
- No edits to the sibling `sdd-pm-toolkit` repo.
- No agent scenario for the new behaviour; F-03 is not merged.

## Implementation Approach

Fix the PRD rule first, because tracing reads only the current PRD and a wrong PRD produces wrong lists. Then add the opt-in, then the change fields, then the plan coverage, each building on the one before. Put the procedure skills follow in one new shared reference, `skills/sdd-shape/references/tracing-in-skills.md`, so the four skills that create changes and the two that plan stay identical, and keep `requirement-tracing.md` as the format. Every new behaviour runs only in a traced folder, so untraced folders keep today's flow. Questions are added only where the PRD guardrail allows them: a missed must-have, a list that no longer matches the roadmap, or a Change ID in several roadmaps.

## Critical Implementation Details

- **Pinned wording.** Never reword a sentence listed in `KEY_SENTENCES` of `scripts/validate-tracing-samples.py`. Add new sentences next to them instead. When the contract gains a rule, add the sentence to `KEY_SENTENCES` and a sample in the same phase (`CLAUDE.md`, "keep these in sync", item 5), and write expected results by hand from the contract.
- **Numeric sort.** Every skill that picks the newest `prd-vN.md` must compare N as a number, so `prd-v10.md` is newer than `prd-v9.md`. Say so explicitly; `ls | tail -1` gets it wrong.
- **Never overwrite in `/sdd-init`.** An existing `tracing` or `tracing_since` key, valid or not, is reported and left as it is.

## Phase 1: Use the current PRD everywhere

### Overview

Define the current PRD once and make every skill that finds or writes a PRD follow it.

### Changes Required:

#### 1. PRD schema

**File**: `skills/sdd-shape/references/prd-schema.md`

**Intent**: Make this the shared definition of the current PRD that skills link to, and stop telling tooling to trust the frontmatter `version`.

**Contract**: A new short section under `# Output paths` defines the current PRD in the same terms as `requirement-tracing.md` (highest `prd-vN.md` with N compared as a number, else `prd.md`; version from the file name; `prd.md` is version 1) and says a project is a `foundation/<slug>/` holding `prd.md` or any `prd-vN.md`. The `version` field text (`:42`, `:60`) says the frontmatter mirrors the file name, which decides. The line "Downstream skills that consume `prd.md`" (`:23`) says they consume the current PRD.

#### 2. PRD writer

**File**: `skills/sdd-prd/SKILL.md`

**Intent**: Never write a PRD that tracing would ignore, and stop new notes from being read as definitions.

**Contract**: Step 4 checks for any PRD in the folder, not only `prd.md`. When one exists, the options are a versioned save (next N, recommended), overwriting the current PRD file in place with its version kept, or abort; "Overwrite prd.md" is offered only when `prd.md` is the current PRD. The PRD template guidance says a note must not start with an FR or US ID (with a colon it defines the ID; otherwise a list item is reported as malformed), with the examples `- Not in the MVP: FR-003.` and `- Dropped: FR-009.` (F-01 follow-up F1).

#### 3. Roadmap writer

**File**: `skills/sdd-roadmap/SKILL.md`

**Intent**: Build the roadmap from the current PRD and judge must-haves the way tracing does.

**Contract**:
- Without an argument, find projects that hold `prd.md` or any `prd-vN.md` and use each one's current PRD. The legacy glob changes the same way.
- With a path argument that is not its folder's current PRD, name the current one and ask which to use. This asks only in that case.
- Root and slug come from the folder, not from a `…/prd.md` path; the header template says "Derived from `<current PRD path>` (v<N>)".
- `prd_version` is the number from the current PRD's file name (`:460`).
- The readiness check (`:150`) and self-review check 4 (`:617`) use the must-have definition in `requirement-tracing.md` ("Projects, PRDs and roadmaps"), by link, instead of their own regexes (F-01 follow-up F4).
- Keep the pinned phrase "`/sdd-archive` sets it to `done`".

#### 4. Project finders

**Files**: `skills/sdd-help/SKILL.md`, `skills/sdd-project-run/references/project-state.md`, `skills/sdd-archive-project/SKILL.md`

**Intent**: Stop missing projects that only have a versioned PRD.

**Contract**:
- `/sdd-help`'s status scan and next-move ladder (`:240-271`) find projects by any PRD and read the current one.
- In `project-state.md`, "`prd.md` exists" in the stage table (`:14-18`), the presence rule (`:24`) and the stack signal (`:26`) refer to the current PRD, linked to `prd-schema.md`.
- `/sdd-archive-project` accepts a folder holding any PRD (`:49`) and reads the current PRD for its open-items warning (`:105`) and `created` fallback (`:136`).

#### 5. Eval case

**File**: `skills/sdd-project-run/references/eval-cases.md`

**Intent**: Record the stage rule for a project whose only PRD is versioned.

**Contract**: A new row `PS-10`: a project with only `prd-v2.md`, a stack signal and no roadmap, run with `/sdd-project-run --status`, gives stage `stack-informed` and routes to `/sdd-roadmap`, which uses `prd-v2.md`. Not added to `validate-orchestration-evals.sh`, because stage detection is not modelled there.

### Success Criteria:

#### Automated Verification:

- Structure checks pass: `bash scripts/validate-structure.sh`
- Orchestration checks pass: `bash scripts/validate-orchestration-evals.sh`
- Tracing samples still pass: `python3 scripts/validate-tracing-samples.py`
- No skill finds projects by `prd.md` alone: `! grep -rnF 'foundation/*/prd.md' skills`
- The roadmap no longer copies the version from the frontmatter, and the schema no longer says to sort by it: `! grep -qF 'int from PRD frontmatter' skills/sdd-roadmap/SKILL.md && ! grep -qF 'sort by recency' skills/sdd-shape/references/prd-schema.md`

#### Manual Verification:

- Following the new `/sdd-roadmap` text by hand on the `search` project of the `two-projects` sample picks `prd-v10.md` and writes `prd_version: 10`
- The maintainer reads each edited skill end to end and finds no remaining place that assumes `prd.md` is the PRD

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 2: Opt in with /sdd-init --tracing

**Covers**: FR-015, FR-018

### Overview

Add the opt-in, update the contract now that skills write the format, and tell people about old copies.

### Changes Required:

#### 1. Init skill

**File**: `skills/sdd-init/SKILL.md`

**Intent**: Give folders a safe opt-in that writes the date itself, so nobody types a wrong or future `tracing_since`.

**Contract**:
- Arguments become `/sdd-init [target-dir] [--tracing]`. Without the flag the skill behaves exactly as today.
- With the flag, after the normal steps, add `tracing: 1` and `tracing_since: <today>` (`date +%Y-%m-%d`) to `ROOT/.sdd.yml`, following the per-key backfill pattern of Step 2.5. A per-app root gets the keys without a `layout` key.
- An existing `tracing` or `tracing_since` key is never changed: a valid opt-in prints `present`; anything else is reported with the contract's meaning and left alone.
- The summary prints the opt-in date, says changes created on or before it are exempt, and prints one warning: re-copy every `sdd-*` folder into Codex or Cursor first, because older copies don't write requirement lists.
- The "only key this skill writes" wording (`:83`, `:166`) says it also writes the tracing keys when asked with `--tracing`.

#### 2. Tracing contract

**File**: `skills/sdd-shape/references/requirement-tracing.md`

**Intent**: Say that skills now write the format, and close F-01 follow-ups F1 and F2.

**Contract**:
- The Status line says skills write these fields from version 0.9.0, no command checks them yet, and a folder opts in with `/sdd-init --tracing`, not by hand. (Phase 3 adds the link to `tracing-in-skills.md`, once that file exists.)
- In "Projects, PRDs and roadmaps", a new sentence says a note in a PRD must not start with an ID: with a colon the line defines the ID, and a list item that starts with the ID in any other way is reported as `id-malformed` when the ID has no definition.
- In "Plan", a new sentence says only a line that starts with exactly `**Covers**:` counts, so `**Covers:**` covers nothing.
- No pinned sentence changes.

#### 3. Checker and sample

**Files**: `scripts/validate-tracing-samples.py`, `fixtures/tracing/covers-typo/**`, `fixtures/tracing/README.md`

**Intent**: Pin the two new sentences and prove the typo case.

**Contract**:
- The two new sentences are added to `KEY_SENTENCES`. No rule changes in the checker.
- New sample `covers-typo`: an opted-in flat folder with one traced project, a roadmap item whose PRD refs hold one must-have FR, and a change that lists it, whose plan writes `**Covers:** FR-…`.
- Its `expected-tracing.tsv` (written by hand) has result `fail` and a `plan-gap` error for that FR on the change's `plan.md`, plus whatever info findings the contract gives.
- A row in the README's sample table. Change IDs avoid this repo's roadmap.

#### 4. User docs

**Files**: `README.md`, `skills/sdd-help/SKILL.md`

**Intent**: Make the opt-in discoverable and the Codex/Cursor caveat visible.

**Contract**: The README's `sdd-init` table row and `/sdd-help`'s `sdd-init` entry mention `--tracing`. The README's Cursor and Codex install sections say to re-copy all `sdd-*` folders after an upgrade and before opting a folder in.

### Success Criteria:

#### Automated Verification:

- Tracing samples pass, including `covers-typo`: `python3 scripts/validate-tracing-samples.py`
- Structure checks pass: `bash scripts/validate-structure.sh`
- Orchestration checks pass: `bash scripts/validate-orchestration-evals.sh`
- The contract no longer says it is a format only, and `/sdd-init` documents the flag: `! grep -qF 'format only' skills/sdd-shape/references/requirement-tracing.md && grep -qF -- '--tracing' skills/sdd-init/SKILL.md`

#### Manual Verification:

- In temporary copies of the `old-flat` and `old-per-app` samples (marker renamed), `/sdd-init --tracing` (run with `claude --plugin-dir .`) adds the two keys with today's date, adds no `layout` key to the per-app copy, prints the Codex/Cursor warning, and changes nothing on a second run
- In a copy whose `.sdd.yml` holds `tracing: yes`, `/sdd-init --tracing` reports the bad value and leaves the file unchanged

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 3: Carry requirement IDs into the change

**Covers**: FR-002

### Overview

Write the shared procedure and make every skill that creates a change follow it.

### Changes Required:

#### 1. Shared procedure

**File**: `skills/sdd-shape/references/tracing-in-skills.md`

**Intent**: One place that says how a skill decides a folder is traced, finds a change's roadmap item and writes the fields, so all writers agree. It links `requirement-tracing.md` for every format rule instead of repeating it.

**Contract**: Sections, in this order (Phase 4 adds the plan sections):
- **Is the folder traced.** Read the marker: `$CONTEXT_ROOT/.sdd.yml` for a flat root, the root's `.sdd.yml` one level up for a per-app root. Write fields only for `tracing: 1` with a valid `tracing_since`. A missing key means do nothing new. A newer version, or an invalid opt-in, means write nothing and say so in one line.
- **Find the roadmap item.** Look in every traced project (current PRD per `prd-schema.md`, with an FR line; never `foundation/archive/`). Read the first table under `## At a glance` of its `roadmap.md` with the contract's column and cell rules, and match the `Change ID` cell exactly. Rows of one project with the same Change ID are combined. When several projects match, ask which one; when none matches, the change is off-roadmap.
- **Build the list.** Take the FR and US IDs from the matched `PRD refs` cells, in order of first appearance, without duplicates. Keep only IDs the current PRD defines, and name any dropped ID in one line as a roadmap problem.
- **Write the fields.** After `archived_at:` (and `app:` when present), one key per line. With IDs: `project_slug: <slug>` and `requirements: [FR-…, US-…]` on one line. With none left: `project_slug`, `requirements: none` and `requirements_reason: "roadmap item <ID> lists no FR or US"` (or names the undefined IDs it lists). Off-roadmap: no fields, and print one line saying the change has no requirement list, so a tracing check will report it.
- **Backfill and drift** (used by `/sdd-plan`). No `requirements` key in a traced folder: run the steps above and write the result, with one printed line. A list or a `none` that differs from what the roadmap gives now: show the IDs the roadmap adds and drops, and ask whether to update `change.md` or keep it. `own` is never changed. An invalid value is reported, with an offer to rewrite it from the roadmap.
- **Old copies.** One paragraph: Codex and Cursor copies older than 0.9.0 write no list, `/sdd-plan` backfills it, and `/sdd-init --tracing` warns about it.

#### 2. Change creators

**Files**: `skills/sdd-new/SKILL.md`, `skills/sdd-plan/SKILL.md`, `skills/sdd-research/SKILL.md`, `skills/sdd-frame/SKILL.md`

**Intent**: Every entry point writes the same `change.md`, with no new question in the normal flow.

**Contract**:
- `/sdd-new`'s template (`:88-104`) shows the optional `project_slug` and `requirements` lines with a comment that they are written only in a traced folder, per `tracing-in-skills.md`. Creation applies the procedure after the uniqueness check. "What this skill does NOT do" no longer implies it never reads a roadmap.
- `/sdd-plan` (`:425`), `/sdd-research` (`:111`) and `/sdd-frame` (`:187`) apply the same procedure when they create `change.md`, by link.
- `/sdd-plan` also runs "Backfill and drift" on an existing change before planning (Step 1.1), with the change's list as a grounding input.

#### 3. Contract pointer

**File**: `skills/sdd-shape/references/requirement-tracing.md`

**Intent**: Lead readers from the format to the procedure.

**Contract**: The Status line links `tracing-in-skills.md`.

### Success Criteria:

#### Automated Verification:

- Structure checks pass, including links to the new reference: `bash scripts/validate-structure.sh`
- Tracing samples pass: `python3 scripts/validate-tracing-samples.py`
- All four change creators link the procedure: `test "$(grep -lF 'tracing-in-skills.md' skills/sdd-new/SKILL.md skills/sdd-plan/SKILL.md skills/sdd-research/SKILL.md skills/sdd-frame/SKILL.md | wc -l)" -eq 4`
- The `/sdd-new` template names the fields: `grep -qF 'project_slug:' skills/sdd-new/SKILL.md && grep -qF 'requirements:' skills/sdd-new/SKILL.md`

#### Manual Verification:

- In an opted-in copy of `upgraded-complete`, `/sdd-new` for the unstarted item writes its `project_slug` and IDs without asking anything new, and the checker reports `change-not-planned` for it and `pass` overall
- In the same copy, `/sdd-new` with an ID on no roadmap writes no fields and prints the one-line notice; in an untraced copy of `old-flat`, `/sdd-new` writes the same `change.md` as today
- `/sdd-plan` on a change created without a list adds it, and after a hand edit that drops an ID, shows the difference and asks

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 4: Show coverage in the plan

**Covers**: FR-004

### Overview

Make `/sdd-plan` write coverage and `/sdd-plan-review` check it.

### Changes Required:

#### 1. Plan sections of the procedure

**File**: `skills/sdd-shape/references/tracing-in-skills.md`

**Intent**: Define how plans show coverage, in one place.

**Contract**: New sections:
- **Covers lines.** Applies when the change has a list. Each phase that delivers a listed requirement gets `**Covers**: <IDs>` at column 0, after the `## Phase N: ` heading and any `**Depends on**:` line, before `### Overview`. Use only listed IDs, spelled exactly; a phase that covers none has no line.
- **Coverage table.** `plan-brief.md` gets a `## Requirement Coverage` table with the columns `Requirement`, `Priority` (from the current PRD) and `Phase(s)`. An uncovered requirement shows `not covered` and the reason. The table states that coverage means planned, not built.
- **Uncovered requirements.** Before writing the plan, list every must-have no phase covers and ask once: add it to a phase, or leave it uncovered with a reason recorded in `## What We're NOT Doing`. Say that a check will still report it until a person waives it. An uncovered nice-to-have is only noted in the hand-off.

#### 2. Plan skill

**File**: `skills/sdd-plan/SKILL.md`

**Intent**: Apply those sections during planning.

**Contract**:
- The phase template (`:474-476`) shows an optional `**Covers**:` line next to `**Depends on**:`.
- Step 4 writes the lines; Step 4.5's brief template gets the optional `## Requirement Coverage` section.
- The uncovered-must-have question is asked before the detailed plan is written.
- The hand-off names uncovered nice-to-haves.
- Plain mode asks the uncovered question in plain words.
- Keep the pinned phrase `estimates/<slug>.md`.

#### 3. Plan review

**File**: `skills/sdd-plan-review/SKILL.md`

**Intent**: Catch coverage gaps in a hand-edited plan before code is written.

**Contract**: A "Requirement coverage" bullet in Step 1's consistency scan. It runs only when the change is in a traced folder and lists IDs.
- A listed must-have with no `**Covers**:` line is CRITICAL (End-State Alignment), or WARNING when `## What We're NOT Doing` records a reason for it.
- A listed nice-to-have with no line is a WARNING.
- An ID in a `**Covers**:` line that the change doesn't list is a WARNING.
- A near-miss line such as `**Covers:**` is a WARNING (Plan Completeness).
- Findings say coverage means planned, not built.

#### 4. Skill-written sample

**Files**: `fixtures/tracing/skill-written/**`, `fixtures/tracing/README.md`

**Intent**: Prove that files written exactly as the new skill text says pass the check.

**Contract**:
- An opted-in flat folder with one traced project (must-have and nice-to-have FRs and a US).
- Its roadmap has a slice with FR and US refs and a foundation item with only NFR refs.
- Two changes, written by following `/sdd-new` and `/sdd-plan` by hand:
  - one with a list and a plan with `**Covers**:` lines (one after `**Depends on**:`);
  - one with the factual `requirements: none`.
- The expected result is `pass`, written by hand. Add a README row.

### Success Criteria:

#### Automated Verification:

- Tracing samples pass, including `skill-written`: `python3 scripts/validate-tracing-samples.py`
- Structure checks pass: `bash scripts/validate-structure.sh`
- Orchestration checks pass: `bash scripts/validate-orchestration-evals.sh`
- The plan template and plan review mention coverage: `grep -qF '**Covers**:' skills/sdd-plan/SKILL.md && grep -qF 'Requirement coverage' skills/sdd-plan-review/SKILL.md`

#### Manual Verification:

- `/sdd-plan` on the change created in Phase 3's manual check writes `**Covers**:` lines and the brief's coverage table, and asks once after a must-have is deliberately left out of every phase
- `/sdd-plan-review` on that plan, after one `**Covers**:` line is deleted, reports a CRITICAL coverage finding

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 5: Guard, release and opt this repo in

### Overview

Keep the new pieces connected in CI, release 0.9.0, and use the feature on this repo.

### Changes Required:

#### 1. Structure checks

**File**: `scripts/validate-structure.sh`

**Intent**: Fail CI when a writer stops following the procedure.

**Contract**: A new section `14b. tracing in skills`, placed after §14 so it doesn't collide with F-03's §17. It fails when:
- `tracing-in-skills.md` is missing or doesn't link `requirement-tracing.md`;
- any of the four change creators doesn't link it;
- the `/sdd-new` template lacks `project_slug:` or `requirements:`;
- `/sdd-plan` lacks `**Covers**:`;
- `/sdd-plan-review` lacks `Requirement coverage`;
- `/sdd-init` lacks `--tracing`;
- any skill contains `foundation/*/prd.md`.

#### 2. Maintainer guide

**File**: `CLAUDE.md`

**Intent**: Tell maintainers where the procedure lives and that this repo is traced.

**Contract**: `## Writing skills` names `tracing-in-skills.md` next to `requirement-tracing.md`. A note says this repo's `context/` is opted in, so a new change here needs its requirement list.

#### 3. Version

**Files**: `.claude-plugin/plugin.json`, `package.json`, `package-lock.json`, `skills/sdd-cli/scripts/specbound.mjs`

**Intent**: Release the user-visible change.

**Contract**: Version `0.9.0` in both manifests and the lock file, and the bundle rebuilt with `npm run bundle`.

#### 4. Opt this repo in

**Files**: `context/.sdd.yml`, `context/changes/trace-requirements-to-plan/change.md`

**Intent**: Use the feature on real data before release.

**Contract**:
- Follow `/sdd-init --tracing` to add the keys with that day's date.
- Follow `tracing-in-skills.md` to give this change `project_slug: sdd-core` and `requirements: [FR-002, FR-004, FR-015, FR-018]`.
- This plan's `**Covers**:` lines already cover all four.

### Success Criteria:

#### Automated Verification:

- Structure checks pass with the new section: `bash scripts/validate-structure.sh`
- Orchestration checks pass: `bash scripts/validate-orchestration-evals.sh`
- Tracing samples pass: `python3 scripts/validate-tracing-samples.py`
- This repo's folder passes the tracing check: `python3 scripts/validate-tracing-samples.py context`
- The new section catches a missing field: in a temporary copy of the repo with `project_slug:` removed from `skills/sdd-new/SKILL.md`, `bash scripts/validate-structure.sh` fails
- Versions agree and the bundle is current: `grep -qF '"version": "0.9.0"' .claude-plugin/plugin.json && grep -qF '"version": "0.9.0"' package.json && npm run check:bundle`
- CLI tests pass: `npm test`

#### Manual Verification:

- End to end with `claude --plugin-dir .` in a scratch copy of `fixtures/tracing/old-flat` (marker renamed): `/sdd-init --tracing`, `/sdd-new` for a roadmap item, `/sdd-plan`, then `python3 scripts/validate-tracing-samples.py <copy>/context` shows the new change with no error
- The CI run on the pull request shows every check passing

**Implementation Note**: After this phase, the change is ready for `/sdd-impl-review`.

---

## Testing Strategy

### Unit Tests:

- The tracing samples are the tests for the format: `covers-typo` for the exact `**Covers**:` rule, `skill-written` for files that follow the new skill text, and the existing 15 for everything else.
- Structure checks pin that the writers link the procedure and that the templates name the fields.

### Integration Tests:

- This repo's own opted-in `context/` passes the checker with a real traced change.

### Manual Testing Steps:

1. Opt in temporary copies of a flat and a per-app sample, twice each, and compare the marker.
2. Create changes for a roadmap item with FR and US refs, one with only NFR refs, and one on no roadmap, and read each `change.md`.
3. Plan one of them, drop a must-have from every phase, and confirm the single question and the review finding.
4. Run the checker on the result.

## Performance Considerations

None. Skills read one marker, a few roadmaps and one PRD per project.

## Migration Notes

- Folders without `tracing` behave as today; nothing to migrate.
- Changes created before the opt-in date stay exempt. `/sdd-plan` backfills a list when one of them is planned again.
- Codex and Cursor users re-copy the skill folders before opting in.
- If F-03 merges first, rebase and resolve conflicts in `validate-structure.sh`, `CLAUDE.md`, `README.md` and `eval-cases.md`. F-03's change was created on 2026-12-12, before this repo's opt-in date, so it stays exempt.

## References

- Roadmap item S-01: `context/foundation/sdd-core/roadmap.md`
- Requirements FR-002, FR-004, FR-015, FR-018: `context/foundation/sdd-core/prd.md`
- Format: `skills/sdd-shape/references/requirement-tracing.md`
- F-01 plan and follow-ups: `context/archive/2026-12-08-requirement-tracing-format/plan.md` ("Follow-ups Before Anyone Can Opt In"), `follow-ups/review-fixes.md` (F1, F2, F4)
- Similar lookup: `skills/sdd-archive/SKILL.md:166-180`
- Per-key backfill pattern: `skills/sdd-init/SKILL.md:96-101`

## Deviations

Recorded during implementation and the implementation review (`reviews/impl-review.md`):

- `/sdd-archive-project` takes its `created` fallback from the oldest PRD, not the current one, because `/sdd-prd` dates each versioned save on the day it is written.
- "Backfill and drift" keeps the fields and prints one line, without asking, when no roadmap has the change any more: there is no roadmap list to update to.
- A change of an untraced project gets `project_slug` only, because a check skips it.
- A change with `requirements: own` also gets `**Covers**:` lines, because a check reports gaps for its IDs. The `own` flow itself stays out of scope.
- A blank line separates `**Depends on**:` from `**Covers**:`, so they render as two lines.
- Review fix F1: `/sdd-plan` settles the list in Step 1, also for a change it creates, and writes the fields to `change.md` only together with `plan.md`.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Use the current PRD everywhere

#### Automated

- [x] 1.1 Structure checks pass — e91ebce
- [x] 1.2 Orchestration checks pass — e91ebce
- [x] 1.3 Tracing samples still pass — e91ebce
- [x] 1.4 No skill finds projects by `prd.md` alone — e91ebce
- [x] 1.5 The roadmap no longer copies the version from the frontmatter, and the schema no longer says to sort by it — e91ebce

#### Manual

- [x] 1.6 Following the new `/sdd-roadmap` text by hand on the `search` project of the `two-projects` sample picks `prd-v10.md` and writes `prd_version: 10` — e91ebce
- [x] 1.7 The maintainer reads each edited skill end to end and finds no remaining place that assumes `prd.md` is the PRD — e91ebce

### Phase 2: Opt in with /sdd-init --tracing

#### Automated

- [x] 2.1 Tracing samples pass, including `covers-typo` — d8f31b7
- [x] 2.2 Structure checks pass — d8f31b7
- [x] 2.3 Orchestration checks pass — d8f31b7
- [x] 2.4 The contract no longer says it is a format only, and `/sdd-init` documents the flag — d8f31b7

#### Manual

- [x] 2.5 In temporary copies of the `old-flat` and `old-per-app` samples (marker renamed), `/sdd-init --tracing` (run with `claude --plugin-dir .`) adds the two keys with today's date, adds no `layout` key to the per-app copy, prints the Codex/Cursor warning, and changes nothing on a second run — d8f31b7
- [x] 2.6 In a copy whose `.sdd.yml` holds `tracing: yes`, `/sdd-init --tracing` reports the bad value and leaves the file unchanged — d8f31b7

### Phase 3: Carry requirement IDs into the change

#### Automated

- [x] 3.1 Structure checks pass, including links to the new reference — 4f572fd
- [x] 3.2 Tracing samples pass — 4f572fd
- [x] 3.3 All four change creators link the procedure — 4f572fd
- [x] 3.4 The `/sdd-new` template names the fields — 4f572fd

#### Manual

- [x] 3.5 In an opted-in copy of `upgraded-complete`, `/sdd-new` for the unstarted item writes its `project_slug` and IDs without asking anything new, and the checker reports `change-not-planned` for it and `pass` overall — 4f572fd
- [x] 3.6 In the same copy, `/sdd-new` with an ID on no roadmap writes no fields and prints the one-line notice; in an untraced copy of `old-flat`, `/sdd-new` writes the same `change.md` as today — 4f572fd
- [x] 3.7 `/sdd-plan` on a change created without a list adds it, and after a hand edit that drops an ID, shows the difference and asks — 4f572fd

### Phase 4: Show coverage in the plan

#### Automated

- [x] 4.1 Tracing samples pass, including `skill-written` — 90a86c1
- [x] 4.2 Structure checks pass — 90a86c1
- [x] 4.3 Orchestration checks pass — 90a86c1
- [x] 4.4 The plan template and plan review mention coverage — 90a86c1

#### Manual

- [x] 4.5 `/sdd-plan` on the change created in Phase 3's manual check writes `**Covers**:` lines and the brief's coverage table, and asks once after a must-have is deliberately left out of every phase — 90a86c1
- [x] 4.6 `/sdd-plan-review` on that plan, after one `**Covers**:` line is deleted, reports a CRITICAL coverage finding — 90a86c1

### Phase 5: Guard, release and opt this repo in

#### Automated

- [x] 5.1 Structure checks pass with the new section — 5cbe029
- [x] 5.2 Orchestration checks pass — 5cbe029
- [x] 5.3 Tracing samples pass — 5cbe029
- [x] 5.4 This repo's folder passes the tracing check — 5cbe029
- [x] 5.5 The new section catches a missing field — 5cbe029
- [x] 5.6 Versions agree and the bundle is current — 5cbe029
- [x] 5.7 CLI tests pass — 5cbe029

#### Manual

- [x] 5.8 End to end with `claude --plugin-dir .` in a scratch copy of `fixtures/tracing/old-flat` (marker renamed): `/sdd-init --tracing`, `/sdd-new` for a roadmap item, `/sdd-plan`, then `python3 scripts/validate-tracing-samples.py <copy>/context` shows the new change with no error — 5cbe029
- [ ] 5.9 The CI run on the pull request shows every check passing
