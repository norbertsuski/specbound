# Report Uncovered Requirements (`specbound validate`) Implementation Plan

## Overview

Roadmap item S-02 (`context/foundation/sdd-core/roadmap.md`), the project's north star. It adds `specbound validate`, the first CLI command that can find problems (exit 1). It runs two families of checks on a `context/` folder:

- **tracing**: the version-1 contract in `skills/sdd-shape/references/requirement-tracing.md`, ported from the Python test aid. It reports every requirement with no coverage and every ID that no longer matches the PRD or roadmap.
- **structure**: a new contract for the formats the skills already write (`change.md`, `plan.md`, `roadmap.md`, PRDs, `.sdd.yml`). A rule is an error only when a skill already stops on it or misreads it.

`/sdd-plan`, `/sdd-plan-review` and `/sdd-impl-review` call it, and print the FR-016 "Skipped …" line when the CLI is missing. The Python checker is retired. Results say what was checked and never claim the code is built.

## Current State Analysis

- The tracing rules are complete and settled: `skills/sdd-shape/references/requirement-tracing.md` (opt-in, reading rules, projects, changes, plans, 22 result codes, overall result). Its status line (`:7-9`) still says "No command checks them yet".
- `scripts/validate-tracing-samples.py` (672 lines) implements the whole contract. Its docstring (`:6-8`) says to retire it once the S-02 CLI passes the same samples. It also guards that the contract's code table equals its `CODES` (`:607-625`) and that key sentences stay in the contract (`KEY_SENTENCES`, `:80-116`).
- 17 hand-written samples in `fixtures/tracing/`, each with `context/sdd.yml` (marker without the dot) and `expected-tracing.tsv`. `fixtures/tracing/README.md` defines the TSV format and the copy-and-rename procedure.
- The CLI base (F-02): `cli/src/main.ts` (routing, `Command` list `:17`), `cli/src/output.ts` (exit codes 0/1/2, `EXIT_PROBLEMS` reserved for this command, one JSON document with `schema_version: 1`), `cli/src/roots.ts` (`discover()`, `searchStart()`, `byteOrder()`), `cli/src/commands/roots.ts`. Tests run the committed bundle (`cli/test/helpers.ts`: `run`, `runJson`, `makeTree`). The bundle is `skills/sdd-cli/scripts/specbound.mjs`, rebuilt by `npm run bundle` and checked by `npm run check:bundle`.
- `skills/sdd-cli/references/running-the-cli.md` already defines lookup order, the version check, exit-code reading and the "Skipped …" sentence. No skill calls the CLI yet.
- `/sdd-plan-review` already checks coverage and Progress↔Phase consistency in prose (`skills/sdd-plan-review/SKILL.md:48-60`).
- This repo's own `context/` opted in on 2026-12-13 (`context/.sdd.yml`) and passes the Python checker today.
- F-01 left three points for S-02 (`context/archive/2026-12-08-requirement-tracing-format/follow-ups/review-fixes.md`): samples for untested rules (F3), an unclosed code block hides requirements (F4), an unreadable file must not give the `fail` exit code (F5).
- The format rules for structural checks are scattered across skills (inventory below in Key Discoveries), and some contradict each other.

## Desired End State

- `specbound validate [--root <path>] [--change <id>] [--dir <path>] [--json]` checks every context root that `roots` finds, or the one named by `--root`. With `--change <id>` it lists, and sets the exit code from, only the findings on that change's files.
- Exit 0: no errors. Exit 1: at least one error. Exit 2: the check did not run (usage error, `--change` matches no change, a file that can't be read or isn't UTF-8). Never 1 for a check that didn't run.
- Every result shows, per root: the layout, the tracing state (`not-checked`, `pass`, `fail`, with format version and opt-in date), the structure result, counts of what was read, the findings, and the sentence that a pass means no gaps were found in the documents, not that the code is built.
- `npm test` runs every `fixtures/tracing/` sample and every `fixtures/structure/` sample through the bundle and matches the hand-written expected results byte for byte.
- `scripts/validate-tracing-samples.py` is gone; CI, `validate-structure.sh` and `CLAUDE.md` no longer mention it.
- `/sdd-plan`, `/sdd-plan-review` and `/sdd-impl-review` run `validate --change`, report its findings without asking anything new, and say "Skipped …" when the CLI is missing.
- `specbound validate` on this repo exits 0, and CI's install smoke test runs it.

Verify: `npm test`, `npm run check:bundle`, the three repo validators, and `node skills/sdd-cli/scripts/specbound.mjs validate --json` from the repo root.

### Key Discoveries:

- `change.md` keys and the status vocabulary (`new → preparing → planned → plan_reviewed → implementing → implemented → impl_reviewed → archived`) are exact in `skills/sdd-new/SKILL.md:89-111`; status also moves backwards (`skills/sdd-run/references/verification-freshness.md:11`), so only the value is checkable, never the transition. `impl_reviewed` needs the four `verified_*` keys (`verification-freshness.md:15-25`). `/sdd-archive` stops when `created` is missing or malformed (`skills/sdd-archive/SKILL.md:64`).
- `plan.md`: `## Phase N:` headings, optional `**Depends on**:` (`Phase X[, Phase Y]` or `—`; `/sdd-run` stops on an unknown phase or a cycle, `skills/sdd-run/references/strategy-selection.md:9,21`), exactly one `## Progress` with `### Phase N: <name>` matching the body and step lines `- [ ] N.M <title>` (`skills/sdd-plan/references/progress-format.md:7-72`). Plans from before the Automated/Manual split stay valid (`skills/sdd-archive/SKILL.md:104`).
- `roadmap.md`: At a glance columns, `F-NN`/`S-NN` IDs, Prerequisites that must exist and be acyclic, item statuses (`skills/sdd-roadmap/SKILL.md:389-636`). `/sdd-project-run` derives the next item from the table and the prerequisites (`skills/sdd-project-run/references/project-state.md:36-57`).
- PRD frontmatter and section order by `context_type`: `skills/sdd-shape/references/prd-schema.md:70-317`. `.sdd.yml` allowed keys and "no `audience`": `skills/sdd-shape/references/context-resolution.md:14-44,87`.
- Contradictions to accept, not fix (decision "accept what skills write"): roadmap `status: archived` written by `/sdd-archive-project` (`:141-144`) beside the `draft|active|locked` template; item statuses `planning` and `in-progress` are reserved (`sdd-roadmap/SKILL.md:50,613`); `[x]` rows without a SHA are valid mid-phase; `archived_at` is an ISO datetime while other dates are `YYYY-MM-DD`; `project-state.md:26,59` ignores `ready`/`proposed` labels, so label rules can only warn.
- `fixtures/tracing/README.md` foresees "another kind of check adds its own `expected-<check>.tsv`". Tracing samples are deliberately minimal (a `change.md` may have only the tracing keys), so structural expectations there would be noise: structure gets its own `fixtures/structure/`.
- `cli/src/output.ts` says `node:` builtins are imported as namespaces so an old Node fails the version check, not linking; new modules must follow it.
- `validate-structure.sh` section 16 (`:426-433`) requires the Python step in CI; it must change with the retirement.

## What We're NOT Doing

- No `--strict` option (warnings that fail): S-05 decides CI semantics.
- No checks of code or tests against requirements, no waivers (S-03).
- No `own`/`none` authoring flow in skills (S-04); the CLI only checks those forms as the contract already says.
- No CI recipe for users' repos (S-05). The sdd-cli docs show the one-line install that already exists.
- No transition rules for `status` (backward moves are allowed), no "step titles never change" rule (needs history), no fingerprint verification (needs hashing the code).
- No skill edits to settle the format contradictions; the contract accepts every value a current skill writes or reserves.
- No `/sdd-impl-review-ci`, `/sdd-implement` or `/sdd-run` wiring.
- No checks inside `archive/` or `foundation/archive/`.
- No changes to the sibling `sdd-pm-toolkit`.

## Implementation Approach

Write the rules first, then the code, as F-01 did: contracts and hand-written expected results in Phase 1, so every later phase is a port that the samples judge. The tracing port comes before structure because it has a complete contract and samples already, and because it fixes the command's shape (roots, `--change`, counts, exit codes) that structure then plugs into. Each check family is a module that reads files through one shared Markdown/YAML reader (fences, comments, sections, frontmatter, first-key-wins), so both families read files identically. The Python checker is removed only once both contracts' guards (code tables, key sentences) live in the CLI tests. Skills are wired last, against a finished JSON shape, and the release dogfoods the command on this repo.

## Critical Implementation Details

**State sequencing.** Tests run the committed bundle, so every phase that edits `cli/src` must run `npm run bundle` before `npm test`, and commit the bundle with the source (`npm run check:bundle` fails otherwise).

**Exit codes.** A file that can't be read, or isn't UTF-8, stops that root with an error and gives exit 2 for the whole run, even when another root failed (F-01 F5). Exit 1 only ever means "checked and found an error". An unexpected exception keeps the existing `internal-error` → exit 2 path.

**Finding identity.** Within one check, a finding is unique by (severity, code, file, ID); the TSV used by samples drops `line` and `message`, so those fields can never make an expected result flaky.

## Phase 1: Contracts and samples

**Covers**: FR-010, FR-015

### Overview

Write down every rule the command will enforce, with hand-written expected results, before any code. Closes F-01 follow-ups F3 and F4 in the tracing contract.

### Changes Required:

#### 1. Tracing contract amendments

**File**: `skills/sdd-shape/references/requirement-tracing.md`

**Intent**: Close F-01 F3/F4 and update the status line, without changing the meaning of any existing rule (format version stays 1, as "Compatibility" allows for added findings).

**Contract**:
- Status line: from 0.10.0, `specbound validate` checks these fields (the `sdd-cli` skill documents it).
- Reading files: a `\|` inside a table cell is text, not a column separator.
- New code `code-block-unclosed` (warning, on the Markdown file, no ID): a fenced code block that is never closed. The reading rule is unchanged (it still runs to the end of the file); the finding makes the hidden part visible. Reported for every PRD, roadmap, `change.md` and `plan.md` that tracing reads.
- Results table gets the new row; nothing else changes.

#### 2. Tracing samples

**Files**: `fixtures/tracing/*` (new or extended samples), `fixtures/tracing/README.md`

**Intent**: Give F3's untested rules a sample, and F4's new finding one.

