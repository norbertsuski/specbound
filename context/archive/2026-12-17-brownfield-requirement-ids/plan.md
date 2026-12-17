# Requirement IDs for Existing Systems Implementation Plan

## Overview

Make PRDs for existing systems (brownfield) carry a requirement ID, a change type and a priority on
every `## Scope of Change` item, so `/sdd-roadmap` can reference them and requirement tracing can
check them. The format, from `/sdd-shape` through `/sdd-prd` to `/sdd-roadmap`, is:

```markdown
- FR-001: [modified] Developer can write a PRD for an existing system whose scope items have requirement IDs and priorities. Priority: must-have
```

PRDs written before this change stay valid but untraced. Delivers roadmap item S-06 (FR-001) of
`sdd-core`. Release 0.13.0.

## Current State Analysis

- `/sdd-shape` already numbers and prioritizes brownfield FRs, but puts the change type in a
  trailing field: `- FR-NNN: [Actor] can [capability]. Priority: … Change: new | modified | preserved`
  (`skills/sdd-shape/SKILL.md:510`). It has no `removed` category (`:513-515`).
- The IDs are lost downstream:
  - The schema's `## Scope of Change` template has no ID and no priority: `- [new] [description …]`
    (`skills/sdd-shape/references/prd-schema.md:277-288`).
  - `/sdd-prd` says "categorize each item as `new`, `modified`, or `removed`" (`skills/sdd-prd/SKILL.md:247`),
    leaving out `preserved`. Its brownfield rules (`:270-275`) map `Change: preserved` FRs into
    Scope of Change but say nothing about keeping the ID, the priority or where the tag goes.
- `/sdd-roadmap` is greenfield-only in four places:
  - readiness signal 1 reads `Vision & Problem Statement` and signal 4 reads `## Business Logic`
    (`skills/sdd-roadmap/SKILL.md:158-161`); a brownfield PRD has `Problem Statement & Motivation`
    and `Business Logic Changes`;
  - Step 6b walks `## User Stories` and `## Functional Requirements` (`:391`); a brownfield PRD has
    `## Scope of Change` instead;
  - the Vision recap is lifted from `Vision & Problem Statement` (`:483`);
  - nothing handles a brownfield PRD with no FR IDs, so roadmaps end up with section names in
    `PRD refs` (as `fixtures/tracing/incomplete/context/foundation/intranet/roadmap.md:16-17` shows).
- The CLI already accepts the target form. `FR_LINE` (`cli/src/checks/tracing.ts:66`) matches
  `- FR-NNN: ` and treats the rest of the line as text, so `[modified]` after the colon is part of
  the text and `PRIORITY` (`:73`) still finds the priority. `- [new] FR-001: …` is `id-malformed`.
  This repo's own PRD (`context/foundation/sdd-core/prd.md:81-148`) uses the target form and
  validates with no findings.
- Tracing samples cover only the old forms: ID-less items (`upgraded-complete`, `incomplete`,
  `prd-without-ids`) and a tag before the ID (`malformed-ids`). No sample has a traced brownfield PRD.
- `scripts/validate-structure.sh` guards nothing about the PRD schema, Scope of Change or brownfield.

## Desired End State

- `prd-schema.md` defines brownfield Scope of Change items as `- FR-NNN: [new|modified|removed|preserved] <Actor> can <capability>. Priority: must-have | nice-to-have`,
  numbered like greenfield FRs, and says that PRDs without IDs stay valid but untraced and that a new
  `/sdd-prd` save (`prd-vN.md`) adds the IDs.
- `/sdd-shape` writes brownfield FRs in that form, with `removed` as a fourth category.
- `/sdd-prd` carries every brownfield FR into `## Scope of Change` with its ID, tag and priority,
  also from older shape-notes that use the trailing `Change:` field, and its self-review fails a
  brownfield PRD whose Scope of Change items are not in that form.
- `/sdd-roadmap` scores and slices a brownfield PRD by its own section names, references its FR IDs,
  and prints one line when the PRD has no FR IDs.
- A tracing sample shows a traced brownfield PRD with all four tags, and the CLI tests pass on it.
- Verify: `npm test` passes with the new sample; `bash scripts/validate-structure.sh` passes with new
  guards; reading the four skill files end to end shows one consistent format.

