# Report the state of changes from the CLI — Implementation Plan

## Overview

Roadmap item S-07 of `sdd-core` (FR-009, FR-015). Add a read-only `specbound status` command that reports one derived state per active change, with the facts behind it and one next command. The state rules move out of scattered prose into one contract, `skills/sdd-run/references/change-state.md`, which the CLI, the `/sdd-help` fallback and a bash model in `validate-orchestration-evals.sh` all follow, and which shared sample folders under `fixtures/status/` prove they agree on. Release 0.14.0.

## Current State Analysis

- The CLI (`cli/src`, bundled to `skills/sdd-cli/scripts/specbound.mjs`, v0.13.0) has two commands: `roots` and `validate` (`cli/src/main.ts:20`). `skills/sdd-cli/SKILL.md:28` says it "does not report the state of changes".
- Change state is derived in prose in several places, with no single owner:
  - `skills/sdd-run/SKILL.md:80-102` — Step 2 routing table; "the artifacts on disk are authoritative"; "Progress is canonical; `change.md.status` is derived", with `implementing` → `implemented` normalization and "a status claiming more than Progress shows is drift to *report*".
  - `skills/sdd-run/references/verification-freshness.md` — what makes a verification snapshot current or stale.
  - `skills/sdd-project-run/references/project-state.md` §2 (`:36-55`) — in-flight item states (`in-progress`, `awaiting-closeout`, `awaiting-merge`, `needs-triage`) and positive/negative evidence.
  - `skills/sdd-plan/references/progress-format.md:54-64` — completion and drift rules.
  - `skills/sdd-help/SKILL.md:266-275` — recommendation ladder steps 6–8.
- These disagree on one rule: progress-format, sdd-help step 6 and the CLI's `progress-drift` check count **all** Progress rows; sdd-run, project-state and `FACTORY RESULT` count **Automated** rows only.
- `scripts/validate-orchestration-evals.sh:50-58` models only post-implementation states (`derive_change_state`); nothing models `new` → `planned` → `implementing`.
- Freshness needs git twice (dirty verification-scope paths; paths from commits named by Progress SHAs), but `cli/check-offline.mjs` bans `child_process`, so the CLI cannot recompute `verified_fingerprint`.
- Real changes write `verified_source` two ways: `review:reviews/impl-review.md` (relative to the change folder) and `review:context/changes/<id>/reviews/impl-review.md` (relative to the repository). The freshness contract only names the second.
- Sample convention exists: `fixtures/<check>/<sample>/context/` plus a hand-written `expected-<check>.tsv`, run by `cli/test/*-samples.test.ts` through `cli/test/helpers.ts` (`copySample` renames `sdd.yml` to `.sdd.yml`). The F-01 plan reserved "S-07 adds its own file next to the samples".

## Desired End State

- `specbound status [--root <path>] [--change <id>] [--dir <path>] [--json]` lists every active change (folders under `changes/` with a `change.md`) in every checked root, or one change, with:
  - one **state** from a fixed list, decided by the contract;
  - the facts: `status` as written, Automated and Manual rows done/total, the next pending step, the roadmap item(s) whose `Change ID` matches, and the verification check (`current`, `stale` or `absent`, with reasons and `fingerprint: not-checked`);
  - **notes** for drift between `status` and the files;
  - one **next** command.
- It exits 0 whenever it ran, 2 when it could not (bad option, bad `--root`, unknown `--change`, unreadable root). It writes nothing and works on folders that never opted in to tracing (FR-015).
- `skills/sdd-run/references/change-state.md` is the one place that defines the states, their order, the notes, the next commands and the sample file format. `sdd-run`, `project-state.md`, `progress-format.md`, `verification-freshness.md` and `sdd-help` link it instead of restating it, and all use the Automated-rows rule.
- `/sdd-help` gets change states from `specbound status --json` and falls back to the contract's rules when the CLI is missing, saying so in one line.
- Agreement is proven three ways on the same samples: the CLI sample test, a bash model with CS cases tied to the samples' expected files, and an on-demand agent scenario whose workspace mirrors one sample byte for byte.