**Contract**: Samples (new folder or added files in an existing one, whichever keeps each sample's single point clear) for: a change in no roadmap whose `project_slug` names an untraced project; `Priority: Nice-to-have` with a capital; `\|` inside a `PRD refs` cell; an unclosed fence in a PRD hiding an FR after it. Expected results written by hand from the contract. README table gets a row per new sample, and says the CLI (not a script) now checks them.

#### 3. Structure contract

**File**: `skills/sdd-shape/references/context-format.md` (new)

**Intent**: One source of truth for the structural rules, written like `requirement-tracing.md`: what is read, each code, its severity and the reason, and the skill that writes the value. It links to the existing format sources instead of re-defining them, and re-uses the tracing contract's "Reading files" rules.

**Contract**:
- Scope: every context root, traced or not (FR-015: a rule is an error only when a skill already stops on it or misreads it, so an untouched old folder fails only when it is already broken for the skills). Never reads `archive/` or `foundation/archive/`. In a per-app root the rules run once per app's `CONTEXT_ROOT`.
- Severity rule stated once: **error** = a named skill stops or misreads; **warning** = anything else that deviates from what a skill writes; valid values = the union of what current skills write or reserve, each listed with its writer.
- Starting rule set (the phase may merge or rename codes, but every severity must follow the rule and name its source):

| Family | Code | Severity | When |
| --- | --- | --- | --- |
| change.md | `change-id-invalid` | error | `change_id` missing, not `^[a-z][a-z0-9]*(-[a-z0-9]+)*$`, or not the folder name |
| change.md | `status-invalid` | error | `status` missing or not one of the eight values |
| change.md | `created-invalid` | error | `created` missing or not a valid `YYYY-MM-DD` |
| change.md | `status-archived-active` | warning | `status: archived` outside `archive/` |
| change.md | `field-missing` | warning | `title`, `updated` or `archived_at` missing |
| change.md | `date-invalid` | warning | `updated`/`verified_at` not `YYYY-MM-DD`; `archived_at` neither `null` nor ISO UTC |
| change.md | `app-mismatch` | warning | `app:` in a flat root, or missing/different from the app folder in a per-app root |
| change.md | `verification-incomplete` | warning | `impl_reviewed` without all four `verified_*` keys in their formats |
| plan.md | `plan-no-phases` | error | no `## Phase N: ` heading |
| plan.md | `phase-duplicate` | error | a phase number used twice |
| plan.md | `depends-invalid` | error | `**Depends on**:` names a missing phase or the dependencies form a cycle |
| plan.md | `progress-missing` | error | no `## Progress`, or more than one |
| plan.md | `progress-mismatch` | error | Progress `### Phase N: <name>` list differs from the body's phases (number, name or order) |
| plan.md | `step-malformed` | error | a checkbox line in Progress that isn't `- [ ] N.M <title>` / `- [x] N.M <title>[ — <sha>]` with N its phase, or a repeated N.M |
| plan.md | `checkbox-outside-progress` | warning | `- [ ]` / `- [x]` in a phase block |
| plan.md | `progress-drift` | warning | status and checkboxes disagree, per the drift rules in `progress-format.md` |
| roadmap | `roadmap-table-missing` | error | no At a glance table with `ID`, `Change ID`, `Prerequisites` and `Status` columns |
| roadmap | `item-duplicate` | error | an item ID twice in the table |
| roadmap | `prerequisite-unknown` | error | an `F-NN`/`S-NN` in Prerequisites that is not an item |
| roadmap | `prerequisite-cycle` | error | prerequisites form a cycle |
| roadmap | `item-id-invalid` | warning | an item ID that isn't `F-NN` or `S-NN` |
| roadmap | `item-status-invalid` | warning | not `proposed`, `ready`, `blocked`, `planning`, `in-progress` or `done` |
| roadmap | `frontmatter-invalid` | warning | a core key missing or outside its values (`status` includes `archived`) |
| roadmap, PRD | `section-order` | warning | a required `## ` section missing or out of order |
| PRD | `prd-version-mismatch` | warning | frontmatter `version` differs from the file-name version |
| PRD | `frontmatter-invalid` | warning | a required key missing or outside its values |
| .sdd.yml | `marker-key-unknown` | warning | a key other than `layout`, `tracing`, `tracing_since` |
| .sdd.yml | `marker-audience` | warning | `audience` in `.sdd.yml` (it belongs in `.sdd.local.yml`) |

- Result: `fail` when there is an error, otherwise `pass` (structure has no `not-checked`).
- Compatibility section: adding a rule that can fail an existing folder needs a release note; a new warning does not.

#### 4. Structure samples

**Files**: `fixtures/structure/README.md`, `fixtures/structure/<sample>/context/sdd.yml`, `…/expected-structure.tsv`

**Intent**: Hand-written expected results for every structure code, in the same TSV format and copy-and-rename procedure as tracing.

**Contract**: At least: a `clean` flat folder that passes; a `clean-per-app` folder; `old-folder` written by pre-tracing skills (no `project_slug`, plans without Automated/Manual, `[x]` without SHAs, roadmap `status: archived`, reserved item statuses) that passes with at most warnings; one sample per family with every error; one with every warning. Every code in the contract appears in at least one expected result. README mirrors `fixtures/tracing/README.md`, and states "never paste the tool's output into an expected result".

#### 5. Repo guidance

**File**: `CLAUDE.md`

**Intent**: Rule 5 ("Tracing rule changes") also covers `context-format.md` and `fixtures/structure/`.

#### 6. Python checker

**File**: `scripts/validate-tracing-samples.py`

**Intent**: Keep the checker in step with the amended tracing contract until Phase 5 retires it: its code-table guard (`:607-625`) fails as soon as the contract gains a row.

**Contract**: Add `code-block-unclosed` (warning) to `CODES` and report an unclosed fence once for each PRD, roadmap, `change.md` and `plan.md` that tracing reads. `\|` in a cell is already text (`:306`); no change there.

### Success Criteria:

#### Automated Verification:

- Python checker still passes with the amended tracing samples, after adding `code-block-unclosed` to its `CODES` and reading rules: `python3 scripts/validate-tracing-samples.py`
- Repo validators pass: `bash scripts/validate-structure.sh` and `bash scripts/validate-orchestration-evals.sh`
- No committed `.sdd.yml` under `fixtures/`: `git ls-files fixtures | grep -c '/\.sdd\.yml$'` prints 0

#### Manual Verification:

- Every structure code's severity names the skill that stops or misreads (errors) or the writer it deviates from (warnings)
- Every expected result was derived by hand from the contracts

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 2: `validate` command with the tracing check

**Covers**: FR-010, FR-015

### Overview

Port the tracing contract to TypeScript, add the `validate` command with its scope options, counts and exit codes, and run every tracing sample from `npm test`.

### Changes Required:

#### 1. Shared reader

**File**: `cli/src/read.ts` (new)

**Intent**: One implementation of the contract's "Reading files": UTF-8 with or without BOM (else a `CliError`-style "unreadable" that stops the root), visible lines without fences and comments (with the fence's start line when it never closes), sections by `## `, frontmatter and `.sdd.yml` keys (quotes, `# comment`, first key wins, empty/`null` handling), table cells with `\|` as text.

