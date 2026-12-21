<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Report the state of changes from the CLI

- **Plan**: context/changes/cli-change-status/plan.md
- **Scope**: Full plan (4 of 4 phases)
- **Date**: 2026-12-21
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical, 4 warnings, 6 observations

Triage was delegated by the user ("triage on my behalf"). Fixes edited code, contracts and the plan, so this verdict is about the code before triage; a fresh full review is needed.

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | WARNING |
| Scope Discipline    | PASS    |
| Safety & Quality    | WARNING |
| Architecture        | PASS    |
| Pattern Consistency | PASS    |
| Success Criteria    | WARNING |
| Requirements        | PASS    |

## Requirements

| ID     | Priority  | Verdict | Evidence | Record |
| ------ | --------- | ------- | -------- | ------ |
| FR-009 | must-have | BUILT   | code: cli/src/commands/status.ts:97-121, cli/src/state.ts:236-257, cli/src/main.ts:21, skills/sdd-run/references/change-state.md (States), skills/sdd-help/SKILL.md:247; test: cli/test/status-samples.test.ts:20-35, cli/test/status.test.ts:103, cli/test/contracts.test.ts:148, scripts/validate-orchestration-evals.sh:297-328 | none |
| FR-015 | must-have | BUILT   | code: cli/src/state.ts:185-288, cli/src/plan.ts:86, cli/src/commands/status.ts:33; test: cli/test/status-samples.test.ts:20-35 (old-flat, old-per-app), scripts/validate-orchestration-evals.sh:322 (CS-12), cli/test/status.test.ts:170, cli/test/validate.test.ts:161-180 | none |

Missed must-haves: none

## Document checks (specbound validate)

No findings for this change (tracing: pass, structure: pass). A pass means no gaps were found in the documents. It never means that the code is built.

## Success criteria (rerun 2026-12-21)

validate-structure exit 0; validate-orchestration-evals exit 0 (CS-01..CS-15 ok); npm ci, typecheck, 243 of 243 tests, check:bundle (0.14.0), check:offline; eval:agents --dry-run lists 6 scenarios; status --json exit 0; validate --change cli-change-status exit 0. After triage: the same checks pass, with 245 of 245 tests.

## Findings

### F1 — review: source can point anywhere on disk

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: cli/src/state.ts:339-346
- **Detail**: `selectRecord` resolved `review:<path>` with `path.resolve` against the repo root, then the change folder, accepting absolute paths, `..` and symlinks, and read the target whole. Output then revealed whether any file on the machine exists, is UTF-8, and has a `- **Verdict**:` line (e.g. `review:/bin/ls` gave `unreadable — Fix /bin/ls`; a `../outside` review gave `verified`).
- **Fix**: Reject absolute paths; require the realpath of each candidate inside its base (repo root, or change folder; the same for `factory-log.md`); otherwise the record is missing (`source-missing`). State it in change-state.md and verification-freshness.md; add a test.
- **Decision**: FIXED — `fileInside` in cli/src/state.ts; contract bullet under "Selecting the record"; sentence in verification-freshness.md; test "a record outside its base is missing: absolute paths, .. and symlinks". Confirmed the 0.14.0 bundle at HEAD reported `verified` for a `../outside` review and the fixed one reports `needs-verification`.

### F2 — One unreadable roadmap hides every change in the root

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: cli/src/commands/status.ts:36-46, cli/src/state.ts:110
- **Detail**: A non-UTF-8 roadmap made the whole root `error: unreadable-file`, with no changes and exit 2, although change-state.md says the roadmap link never changes a state. running-the-cli.md §6 step 3 ("report the other roots") could never apply, because step 5 treated any exit 2 as "did not run".
- **Fix A ⭐ Recommended**: An unreadable roadmap is a warning, its links are left out, and the root keeps its changes; steps 3 and 5 agree (by hand only for a failed root).
- **Fix B**: Keep exit 2 and document it.
- **Decision**: FIXED via Fix A — `roadmapLinks` reports the file through a callback, and `status` adds an `unreadable-file` warning. The test was rewritten ("an unreadable roadmap is a warning…"). Updated: change-state.md Inputs, sdd-cli SKILL.md (root errors, warning codes), running-the-cli.md §6 steps 3 and 5.

### F3 — State order differs from the plan; plan never amended