Verify: the commands under each phase's Automated Verification, plus `node skills/sdd-cli/scripts/specbound.mjs status` in this repo listing `cli-change-status` itself.

### Key Discoveries:

- `cli/src/output.ts:37-47` — the `Command` interface; the JSON and exit-code contract (`SCHEMA_VERSION = 1`, exit 0/1/2) every command follows.
- `cli/src/commands/validate.ts:233-276` — root selection (`--root` with `bad-root`, `discover()`, `nested-checkout` skip, `--change` with `change-not-found`, `changeFolders`, `isChangeId`, `rootProblem`) that `status` needs unchanged.
- `cli/src/checks/structure.ts:197-257` — `readPlan` parses Progress but keeps only `{done}` per step: no subsection (Automated/Manual) and no title. Status needs both.
- `cli/src/read.ts` — `readText`, `splitFrontmatter`, `visibleLines`, `section`, `firstTable`, `plainCell`: every file read must go through these ("Reading files" rules).
- `skills/sdd-impl-review/SKILL.md:382,428,480` — a saved review carries `- **Verdict**: <verdict>` and one `- **Decision**: PENDING` line per untriaged finding.
- `skills/sdd-run/references/factory-log-format.md:13,45` — `## Run <K> — <date>` sections, each with `- **Verification**: <"impl-review: <verdict>" | "reviewer: <verdict> (…)" | "SKIPPED (trivial)" | "SKIPPED (declined)">`.
- `cli/test/contracts.test.ts:23-27,77-111` — how a contract's code table is matched against the CLI's map; `status` reuses this for its state and note tables.
- `fixtures/scenarios/help-recommends-plan/scenario.json` — the template for a read-only `/sdd-help` scenario (`no-writes`, output pattern, hidden `sdd.yml` renamed at run time).

## What We're NOT Doing

- No fingerprint recomputation, no git, no lifting of the offline guard's `child_process` ban. Skills keep recomputing the fingerprint.
- No roadmap item states (`done`, `archived-drift`, `blocked`, `executable`, `waiting`) and no `awaiting-merge`: those need project-log events and stay with `/sdd-project-run`.
- No archived changes in the list (`archive/` is not read).
- `/sdd-run` and `/sdd-project-run` do not call the CLI; they link the contract.
- No exit 1 on drift or triage: CI gating stays with `specbound validate` (`progress-drift`, `status-invalid`, `status-archived-active`).
- The `progress-drift` rule of `validate` and its contract row in `context-format.md` stay as they are.
- No judgment-based routing (frame or research suggestions): a change with no plan is `unplanned`, and its next command is `/sdd-plan <id>`.
- No `specbound new` or `archive` (S-08).

## Implementation Approach

Contract first, then code that follows it, then prose that points at it, then guards that prove all three agree. The state is a pure function of the files in one change folder (plus the roadmaps, for the item link), evaluated top-down with the first match winning, exactly like `sdd-run` Step 2. The CLI checks every freshness condition it can read without git and says plainly that the fingerprint was not checked, so `verified` from the CLI never claims more than a document check can show. Expected results are written by hand from the contract, never from the CLI's output (CLAUDE.md rule).

## Critical Implementation Details

**State sequencing.** The order of the state rules is the contract: `manual-pending` must come before the verification rules (as in `sdd-run` Step 2, where "only Manual rows pending" precedes the snapshot rows), and every rule reads Progress before `status`, so a `status` that claims more than Progress shows becomes a note, never a state.

**Reading the review source.** `verified_source: review:<path>` resolves against the repository root (the search root `status` already computes); when no file is there, against the change folder, for older writers. Both missing is the reason `source-missing`. A `factory-log:run-<K>` source reads only the `## Run <K> — …` section's Verification line; a factory-log `NEEDS ATTENTION` has no decisions to count, so it is negative (`needs-triage`) until a review file is selected.