### Key Discoveries:

- Target format already in use and valid: `context/foundation/sdd-core/prd.md:85` (`- FR-001: [modified] …`), `:139-148` (`[preserved]` items under `### Preserved`).
- Shape-notes decision: "new brownfield PRDs get FR IDs and priorities; old PRDs stay valid but untraced" (`context/foundation/sdd-core/shape-notes.md:37-38`, `:301-305`).
- Tag position matters to the parser: `requirement-tracing.md:94-96` lists `- [new] FR-002: ` as `id-malformed`.
- `/sdd-shape` may add FR-NNN numbering itself as mechanical formatting (`skills/sdd-shape/SKILL.md:308`, `:795`). `/sdd-prd` may convert formatting when the schema demands it (`skills/sdd-prd/SKILL.md:260`), and it routes a missing priority to Open Questions (`:279`).
- `cli/test/tracing-samples.test.ts:17` asserts at least 21 samples; every sample's `expected-tracing.tsv` is compared byte for byte.
- `cli/test/contracts.test.ts:29-73` pins some `requirement-tracing.md` sentences word for word. Add sentences; do not reword pinned ones.

## What We're NOT Doing

- No CLI change. The parser already reads the format; the bundle is rebuilt only for the version bump.
- No migration tool and no in-place upgrade mode for existing PRDs. They get IDs from a new `/sdd-prd` save.
- No change to old PRDs' validity: a brownfield PRD without FR lines stays `project-untraced`.
- No new question in `/sdd-roadmap` for an old PRD; it prints one line and goes on.
- No agent scenario for `/sdd-prd` (deterministic sample and guards only).
- No port to the sibling `sdd-pm-toolkit`, which shares the PRD format. It must adopt the same Scope of Change form later; the roadmap marks this as not blocking.
- No fix to unrelated `/sdd-shape` drift outside the brownfield FR flow (for example the "7 for brownfield" count at `skills/sdd-shape/SKILL.md:735`).
- No change to greenfield PRDs.

## Implementation Approach

One format end to end, the one this repo's PRD already uses, so there is no conversion step that can
lose IDs. Settle it in the schema first (the schema says to edit it before the skills), prove it with
a hand-written tracing sample, then bring the three skills in line, then guard the wording and release.

## Critical Implementation Details

**Guard uniqueness.** Every phrase a `validate-structure.sh` guard checks must appear exactly once in
its file, or the guard can pass after the rule is deleted from one place. Pick guarded phrases from
the rule's own sentence, not from an example block.

## Phase 1: Format contract and sample

**Covers**: FR-001

### Overview

Define the brownfield Scope of Change format in the schema, state in the tracing contract that a tag
after the colon is part of the text, and add a tracing sample that proves a brownfield PRD in this
form is traced.

### Changes Required:

#### 1. PRD schema: Scope of Change

**File**: `skills/sdd-shape/references/prd-schema.md`

**Intent**: Replace the ID-less Scope of Change template with the traced form, so every brownfield
scope item is a requirement the roadmap and review can reference.

**Contract**: The `## Scope of Change` section (`:277-288`) states:
- each item is one line `- FR-NNN: [new|modified|removed|preserved] <Actor> can <capability>. Priority: must-have | nice-to-have`, numbered and grouped by `###` as greenfield FRs (`:176-190`), with an example per tag;
- the tag comes right after `FR-NNN: `, never before the ID (a line such as `- [new] FR-001: ` is `id-malformed`, per `requirement-tracing.md`);
- `[preserved]` items are must-have by default (a guardrail is not optional); `[removed]` items describe the removed capability, for example `Customer can no longer pay by cheque`;
- the note rule of `:188` (a note must not start with the ID) applies here too;
- PRDs written before this format, whose items have no IDs, stay valid but untraced; a new `/sdd-prd` save (`prd-vN.md`) from the shape-notes adds IDs.
Also update the `/sdd-shape` and `/sdd-prd` contract bullets (`:357-358`) to say brownfield FRs keep their IDs and priorities into Scope of Change.

#### 2. Tracing contract: tag after the colon

**File**: `skills/sdd-shape/references/requirement-tracing.md`

**Intent**: Make explicit what the parser already does, so a reader of the contract knows the
brownfield form is valid.