- **Severity**: ⚠️ WARNING
- **Impact**: 🔬 HIGH — architectural stakes; think carefully before deciding
- **Dimension**: Plan Adherence
- **Location**: skills/sdd-run/references/change-state.md:67-83,102
- **Detail**: The plan put `manual-pending` before the verification states; the build puts `needs-triage` and `verified` first (matches project-state.md §2, accepted at check 1.5, pinned by CS-10 and the scenario). The plan text was never amended, and change-state.md claimed `/sdd-run` Step 2 agrees, while Step 2 presents pending Manual rows before it acts on a current snapshot.
- **Fix A ⭐ Recommended**: Keep the order; add a plan addendum and reword change-state.md to name the `/sdd-run` difference.
- **Fix B**: Restore the plan's order.
- **Decision**: FIXED via Fix A — addendum at the end of "Critical Implementation Details" in plan.md (also notes the reason-code differences: `source-invalid` folded into `field-invalid`, `automated-pending` added); change-state.md "Why this order" and the `/sdd-run` mapping bullet now name the difference.

### F4 — Shared Progress regex changed validate's findings

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: cli/src/plan.ts:10
- **Detail**: `STEP` moved from `… \S/` to `… (\S.*)$/`; `.` does not match U+2028/U+2029, so such a title became `step-malformed` in validate and `plan-invalid` in status. The Phase 2 contract said validate's findings stay unchanged.
- **Fix**: Use `(\S[^\n]*)$` and add a test.
- **Decision**: FIXED — regex changed with a comment; test "a step title with U+2028 in it is still a step" covers both status and validate.

### F5 — Check 4.7 has no evidence on this machine

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: context/changes/cli-change-status/plan.md:429
- **Detail**: ~/.claude/plugins/installed_plugins.json shows specbound 0.12.0 from the GitHub marketplace (last updated 2026-12-15), and 0.14.0 is not on main.
- **Fix**: Record how 4.7 was checked, or recheck after merge.
- **Decision**: ACCEPTED — the user confirmed 4.7 in session on 2026-12-18; the method was not recorded. Recheck `/plugin update` once the branch is merged.

### F6 — A non-regular record is source-missing; contract said unreadable

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: cli/src/state.ts:342-349
- **Detail**: A `factory-log.md` that is a folder or FIFO gave `source-missing`, while the `unreadable` row covered a record that "exists but is not a … regular file".
- **Fix**: Align the contract wording.
- **Decision**: FIXED — `unreadable` row now: "`change.md` or `plan.md` exists but is not a readable UTF-8 regular file, or the selected record is a regular file that can't be read or is not UTF-8"; "Selecting the record" says a non-regular file counts as no record. CS-01's quoted clause updated.

### F7 — With --root, review: paths resolve against the folder you run from

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: cli/src/select.ts:93
- **Detail**: With `--root` into another repository, a repository-relative `review:` path resolves against the wrong repository.
- **Fix**: Document it.
- **Decision**: FIXED — documented in the `status --help` usage, sdd-cli SKILL.md and change-state.md "Selecting the record".

### F8 — Small doc and validator gaps

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: skills/sdd-cli/SKILL.md:262; skills/sdd-run/references/verification-freshness.md:19; scripts/validate-structure.sh:692
- **Detail**: The warning-codes list omitted `status`; the freshness example showed the legacy `review:reviews/impl-review.md`; §22 printed "ok" after an error.
- **Fix**: Name `status`, use the repo-relative example, and print ok only when nothing failed.
- **Decision**: FIXED.

### F9 — Scenario's `\bverified\b` check also matches "not verified"

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: fixtures/scenarios/help-reports-change-state/scenario.json
- **Detail**: Weak check; the `/sdd-mr` next-move check carried the signal.
- **Fix**: Tighten the pattern.
- **Decision**: FIXED — pattern `done-manual-open\W+verified\b`, checked against all three saved outputs of the passing batch (all match); README paragraph notes it.

### F10 — next commands built from unchecked folder names

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: cli/src/state.ts:238-256
- **Detail**: A folder name with spaces or shell characters goes unquoted into `next`.
- **Fix**: Quote it, or flag an invalid ID.
- **Decision**: SKIPPED — low risk: the names are the repository's own folders, and `next` is shown, never run, by the CLI.