**Addendum (implementation review, 2026-12-21).** As built, the States table puts `needs-triage` and `verified` before `manual-pending`, not after it as "State sequencing" above says: once every Automated step is done, a current snapshot decides, as in `project-state.md` §2 (whose `awaiting-closeout` ignores Manual rows). This was accepted at check 1.5 and is pinned by CS-10 and the `help-reports-change-state` scenario. `change-state.md` names the one case where `/sdd-run` Step 2 differs (it still presents pending Manual steps before reporting a current snapshot). The reason codes also differ from the list in Phase 1 below: `source-invalid` became part of `field-invalid`, and `automated-pending` was added.

## Phase 1: Change-state contract and samples

**Covers**: FR-009, FR-015

### Overview

Write the canonical state contract and the sample folders with their hand-written expected states. No code yet.

### Changes Required:

#### 1. The contract

**File**: `skills/sdd-run/references/change-state.md` (new)

**Intent**: Define, once, what state an active change is in and what to run next, from its files alone, so the CLI and skills cannot disagree.

**Contract**: Sections, in order:

- **Inputs**: `change.md` frontmatter (`status`, the four `verified_*` fields), `plan.md` `## Progress` parsed per `../../sdd-plan/references/progress-format.md`, the selected review file or factory-log run, and the roadmaps' `## At a glance` `Change ID` cells (for the item link only). Files are read with the "Reading files" rules of `../../sdd-shape/references/requirement-tracing.md`.
- **States table** (`| \`<state>\` | <rule> | <next> |`), evaluated top-down, first match wins:
  0. `unreadable` — a file the rules below need can't be read or isn't UTF-8. Next: fix the file named in the reason.
  1. `unplanned` — no `plan.md`. Next: `/sdd-plan <id>`.
  2. `plan-invalid` — `plan.md` without exactly one `## Progress` or without a valid step. Next: `specbound validate --change <id>`.
  3. `ready` — a pending Automated row and no row done. Next: `/sdd-implement <id>`.
  4. `in-progress` — a pending Automated row. Next: `/sdd-implement <id>`.
  5. `manual-pending` — every Automated row done, a pending Manual row. Next: the manual checks (name the first pending Manual step).
  6. `needs-verification` — every row done and the snapshot is not current (the checks below). Next: `/sdd-impl-review <id>`.
  7. `needs-triage` — current snapshot with negative evidence. Next: `/sdd-impl-review <id>`.
  8. `verified` — current snapshot with positive evidence. Next: `/sdd-mr <id>` (or `/sdd-archive <id>` once merged).
- **Snapshot checks without git**: status `impl_reviewed`; all four fields present, `verified_at` a valid date, `verified_fingerprint` `sha256:<hex>`; `verified_source` is `review:<path>` or `factory-log:run-<K>` and the record exists; the record's verdict equals `verified_verdict`. Each failure has a reason code (`status-not-reviewed`, `field-missing`, `source-invalid`, `source-missing`, `verdict-mismatch`). The fingerprint is always reported `not-checked`, with the sentence that a skill recomputes it.
- **Evidence**: positive and negative exactly as `project-state.md` §2, plus the factory-log `NEEDS ATTENTION` rule above.
- **Notes table** (`| \`<code>\` | <meaning> |`): `status-ahead` (status claims more than Progress shows, e.g. `implemented` with a pending Automated row), `status-behind` (`implementing` with every Automated row done — normalize to `implemented`), `status-missing` (no or invalid `status`), `archived-in-changes`. Notes never change the state.
- **Who follows it**: `specbound status`, `/sdd-help` fallback, `/sdd-run` Step 2 and `project-state.md` §2 (whose in-flight `in-progress` covers `ready`, `in-progress`, `manual-pending` and `needs-verification`, and whose `awaiting-closeout` is `verified`).
- **Sample format**: `fixtures/status/<sample>/expected-status.tsv`, one line per change, `changes/<id>` (or `<app>/changes/<id>`), state, verification (`current|stale|absent`), notes (comma-separated codes or `-`), tab-separated, unique, byte-sorted, trailing newline.