**Contract**: Pure functions over strings plus one `readText(path)`; imports `node:` builtins as namespaces.

#### 2. Tracing check

**File**: `cli/src/checks/tracing.ts` (new)

**Intent**: The contract's projects, roadmaps, changes, plans, order of checks and results, ported from `scripts/validate-tracing-samples.py` and judged by the contract where they differ.

**Contract**: `checkTracing(root: ResolvedRoot): CheckResult` where `CheckResult = { result: "pass" | "fail" | "not-checked", findings: Finding[], counts: Record<string, number> }` and `Finding = { check: "tracing" | "structure", severity: "error" | "warning" | "info", code, file, id: string | null, line?: number, message }`. `file` is relative to the context root, `/` separators. Findings sorted by byte order of the TSV form and unique by (severity, code, file, id).

#### 3. Command

**Files**: `cli/src/commands/validate.ts` (new), `cli/src/main.ts`, `cli/src/output.ts` (header comment: exit 1 is now returned by `validate`)

**Intent**: Register `validate`; resolve roots with `discover()` (or `--root`), run every check family per root (per app for a per-app root, one root result), filter by `--change`, print text or one JSON document, return the exit code.

**Contract**:
- Options: `--root <path>` (a folder with `.sdd.yml`; exit 2 `bad-root` otherwise), `--change <id>` (exit 2 `change-not-found` when no checked root has `changes/<id>/change.md`), `--dir` as in `roots`.
- Nested checkouts: without `--root`, `validate` skips a discovered root that lies inside a folder below the search root holding its own `.git` (a file, as in a git worktree such as `.claude/worktrees/<name>/`, or a folder, as in a nested clone or submodule). Each skipped root is listed in `warnings` (code `nested-checkout`, its path), never checked and never counted in the result. `roots` is unchanged. `--root` still checks such a root on purpose.
- `--change` keeps findings whose file is under `changes/<id>/`; the checks still read the whole root.
- JSON: `{ schema_version: 1, command: "validate", search_root, checks: ["tracing", …], change: <id>|null, result, roots: [ { path, layout, apps, result, tracing: { result, version, since }, structure: { result }, checked: { projects_traced, projects_untraced, roadmaps, changes_checked, changes_skipped, changes_exempt, plans }, findings: [Finding], error?: { code, message } } ], warnings, note }`. `note` is the fixed sentence that a pass means no gaps were found in the documents, not that the code is built. Overall `result`: `fail` if any root fails, else `pass`, or `not-checked` when no root was found.
- Text: one block per root (`<path>  <layout>  tracing: <state> (v1 since <date>)  structure: <result>`), a counts line, findings grouped by file (`error  plan-gap  FR-010`), then the note. Names escaped with `printable()`.
- Exit: 2 if any root has `error` or the run failed; else 1 if any root fails; else 0. With no roots: text says so, exit 0.

#### 4. Tests

**Files**: `cli/test/validate.test.ts`, `cli/test/tracing-samples.test.ts` (new), `cli/test/helpers.ts`

**Intent**: Run every `fixtures/tracing/` sample the way the README says (copy, rename the marker, run `validate --root … --json`), turn the tracing findings into the TSV form and compare with `expected-tracing.tsv` byte for byte. Test options, exit codes (including an unreadable and a non-UTF-8 file → 2, never 1), `--change`, per-app roots, multiple roots, a failing root inside a nested worktree (skipped with a `nested-checkout` warning, exit 0; checked with `--root`), text output and the note.