**Contract**: One added sentence in "Projects, PRDs and roadmaps", next to the FR row's notes: text
after `- FR-NNN: `, such as a change tag `[modified]` in a PRD for an existing system, is part of the
requirement's text. Add only; don't reword sentences pinned by `cli/test/contracts.test.ts`. Format
version stays 1 (no meaning changes).

#### 3. Tracing sample: traced brownfield PRD

**File**: `fixtures/tracing/brownfield-traced/` (new), `fixtures/tracing/README.md`, `cli/test/tracing-samples.test.ts`

**Intent**: Prove that a brownfield PRD written in the new form is traced, that all four tags parse,
that a preserved must-have left out of the roadmap is a gap, and that a leftover ID-less item is
ignored.

**Contract**:
- `context/sdd.yml` (no dot) with `layout: flat`, `tracing: 1` and a `tracing_since` date.
- `context/foundation/<slug>/prd.md`: `context_type: brownfield`, the 11 brownfield sections, and a Scope of Change with one item per tag (`[new]`, `[modified]`, `[removed]`, `[preserved]`), one nice-to-have, one FR carrying the older trailing text after its priority (`Priority: must-have. Change: preserved`), and one ID-less leftover item (`- [preserved] Order history`).
- `context/foundation/<slug>/roadmap.md` with `prd_version: 1`: items that reference every FR except the `[preserved]` must-have, statuses not `done`, no changes.
- `expected-tracing.tsv` written by hand from the contract, never from the CLI's output. Expected: result `fail`, one `roadmap-gap` error for the preserved must-have, `item-not-started` infos for the items, and nothing for the ID-less leftover or the trailing text.
- Avoid Change IDs used by this repo's roadmap.
- Add a README row ("A PRD for an existing system whose scope items have IDs and change tags is traced: every tag parses, a preserved must-have missing from the roadmap is a gap, and an item without an ID is not read"). Raise the test's minimum sample count to 22.

### Success Criteria:

#### Automated Verification:

- Tracing samples pass, including `brownfield-traced`: `npm test`
- Contract code table still matches the CLI: `npm test` (`contracts.test.ts`)
- Repo validators pass: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh`
- This repo's context still validates: `node skills/sdd-cli/scripts/specbound.mjs validate --root context`

#### Manual Verification:

- `expected-tracing.tsv` was written from the contract before the test was first run against it
- The schema's Scope of Change section reads as one rule, with an example for each of the four tags

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Phase 2: Skills write and read the format

**Covers**: FR-001

### Overview

Bring `/sdd-shape`, `/sdd-prd` and `/sdd-roadmap` in line with the schema, so a new brownfield PRD
comes out with IDs and a roadmap built from it references them.

### Changes Required:

#### 1. /sdd-shape: brownfield FR capture

**File**: `skills/sdd-shape/SKILL.md`

**Intent**: Capture brownfield FRs in the schema's form from the start, including removals.

**Contract**:
- Step 4 brownfield (`:503-517`): opening question asks what is added, modified, removed or preserved; format becomes `- FR-NNN: [new|modified|removed|preserved] [Actor] can [capability]. Priority: must-have | nice-to-have`; add the `removed` definition (an existing capability this change takes away; the review checks it is gone); `preserved` FRs default to must-have.
- Step 4.5 Socrates template (`:533-541`): in brownfield, the counter-argument question is about including the item in this change, not "in the MVP".
- Notes (`:824`): correct "The names match exactly" so it says how the brownfield shape-notes sections map to PRD sections (for example `## Functional Requirements` becomes `## Scope of Change`), matching `/sdd-prd`'s mapping rules.
- Plain mode is unchanged: IDs and tags are written to disk and never named to a plain operator.

#### 2. /sdd-prd: carry IDs into Scope of Change

**File**: `skills/sdd-prd/SKILL.md`

**Intent**: Never drop a brownfield FR's ID or priority when generating the PRD.