#### 2. Source path and row rule in existing contracts

**File**: `skills/sdd-run/references/verification-freshness.md`

**Intent**: Say how a `review:<path>` resolves (repository root, then change folder for older writers) and link `change-state.md` for the derived state.

**Contract**: The "Verification identity" paragraph gains the resolution rule; no other rule changes.

**File**: `skills/sdd-plan/references/progress-format.md`

**Intent**: Keep "Completion" as the all-rows display metric, but say that state decisions count Automated rows and link `change-state.md`.

**Contract**: "Parsing contract for tooling" gains one bullet; the three drift bullets stay (they are what `validate`'s `progress-drift` checks).

#### 3. Status samples

**File**: `fixtures/status/README.md`, `fixtures/status/<sample>/context/…`, `fixtures/status/<sample>/expected-status.tsv` (new)

**Intent**: Shared samples that hit every state, every note and every snapshot reason at least once, plus old folders (FR-015).

**Contract**: Same conventions as `fixtures/tracing` and `fixtures/structure` (marker named `sdd.yml`). Samples:

- `lifecycle` — flat, traced; one change per state, including `needs-verification` for each reason code, a legacy `impl_reviewed` with no fields, `needs-triage` from REJECTED and from untriaged NEEDS ATTENTION, `verified` from APPROVED, triaged NEEDS ATTENTION, a factory-log source and each `review:` path form, the drift notes, and one change whose `plan.md` is not UTF-8 (`unreadable`).
- `old-flat` — no `tracing` key, changes written before tracing (FR-015: states still derive).
- `old-per-app` — legacy per-app root with two apps (paths `<app>/changes/<id>`).
- `no-changes` — a root with no `changes/` folder (no lines).

### Success Criteria:

#### Automated Verification:

- Every state, note and reason code in `change-state.md` appears in at least one `fixtures/status/*/expected-status.tsv`: `grep` check run by hand in this phase (Phase 2 automates it)
- `bash scripts/validate-structure.sh` passes
- `bash scripts/validate-orchestration-evals.sh` passes (existing freshness clauses still found)

#### Manual Verification:

- Each expected line was derived by hand from the contract's table, top-down, and a second read finds no change matching two rows differently
- The states and their next commands read correctly against `sdd-run` Step 2 and `project-state.md` §2

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Phase 2: `specbound status` command

**Covers**: FR-009, FR-015

### Overview

Implement the contract in the CLI, with tests that run the committed bundle against the samples.

### Changes Required:

#### 1. Shared root selection

**File**: `cli/src/commands/validate.ts`, new `cli/src/select.ts`

**Intent**: Move root selection (`--root`, `--dir`, discovery, nested-checkout skip, `--change` filter, `rootProblem`) out of `validate` so `status` selects roots identically.

**Contract**: `validate`'s behaviour, output and error codes are unchanged (its existing tests pass untouched).

#### 2. Progress with subsections

**File**: `cli/src/checks/structure.ts` (or a new `cli/src/plan.ts` that both use)

**Intent**: One Progress parser that also records each step's subsection (Automated/Manual) and number and title, so `status` and `validate` never parse Progress differently.

**Contract**: A step under neither `#### Automated` nor `#### Manual` counts as Automated (the conservative choice; say so in `change-state.md`). `validate`'s findings are unchanged.

#### 3. State derivation

**File**: `cli/src/state.ts` (new)

**Intent**: A pure function from one change folder (and the root's roadmaps) to `{state, status, progress, next_step, roadmap_items, verification, notes, next}`, following `change-state.md` top-down.

**Contract**: `STATES` and `NOTES` maps exported with the contract's row text, so a contracts test can compare them. Unreadable or non-UTF-8 files in a change give that change state `unreadable` with the reason (the contract's first row), never a crash and never a hidden change.

#### 4. The command

**File**: `cli/src/commands/status.ts` (new), `cli/src/main.ts`

**Intent**: Register `status` with `--root`, `--change`, `--dir`, text and JSON output.

**Contract**: JSON `{schema_version: 1, command: "status", search_root, change, roots: [{path, layout, apps, changes: [...], error?}], warnings, note}`; each change `{id, path, state, status, progress: {automated: {done, total}, manual: {done, total}}, next_step, roadmap_items: [{project, id}], verification: {result, verdict, source, fingerprint: "not-checked", reasons}, notes: [...], next}`. Text: per root a header line, then one aligned line per change (`<id>  <state>  <automated done/total>  <next>`), notes indented below, then the note sentence that state comes from documents and the fingerprint is not checked. Exit 0 when it ran; 2 for `bad-root`, `change-not-found`, an unreadable root.

#### 5. Tests and bundle

**File**: `cli/test/status.test.ts`, `cli/test/status-samples.test.ts`, `cli/test/contracts.test.ts`, `cli/test/helpers.ts`, `skills/sdd-cli/scripts/specbound.mjs`

**Intent**: Prove the command against the samples and keep contract and code tables equal.

**Contract**: The sample test runs `status --root <copy> --json` for each `fixtures/status/*` sample and compares its TSV projection with `expected-status.tsv` byte for byte (minimum 4 samples). The contracts test gains a `status` family: the states and notes tables of `change-state.md` equal `STATES`/`NOTES`, and every state, note and reason code appears in some expected file. `status.test.ts` covers options, `--change`, `--root`, per-app roots, nested checkouts, unreadable files, help listing and exit codes. Regenerate the bundle with `npm run bundle`.

### Success Criteria:

#### Automated Verification:

- Type checking passes: `npm run typecheck`
- Tests pass, including the status sample and contract tests: `npm test`
- Bundle matches source: `npm run check:bundle`
- Offline guard passes: `npm run check:offline`
- `node skills/sdd-cli/scripts/specbound.mjs status --json` exits 0 in this repo and lists `cli-change-status`

#### Manual Verification:

- Text output of `status` in this repo is readable and its next commands make sense
- `status --change cli-change-status` and `status` on a copied `fixtures/status/old-per-app` sample give the expected lines

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 3: Skills and docs

**Covers**: FR-009

### Overview

Point the skills at the contract, make `/sdd-help` use the CLI with a prose fallback, and document the command.

### Changes Required:

#### 1. CLI docs

**File**: `skills/sdd-cli/SKILL.md`, `skills/sdd-cli/references/running-the-cli.md`

**Intent**: Document `status` (options, states, JSON fields, exit codes, the fingerprint limit), drop "does not report the state of changes", and add a section on running `status` from a skill, with the fallback sentence for when the CLI is missing.

**Contract**: New `## 6. Running \`status\`` in `running-the-cli.md`; its fallback sentence: `Change states read from the documents by hand (the specbound CLI is not available: <reason>).` Section 5 and its "Skipped validating this change" sentence stay; fix its "needs specbound" version mention to agree with sdd-plan, sdd-plan-review and sdd-impl-review (one value everywhere).

#### 2. `/sdd-help` uses status

**File**: `skills/sdd-help/SKILL.md`

**Intent**: Branch C runs `status --json` for the roots it reports and uses each change's state and next command for ladder steps 6–8; without the CLI it applies `change-state.md` by hand and prints the fallback sentence. Step 6 counts Automated rows. Branch C also accepts a change ID.

**Contract**: Steps 6–8 restate nothing the contract owns; they name the state and its next command. The skill stays read-only.

#### 3. Orchestrators link the contract

**File**: `skills/sdd-run/SKILL.md`, `skills/sdd-project-run/references/project-state.md`

**Intent**: Step 2's state inputs and project-state §2's in-flight row link `change-state.md` and its mapping, without changing any routing row or guarded phrase.

**Contract**: Every phrase `validate-structure.sh` and `validate-orchestration-evals.sh` grep for stays word for word.

#### 4. README and validator guards

**File**: `README.md`, `scripts/validate-structure.sh`

**Intent**: README's CLI section lists `status` (drop "A later release adds change status"); the validator guards that `change-state.md` exists with its states table, that sdd-help, sdd-run and project-state link it, and that sdd-help and `running-the-cli.md` carry the fallback sentence (FR-016).

**Contract**: One new numbered section in `validate-structure.sh`, each guarded phrase unique in its file.

### Success Criteria:

#### Automated Verification:

- `bash scripts/validate-structure.sh` passes, with the new section's checks reported
- `bash scripts/validate-orchestration-evals.sh` passes
- `npm test` passes

#### Manual Verification:

- Re-read `sdd-help` Branch C, `sdd-run` Step 2, `project-state.md` §2, `progress-format.md` and `change-state.md` end to end: no rule stated twice, all relative links resolve
- `/sdd-help` in this repo (live, `claude --plugin-dir .`) reports `cli-change-status` with the CLI's state and next command

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 4: Parity guards and release

**Covers**: FR-009

### Overview

Prove the skills' side agrees with the samples, and release 0.14.0.

### Changes Required:

#### 1. Bash state model

**File**: `scripts/validate-orchestration-evals.sh`

**Intent**: A `change_state` model function over the contract's inputs (plan present, Progress valid, Automated pending, any row done, Manual pending, snapshot current, evidence) plus CS cases, each tied to one sample change: the case passes only when the model returns the expected state, the contract clauses are still in `change-state.md`, and that sample's `expected-status.tsv` has the same state for that change.

**Contract**: One CS case per state at least; the existing `derive_change_state` and VF/MR cases stay.

#### 2. Eval case rows

**File**: `skills/sdd-project-run/references/eval-cases.md`

**Intent**: Add `CS-01`… rows naming each case, its sample and expected state.

**Contract**: Same table shape as the existing case groups.

#### 3. Agent scenario

**File**: `fixtures/scenarios/help-reports-change-state/` (new), `fixtures/scenarios/README.md`, a test in `cli/test/` or `scripts/agent-checks/test/`

**Intent**: `/sdd-help` without the CLI (no `node`/`specbound` in `allowed_tools`) reports the state of a change copied from `fixtures/status/lifecycle` and recommends its next command, writing nothing.

**Contract**: Checks: an output pattern with the expected state and next command, and `no-writes`; 3 runs, all must pass. A test asserts the workspace's change folder equals the sample's byte for byte, so the scenario cannot drift from the shared sample. README gets a table row and a paragraph. CI runs only `--dry-run`; live runs are on demand.

#### 4. Release

**File**: `package.json`, `.claude-plugin/plugin.json`, `skills/sdd-cli/scripts/specbound.mjs`

**Intent**: Bump to 0.14.0 and rebuild the bundle in the same commit as the user-visible skill change.

**Contract**: Both versions equal; `npm run check:bundle` passes.

### Success Criteria:

#### Automated Verification:

- `bash scripts/validate-orchestration-evals.sh` passes, with every CS case reported ok
- `bash scripts/validate-structure.sh` passes
- `npm ci && npm run typecheck && npm test && npm run check:bundle && npm run check:offline` passes
- `npm run eval:agents -- --dry-run` passes and lists `help-reports-change-state`
- `node skills/sdd-cli/scripts/specbound.mjs validate --change cli-change-status --json` exits 0

#### Manual Verification:

- `npm run eval:agents -- help-reports-change-state` passes 3 of 3 (live, on demand)
- `/plugin update` from a local marketplace picks up 0.14.0 and `status` runs from the plugin bundle

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful.

---

## Testing Strategy

### Unit Tests:

- State function: each state row, first-match order (e.g. a status claiming `impl_reviewed` with a pending Automated row is `in-progress` with note `status-ahead`), each snapshot reason, both `review:` path forms, factory-log run selection, PENDING counting, unreadable files.
- Progress parser: Automated/Manual split, steps outside a subsection, repeated or malformed steps.

### Integration Tests:

- Sample test over `fixtures/status/*` through the committed bundle.
- Contracts test: states and notes tables equal the CLI's maps; every code used in an expected file.
- Bash model CS cases tied to the same expected files.

### Manual Testing Steps:

1. Run `node skills/sdd-cli/scripts/specbound.mjs status` in this repo and in a copied per-app sample.
2. Edit a sample change's `verified_verdict` and confirm the state drops to `needs-verification` with `verdict-mismatch`.
3. Run `/sdd-help` live with and without the CLI reachable and compare the reported state.

## Performance Considerations

`status` reads only `change.md`, `plan.md`, one review file or factory log per change, and the roadmaps; no deep walk beyond what `validate` already does. No budget beyond "instant on this repo".

## Migration Notes

None: read-only, no file format changes. Folders without tracing and changes without snapshot fields get a state (FR-015); a legacy `impl_reviewed` without fields is `needs-verification`, as the freshness contract already says.

## References

- Roadmap item: `context/foundation/sdd-core/roadmap.md` (S-07)
- PRD: `context/foundation/sdd-core/prd.md` (FR-009, FR-015)
- CLI base plan: `context/archive/2026-12-12-cli-base/plan.md`
- Tracing format plan (sample reservation): `context/archive/2026-12-08-requirement-tracing-format/plan.md:39`
- Similar implementation: `cli/src/commands/validate.ts`, `cli/test/structure-samples.test.ts`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Change-state contract and samples

#### Automated

- [x] 1.1 Every state, note and reason code in `change-state.md` appears in at least one `fixtures/status/*/expected-status.tsv` — 1797a56
- [x] 1.2 `bash scripts/validate-structure.sh` passes — 1797a56
- [x] 1.3 `bash scripts/validate-orchestration-evals.sh` passes — 1797a56

#### Manual

- [x] 1.4 Each expected line derived by hand from the contract, with no row matching ambiguously — 1797a56
- [x] 1.5 States and next commands read correctly against `sdd-run` Step 2 and `project-state.md` §2 — 1797a56

### Phase 2: `specbound status` command

#### Automated

- [x] 2.1 Type checking passes: `npm run typecheck` — f08556f
- [x] 2.2 Tests pass, including the status sample and contract tests: `npm test` — f08556f
- [x] 2.3 Bundle matches source: `npm run check:bundle` — f08556f
- [x] 2.4 Offline guard passes: `npm run check:offline` — f08556f
- [x] 2.5 `status --json` exits 0 in this repo and lists `cli-change-status` — f08556f

#### Manual

- [x] 2.6 Text output of `status` in this repo is readable and its next commands make sense — f08556f
- [x] 2.7 `status --change cli-change-status` and `status` on a copied `old-per-app` sample give the expected lines — f08556f

### Phase 3: Skills and docs

#### Automated

- [x] 3.1 `bash scripts/validate-structure.sh` passes, with the new section's checks reported — d543b13
- [x] 3.2 `bash scripts/validate-orchestration-evals.sh` passes — d543b13
- [x] 3.3 `npm test` passes — d543b13

#### Manual

- [x] 3.4 Re-read the changed skills and contracts end to end: no rule stated twice, links resolve — d543b13
- [x] 3.5 `/sdd-help` live reports `cli-change-status` with the CLI's state and next command — d543b13

### Phase 4: Parity guards and release

#### Automated

- [x] 4.1 `bash scripts/validate-orchestration-evals.sh` passes, with every CS case reported ok — a4ad93d
- [x] 4.2 `bash scripts/validate-structure.sh` passes — a4ad93d
- [x] 4.3 `npm ci && npm run typecheck && npm test && npm run check:bundle && npm run check:offline` passes — a4ad93d
- [x] 4.4 `npm run eval:agents -- --dry-run` passes and lists `help-reports-change-state` — a4ad93d
- [x] 4.5 `specbound validate --change cli-change-status --json` exits 0 — a4ad93d

#### Manual

- [x] 4.6 `npm run eval:agents -- help-reports-change-state` passes 3 of 3 (live, on demand) — a4ad93d
- [x] 4.7 `/plugin update` picks up 0.14.0 and `status` runs from the plugin bundle — a4ad93d