**Contract**: A helper `sampleToTsv(doc, check)` shared with Phase 3's structure tests.

#### 5. Docs

**File**: `skills/sdd-cli/SKILL.md`

**Intent**: Document `validate` (options, JSON shape, text form, exit codes, error codes `bad-root` and `change-not-found`, the `nested-checkout` warning) and drop "does not validate (yet)" (`:24`) and the description's "later versions also validate". Exit-code table (`:118`): exit 1 is now returned by `validate`.

### Success Criteria:

#### Automated Verification:

- Bundle rebuilt and fresh: `npm run bundle && npm run check:bundle`
- Type check passes: `npm run typecheck`
- CLI tests pass, including every tracing sample: `npm test`
- Offline guard passes: `npm run check:offline`
- Same answer as the Python checker on this repo: `node skills/sdd-cli/scripts/specbound.mjs validate --root context --json` gives `pass` and the same tracing findings as `python3 scripts/validate-tracing-samples.py context`
- Repo validators pass: `bash scripts/validate-structure.sh`, `bash scripts/validate-orchestration-evals.sh`, `python3 scripts/validate-tracing-samples.py`

#### Manual Verification:

- Text output of a failing sample reads clearly to a person and ends with the note
- A folder that has not opted in shows `tracing: not-checked` and exits 0

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 3: Structure check for `change.md` and `plan.md`

**Covers**: FR-010

### Overview

Add the `structure` family with the change and plan rules, judged by the structure samples.

### Changes Required:

#### 1. Structure check

**File**: `cli/src/checks/structure.ts` (new; may split into `structure/change.ts` and `structure/plan.ts`)

**Intent**: The change.md and plan.md rules of `context-format.md`, using the shared reader.

**Contract**: `checkStructure(root): CheckResult` with `check: "structure"` findings; `validate` adds `"structure"` to `checks` and fills `structure.result`. A `## Phase N:` heading is matched as the tracing contract matches it; `**Depends on**:` is read only between the heading and the phase's first `###`, like `**Covers**:`.

#### 2. Structure sample tests

**File**: `cli/test/structure-samples.test.ts` (new)

**Intent**: Run each `fixtures/structure/` sample and compare the structure findings with `expected-structure.tsv`. Samples whose expected results include roadmap/PRD/marker codes are marked to skip until Phase 4 and fail if still skipped after it (a list in the test, emptied in Phase 4).

#### 3. Docs

**File**: `skills/sdd-cli/SKILL.md`

**Intent**: Name the structure check and link `context-format.md`.

### Success Criteria:

#### Automated Verification:

- Bundle rebuilt and fresh: `npm run bundle && npm run check:bundle`
- Type check passes: `npm run typecheck`
- CLI tests pass, including the change/plan structure samples: `npm test`
- This repo still passes: `node skills/sdd-cli/scripts/specbound.mjs validate --json` exits 0
- Repo validators pass: `bash scripts/validate-structure.sh`, `bash scripts/validate-orchestration-evals.sh`, `python3 scripts/validate-tracing-samples.py`

#### Manual Verification:

- A plan whose `**Depends on**:` names a missing phase gives one clear `depends-invalid` error naming the phase

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 4: Structure check for roadmaps, PRDs and `.sdd.yml`

**Covers**: FR-010, FR-015

### Overview

Complete the structure family. Old folders that follow any current skill must pass with at most warnings.

### Changes Required:

#### 1. Remaining structure rules

**File**: `cli/src/checks/structure.ts` (or `structure/roadmap.ts`, `structure/prd.ts`, `structure/marker.ts`)

**Intent**: Roadmap (table, IDs, prerequisites and cycles, statuses, frontmatter, sections), PRD (version vs file name, frontmatter, sections by `context_type`; only the current PRD) and `.sdd.yml` rules from `context-format.md`.

**Contract**: Prerequisite IDs are the `F-NN`/`S-NN` tokens in the cell; other text in the cell is external state and never a finding. Roadmap table columns found by name with the tracing contract's cell rules.

#### 2. Sample tests

**File**: `cli/test/structure-samples.test.ts`

**Intent**: Empty the skip list; every structure sample runs.

### Success Criteria:

#### Automated Verification:

- Bundle rebuilt and fresh: `npm run bundle && npm run check:bundle`
- Type check passes: `npm run typecheck`
- CLI tests pass, with no skipped structure sample: `npm test`
- This repo still passes: `node skills/sdd-cli/scripts/specbound.mjs validate --json` exits 0
- Repo validators pass: `bash scripts/validate-structure.sh`, `bash scripts/validate-orchestration-evals.sh`, `python3 scripts/validate-tracing-samples.py`

#### Manual Verification:

- Run against the sibling `../sdd-pm-toolkit` (and any other real `context/` folder at hand): no error on a folder the skills wrote, and every warning is one a skill's own rule explains

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 5: Retire the Python checker

### Overview

Move the checker's contract guards into the CLI tests, then delete it and every reference to it.

### Changes Required:

#### 1. Contract guards

**File**: `cli/test/contracts.test.ts` (new)

**Intent**: Keep what the Python script guarded besides the samples: for both contracts, the code table equals the CLI's code→severity map, and every code appears in at least one expected result; the tracing key sentences stay in the contract.