**Contract**:
- Section 6 description (`:247`): items are FR lines in the schema's form, with all four tags.
- Brownfield content rules (`:270-275`): shape-notes `## Functional Requirements` maps to `## Scope of Change`, one line per FR, keeping its ID, priority and Socrates blockquote, `###` grouping kept. A trailing `Change: <tag>` (older shape-notes) moves to `[<tag>]` right after `FR-NNN: ` and is removed from the end. An FR with no change type keeps its line without a tag and gets an Open Questions entry asking for the change type (never invented). Raw-note items without IDs get numbered (mechanical formatting); a missing priority goes to Open Questions as today (`:279`). Replace the `Change: preserved` bullet (`:272`) with this rule.
- Self-review (`:281-304`): add a brownfield structural check: every list item in `## Scope of Change` that names a change tag starts `- FR-NNN: `, and no line has the tag before the ID. Failure aborts the write like the other structural checks.

#### 3. /sdd-roadmap: brownfield PRDs

**File**: `skills/sdd-roadmap/SKILL.md`

**Intent**: Score, slice and recap a brownfield PRD by its own sections, and say plainly when an old
one can't be traced.

**Contract**:
- Readiness signals (`:158-161`) and the printed block: signal 1 reads `Problem Statement & Motivation` and signal 4 reads `## Business Logic Changes` when `context_type: brownfield`.
- Step 6b (`:391`): for a brownfield PRD, walk `## User Stories` and `## Scope of Change`.
- Vision recap template (`:483`): brownfield lifts from `Problem Statement & Motivation`.
- A brownfield PRD with no FR line: build the roadmap as today and print one line, for example `The PRD of <slug> has no FR IDs, so this project stays untraced. A new /sdd-prd save adds them.` No new question.
- Coverage rules (`:607`, `:627`, `:631`) already key on `- FR-NNN: ` lines and need no change; `[preserved]` and `[removed]` must-haves need a slice like any other must-have.

#### 4. /sdd-help: one mention

**File**: `skills/sdd-help/SKILL.md`

**Intent**: Tell users the brownfield template now numbers scope items.

**Contract**: The brownfield bullet (`:47`) adds that scope items carry FR IDs, change tags and
priorities. Skill count unchanged.

### Success Criteria:

#### Automated Verification:

- Repo validators pass: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh`
- No skill still shows the trailing `Change:` field as the format to write: `grep -rn "Change: new | modified" skills` prints nothing
- No skill shows a tag before the ID as a format to write: `grep -rnE '^- \[(new|modified|removed|preserved)\] FR-' skills` prints nothing

#### Manual Verification:

- Re-read `skills/sdd-shape/SKILL.md`, `skills/sdd-prd/SKILL.md` and `skills/sdd-roadmap/SKILL.md` end to end: the brownfield format, the four tags and the section names agree with `prd-schema.md`, and cross-skill links still resolve
- Optional live try: `claude --plugin-dir .` and run `/sdd-prd` on a small brownfield `shape-notes.md`; the PRD's Scope of Change items have IDs, tags and priorities

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Phase 3: Guards and release

### Overview

Guard the new rules in the repo validator, bump the version and rebuild the bundle.

### Changes Required:

#### 1. Validator guards

**File**: `scripts/validate-structure.sh`

**Intent**: Fail CI when the brownfield format rule is reworded away from the schema or a skill.

**Contract**: New guards, each with a `FAIL:` message naming the file and FR-001, on phrases that
appear exactly once in their file:
- `prd-schema.md`: the Scope of Change format rule, and the rule that the tag comes after the ID;
- `skills/sdd-shape/SKILL.md`: the brownfield FR format line with all four tags;
- `skills/sdd-prd/SKILL.md`: the rule that moves a trailing `Change:` to the tag after the ID, and the Scope of Change self-review check;
- `skills/sdd-roadmap/SKILL.md`: the brownfield readiness signal names and the Step 6b `## Scope of Change` walk.
Follow the existing FR-labelled guard style (`scripts/validate-structure.sh:579-627`).

#### 2. Version and bundle

**File**: `.claude-plugin/plugin.json`, `package.json`, `skills/sdd-cli/scripts/specbound.mjs`

**Intent**: Ship the skill change so `/plugin update` picks it up.

**Contract**: `version` 0.12.2 → 0.13.0 in both manifests (kept equal), then `npm run bundle`.

### Success Criteria:

#### Automated Verification:

- Repo validators pass: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh`
- CLI checks pass: `npm ci && npm run typecheck && npm test && npm run check:bundle && npm run check:offline`
- Agent scenarios dry run passes: `npm run eval:agents -- --dry-run`
- Each new guard fails when its phrase is removed (delete it locally, run the validator, restore)

#### Manual Verification:

- `plugin.json` and `package.json` both say 0.13.0
- Commit message follows the style `feat(skills): add requirement IDs to brownfield PRDs (v0.13.0)`

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Testing Strategy

### Unit Tests:

- `brownfield-traced` tracing sample, run by `cli/test/tracing-samples.test.ts`.
- Key edge cases in it: all four tags, a nice-to-have, trailing text after the priority, a preserved must-have missing from the roadmap, an ID-less leftover item.

### Integration Tests:

- `bash scripts/validate-structure.sh` with the new guards; each guard proven to fail when its phrase is removed.
- `specbound validate --root context` on this repo stays clean.

### Manual Testing Steps:

1. Read the schema's Scope of Change section and check each tag has an example.
2. Read the three skills end to end and confirm they show the same format.
3. Optionally run `/sdd-prd` live on a brownfield `shape-notes.md` and check the PRD with `specbound validate`.

## Performance Considerations

None. Markdown and one fixture; no runtime code changes.

## Migration Notes

Existing brownfield PRDs stay valid and untraced. To trace one, re-run `/sdd-prd` from its
shape-notes and choose the versioned save (`prd-vN.md`); then re-run `/sdd-roadmap` so `PRD refs`
names the new IDs. Shape-notes written with the trailing `Change:` field still work with `/sdd-prd`.

## References

- Roadmap item: `context/foundation/sdd-core/roadmap.md` (S-06)
- PRD: `context/foundation/sdd-core/prd.md` (FR-001; working example of the format at `:81-148`)
- Shape-notes decision: `context/foundation/sdd-core/shape-notes.md:37-38`, `:301-305`
- Parser: `cli/src/checks/tracing.ts:66-73`
- Earlier deferral: `context/archive/2026-12-08-requirement-tracing-format/plan.md:38`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Format contract and sample

#### Automated

- [x] 1.1 Tracing samples pass, including `brownfield-traced`: `npm test` — 5e36a6d
- [x] 1.2 Contract code table still matches the CLI: `npm test` (`contracts.test.ts`) — 5e36a6d
- [x] 1.3 Repo validators pass: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh` — 5e36a6d
- [x] 1.4 This repo's context still validates: `node skills/sdd-cli/scripts/specbound.mjs validate --root context` — 5e36a6d

#### Manual

- [x] 1.5 `expected-tracing.tsv` was written from the contract before the test was first run against it — 5e36a6d
- [x] 1.6 The schema's Scope of Change section reads as one rule, with an example for each of the four tags — 5e36a6d

### Phase 2: Skills write and read the format

#### Automated

- [x] 2.1 Repo validators pass: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh` — 78829f3
- [x] 2.2 No skill still shows the trailing `Change:` field as the format to write: `grep -rn "Change: new | modified" skills` prints nothing — 78829f3
- [x] 2.3 No skill shows a tag before the ID as a format to write: `grep -rnE '^- \[(new|modified|removed|preserved)\] FR-' skills` prints nothing — 78829f3

#### Manual

- [x] 2.4 Re-read `skills/sdd-shape/SKILL.md`, `skills/sdd-prd/SKILL.md` and `skills/sdd-roadmap/SKILL.md` end to end: the brownfield format, the four tags and the section names agree with `prd-schema.md`, and cross-skill links still resolve — 78829f3
- [ ] 2.5 Optional live try: `claude --plugin-dir .` and run `/sdd-prd` on a small brownfield `shape-notes.md`; the PRD's Scope of Change items have IDs, tags and priorities

### Phase 3: Guards and release

#### Automated

- [x] 3.1 Repo validators pass: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh` — 88319d1
- [x] 3.2 CLI checks pass: `npm ci && npm run typecheck && npm test && npm run check:bundle && npm run check:offline` — 88319d1
- [x] 3.3 Agent scenarios dry run passes: `npm run eval:agents -- --dry-run` — 88319d1
- [x] 3.4 Each new guard fails when its phrase is removed (delete it locally, run the validator, restore) — 88319d1

#### Manual

- [x] 3.5 `plugin.json` and `package.json` both say 0.13.0 — 88319d1
- [x] 3.6 Commit message follows the style `feat(skills): add requirement IDs to brownfield PRDs (v0.13.0)` — 88319d1