**Contract**: The CLI exports its code→severity maps (one per family) for the test; the key sentences move verbatim from `KEY_SENTENCES`.

#### 2. Remove and repoint

**Files**: `scripts/validate-tracing-samples.py` (delete), `.github/workflows/validate.yml`, `scripts/validate-structure.sh` (section 16 and the header comment), `CLAUDE.md` (Layout, Validate, rule 5), `README.md` (contributor checks, `:353`), `cli/src/roots.ts` (`FLAT_LINE` comment, `:12`), `skills/sdd-shape/references/context-resolution.md` (`:46`, "The requirement-tracing checker uses this same rule"), `fixtures/tracing/README.md`, `skills/sdd-shape/references/requirement-tracing.md` (any mention)

**Intent**: Nothing references the script; the contracts job runs the two bash validators; the guard in section 16 now requires the cli job's `npm test` instead of the Python step.

### Success Criteria:

#### Automated Verification:

- No reference left outside the history in `context/`: `git grep -n "validate-tracing-samples" -- ':!context/'` prints nothing
- CLI tests pass, including the contract guards: `npm test`
- Repo validators pass: `bash scripts/validate-structure.sh` and `bash scripts/validate-orchestration-evals.sh`
- Removing a code row from either contract makes `npm test` fail (tried, then reverted)

#### Manual Verification:

- CI on the pull request shows the contracts job and every cli matrix job green

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 6: Skills call `validate`

**Covers**: FR-016, FR-018

### Overview

Wire the three skills through `running-the-cli.md`, so the check runs where the PRD flow expects it (step 4: "the CLI reports any requirement with no coverage") and is never silently skipped.

### Changes Required:

#### 1. CLI lookup reference

**File**: `skills/sdd-cli/references/running-the-cli.md`

**Intent**: Add a short "Running `validate` for one change" section that all three skills follow: needs specbound 0.10.0 or later; run `validate --root <CONTEXT_ROOT's root> --change <id> --json` from the project folder; how to summarise (errors first, then warnings, then the note; infos only when asked); never ask a new question because of a finding; on exit 2 or a missing CLI, print the "Skipped validating this change: …" sentence. On exit 2 the reason names the root's `error` (its code and the file it names), so one unreadable file anywhere in the root is easy to find and fix.

#### 2. `/sdd-plan`

**File**: `skills/sdd-plan/SKILL.md` (Step 5)

**Intent**: After `plan.md` and `plan-brief.md` are written, run the check and add its result to the hand-off. In a traced folder, compare with Step 4's "Uncovered requirements" result (`skills/sdd-plan/SKILL.md:432`): when the CLI reports a `plan-gap` that Step 4 did not, say so (it means one of them is wrong). Plain mode: one plain sentence. Asks nothing new (PRD guardrail).

#### 3. `/sdd-plan-review`

**File**: `skills/sdd-plan-review/SKILL.md`

**Intent**: The CLI's findings are added to, never replace, today's prose checks for requirement coverage and Progress↔Phase consistency. The prose checks always run, because the CLI has no code for several of them: near-miss `**Covers:**` / `Covers:` lines, the "What We're NOT Doing" reason that turns an uncovered must-have into a WARNING, every Success Criteria bullet having a Progress step, `## Progress` being at the bottom, and checkboxes outside Progress as CRITICAL. When the CLI ran, merge its findings with the prose findings by (code or check, ID): one finding per gap, keeping the review's own severity where the two differ (for example the NOT Doing downgrade), and say in the finding that the CLI agreed; a CLI finding with no prose match becomes its own finding (errors CRITICAL, warnings WARNING, under the existing dimensions); a prose finding the CLI did not report is noted as a disagreement. When the CLI is skipped, print the sentence and run the prose checks as before (FR-016).

#### 4. `/sdd-impl-review`

**File**: `skills/sdd-impl-review/SKILL.md`

**Intent**: Step 1 runs the check; the report gets a "Document checks (specbound validate)" block with the change's findings and the note. It never blocks approval on its own (S-03 decides blocking).

#### 5. Help and skill docs

**Files**: `skills/sdd-help/SKILL.md` (the `/sdd-cli` row, and the flow where planning hands off), `skills/sdd-cli/SKILL.md` (description and "When invoked directly": "validate my context folder" → `validate --json`), `skills/sdd-shape/references/tracing-in-skills.md` (point to the CLI as the check)

**Intent**: Every place that says the CLI only lists roots, or that no command checks tracing, now names `validate`. Paths stay relative (`../sdd-cli/...`) so copied folders in Codex and Cursor work (FR-018).

#### 6. Guard

**File**: `scripts/validate-structure.sh`

**Intent**: A check that the three skills link `running-the-cli.md` and print the "Skipped" sentence, so a later edit can't drop FR-016 silently.

### Success Criteria:

#### Automated Verification:

- Repo validators pass, including the new guard: `bash scripts/validate-structure.sh` and `bash scripts/validate-orchestration-evals.sh`
- Every new skill link resolves: `bash scripts/validate-structure.sh` link section reports no broken relative link
- CLI tests pass: `npm test`

#### Manual Verification:

- `/sdd-plan` on a scratch traced change with a must-have left uncovered shows the CLI's `plan-gap` in the hand-off and asks nothing extra
- With `../sdd-cli` renamed away and no `specbound` on PATH, `/sdd-plan-review` prints the "Skipped …" sentence and still runs its prose checks
- `/sdd-impl-review` shows the document-checks block and its verdict is unchanged by it

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 7: Release and dogfood

**Covers**: FR-018

### Overview

Ship v0.10.0 and make this repo's own CI run the command.

### Changes Required:

#### 1. Version

**Files**: `.claude-plugin/plugin.json`, `package.json`, `package-lock.json`, `skills/sdd-cli/scripts/specbound.mjs`

**Intent**: Minor bump to 0.10.0 (a user-visible command and skill behaviour); rebuild the bundle so `--version` matches.

#### 2. CI smoke test

**File**: `.github/workflows/validate.yml`

**Intent**: The install smoke test also runs `specbound validate --json` in the repo and fails on a non-zero exit, so this repo's `context/` stays valid and the installed command works.

#### 3. README and roadmap note

**Files**: `README.md`, `context/foundation/sdd-core/roadmap.md`

**Intent**: README's CLI section names `validate`. Roadmap: S-02's Backlog Handoff row `Ready for /sdd-plan` becomes `yes` now that it is planned (archive marks it done later; do not mark the item done here).

### Success Criteria:

#### Automated Verification:

- Versions agree: `bash scripts/validate-structure.sh` (version sync checks) and `node skills/sdd-cli/scripts/specbound.mjs --version` prints `0.10.0`
- Bundle fresh: `npm run check:bundle`
- CLI tests pass: `npm test`
- This repo validates clean: `node skills/sdd-cli/scripts/specbound.mjs validate --json` exits 0 with `result: pass`
- Orchestration evals pass: `bash scripts/validate-orchestration-evals.sh`

#### Manual Verification:

- After `/plugin update`, `/sdd-cli` "validate my context folder" runs `validate` on this repo and summarises it
- A Codex/Cursor-style copy (`cp -R skills/sdd-* <tmp>/skills/`) finds the bundle from `sdd-plan` through `../sdd-cli/scripts/specbound.mjs`

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Testing Strategy

### Unit Tests:

- Shared reader: BOM, non-UTF-8, nested and unclosed fences, `<!--` edge cases, first-key-wins, quoted values with `# comment`, `\|` in cells.
- Exit codes: 0/1/2 across one root, several roots, an unreadable root mixed with a failing one (→ 2).
- `--change`: filters findings and exit code; unknown ID → 2; the same ID in two roots reports both.
- Nested checkouts: a root under a folder with a `.git` file or folder is skipped with a `nested-checkout` warning unless named by `--root`.

### Integration Tests:

- Every `fixtures/tracing/` and `fixtures/structure/` sample through the committed bundle, byte-for-byte against the hand-written TSV.
- Contract guards: code tables ↔ CLI maps ↔ codes used in expected results; tracing key sentences.
- Install smoke test in CI runs `validate` on this repo.

### Manual Testing Steps:

1. `specbound validate` in this repo: one root, `tracing: pass (v1 since 2026-12-13)`, counts, the note, exit 0.
2. Copy `fixtures/tracing/incomplete` to a temp folder, rename the marker, run `specbound validate --root <copy>/context`: errors listed by file, exit 1.
3. Run against `../sdd-pm-toolkit`'s folders: no errors on skill-written files.
4. Plan a scratch change in a traced temp folder with `/sdd-plan`, leave a must-have uncovered, check the hand-off.
5. Hide `../sdd-cli` and check the "Skipped …" sentence in all three skills.

## Performance Considerations

The command reads every Markdown file in a root once; this repo has tens of files and the samples a handful, so no caching or concurrency. Keep reads synchronous like `roots.ts`.

## Migration Notes

- Folders that never opted in: tracing stays `not-checked`; structure runs, and fails only where a skill already breaks.
- The Python checker's command-line use (`python3 scripts/validate-tracing-samples.py path/to/context`) is replaced by `specbound validate --root path/to/context`.
- Users' CI is unaffected until they add the command (S-05).

## References

- Roadmap item: `context/foundation/sdd-core/roadmap.md` (S-02)
- Tracing contract: `skills/sdd-shape/references/requirement-tracing.md`
- F-01 follow-ups: `context/archive/2026-12-08-requirement-tracing-format/follow-ups/review-fixes.md`
- CLI base plan: `context/archive/2026-12-12-cli-base/plan.md`
- S-01 plan: `context/archive/2026-12-12-trace-requirements-to-plan/plan.md`
- Python reference: `scripts/validate-tracing-samples.py`
- OpenSpec's `validate` (structural, item or bulk scope, ERROR/WARNING/INFO, `--strict`), consulted for the command's shape

## Implementation addenda

Recorded after the implementation review (`reviews/impl-review.md`, 2026-12-14). These differences from the plan were kept on purpose:

- Structure contract (`context-format.md`) against the starting table in Phase 1:
  - `status-archived-active` is an **error**, because `/sdd-archive` stops on it.
  - A Progress phase whose name differs from the body is the warning `progress-name-differs`; `progress-mismatch` covers only numbers and order.
  - `progress-drift` is reported on `change.md`.
  - The new warning `marker-layout-invalid` exists, and `marker-key-unknown` treats `audience` as known because `marker-audience` covers it.
- `validate --change` also keeps the `.sdd.yml` findings, since they apply to every change.
- The result of a root, of a check and of the run can be `error` (the check did not run, exit 2). A root's `error.code` is `unreadable-file`, `unreadable-folder` or `unreadable-marker`.
- The text counts line is shown only for a root that opted in to tracing.
- The tracing contract also lets an untraced PRD give `code-block-unclosed`, says which files give it, and says in Compatibility that a new warning or info finding keeps version 1.
- `/sdd-plan` Step 5 fixes structure errors in the plan it just wrote and re-runs the check once; if errors remain, it reports them.
- `cli/test/read.test.ts` holds the shared reader's unit tests from the Testing Strategy.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Contracts and samples

#### Automated

- [x] 1.1 Python checker still passes with the amended tracing samples, after adding `code-block-unclosed` to its `CODES` and reading rules — 14ca5d2
- [x] 1.2 Repo validators pass — 14ca5d2
- [x] 1.3 No committed `.sdd.yml` under `fixtures/` — 14ca5d2

#### Manual

- [x] 1.4 Every structure code's severity names the skill that stops or misreads (errors) or the writer it deviates from (warnings) — 14ca5d2
- [x] 1.5 Every expected result was derived by hand from the contracts — 14ca5d2

### Phase 2: `validate` command with the tracing check

#### Automated

- [x] 2.1 Bundle rebuilt and fresh — d0d99ee
- [x] 2.2 Type check passes — d0d99ee
- [x] 2.3 CLI tests pass, including every tracing sample — d0d99ee
- [x] 2.4 Offline guard passes — d0d99ee
- [x] 2.5 Same answer as the Python checker on this repo — d0d99ee
- [x] 2.6 Repo validators pass — d0d99ee

#### Manual

- [x] 2.7 Text output of a failing sample reads clearly to a person and ends with the note — d0d99ee
- [x] 2.8 A folder that has not opted in shows `tracing: not-checked` and exits 0 — d0d99ee

### Phase 3: Structure check for `change.md` and `plan.md`

#### Automated

- [x] 3.1 Bundle rebuilt and fresh — 33f54dd
- [x] 3.2 Type check passes — 33f54dd
- [x] 3.3 CLI tests pass, including the change/plan structure samples — 33f54dd
- [x] 3.4 This repo still passes — 33f54dd
- [x] 3.5 Repo validators pass — 33f54dd

#### Manual

- [x] 3.6 A plan whose `**Depends on**:` names a missing phase gives one clear `depends-invalid` error naming the phase — 33f54dd

### Phase 4: Structure check for roadmaps, PRDs and `.sdd.yml`

#### Automated

- [x] 4.1 Bundle rebuilt and fresh — 43a3b06
- [x] 4.2 Type check passes — 43a3b06
- [x] 4.3 CLI tests pass, with no skipped structure sample — 43a3b06
- [x] 4.4 This repo still passes — 43a3b06
- [x] 4.5 Repo validators pass — 43a3b06

#### Manual

- [x] 4.6 Run against the sibling `../sdd-pm-toolkit` (and any other real `context/` folder at hand): no error on a folder the skills wrote, and every warning is one a skill's own rule explains — 43a3b06

### Phase 5: Retire the Python checker

#### Automated

- [x] 5.1 No reference left — f674085
- [x] 5.2 CLI tests pass, including the contract guards — f674085
- [x] 5.3 Repo validators pass — f674085
- [x] 5.4 Removing a code row from either contract makes `npm test` fail (tried, then reverted) — f674085

#### Manual

- [x] 5.5 CI on the pull request shows the contracts job and every cli matrix job green — efd4392

### Phase 6: Skills call `validate`

#### Automated

- [x] 6.1 Repo validators pass, including the new guard — 2dc11f5
- [x] 6.2 Every new skill link resolves — 2dc11f5
- [x] 6.3 CLI tests pass — 2dc11f5

#### Manual

- [x] 6.4 `/sdd-plan` on a scratch traced change with a must-have left uncovered shows the CLI's `plan-gap` in the hand-off and asks nothing extra — 2dc11f5
- [x] 6.5 With `../sdd-cli` renamed away and no `specbound` on PATH, `/sdd-plan-review` prints the "Skipped …" sentence and still runs its prose checks — 2dc11f5
- [x] 6.6 `/sdd-impl-review` shows the document-checks block and its verdict is unchanged by it — 2dc11f5

### Phase 7: Release and dogfood

#### Automated

- [x] 7.1 Versions agree — efd4392
- [x] 7.2 Bundle fresh — efd4392
- [x] 7.3 CLI tests pass — efd4392
- [x] 7.4 This repo validates clean — efd4392
- [x] 7.5 Orchestration evals pass — efd4392

#### Manual

- [x] 7.6 After `/plugin update`, `/sdd-cli` "validate my context folder" runs `validate` on this repo and summarises it — efd4392 (checked by loading the plugin from the branch with `--plugin-dir`; repeat with `/plugin update` after the merge)
- [x] 7.7 A Codex/Cursor-style copy (`cp -R skills/sdd-* <tmp>/skills/`) finds the bundle from `sdd-plan` through `../sdd-cli/scripts/specbound.mjs` — efd4392
