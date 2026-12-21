<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Report the state of changes from the CLI

- **Plan**: context/changes/cli-change-status/plan.md
- **Scope**: Full plan (4 of 4 phases), commits 1797a56..66aebde
- **Date**: 2026-12-21
- **Verdict**: APPROVED
- **Findings**: 0 critical, 2 warnings, 6 observations

Fresh full review after the fixes of the first review (`reviews/impl-review-1.md`, NEEDS ATTENTION; fixed in 66aebde). Dimensions with only observations stay PASS. The person chose "Save report only": findings stay PENDING for a follow-up.

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | PASS    |
| Scope Discipline    | PASS    |
| Safety & Quality    | WARNING |
| Architecture        | PASS    |
| Pattern Consistency | PASS    |
| Success Criteria    | PASS    |
| Requirements        | PASS    |

## Requirements

| ID     | Priority  | Verdict | Evidence | Record |
| ------ | --------- | ------- | -------- | ------ |
| FR-009 | must-have | BUILT   | code: cli/src/commands/status.ts:86-110, cli/src/state.ts:245-266, cli/src/main.ts:21, skills/sdd-run/references/change-state.md (States), skills/sdd-help/SKILL.md:247; test: cli/test/status.test.ts:103-365, cli/test/status-samples.test.ts:16-60, cli/test/contracts.test.ts:127-166, scripts/validate-orchestration-evals.sh:297-330 | none |
| FR-015 | must-have | BUILT   | code: cli/src/state.ts:218-297, cli/src/plan.ts:55,83-89, cli/src/commands/status.ts:33; test: cli/test/status-samples.test.ts:20-35 (old-flat, old-per-app), cli/test/status.test.ts:170,352, scripts/validate-orchestration-evals.sh:322 (CS-12) | none |

Missed must-haves: none

## Document checks (specbound validate)

No findings for this change (tracing: pass, structure: pass). A pass means no gaps were found in the documents. It never means that the code is built.

## Success criteria (rerun 2026-12-21)

validate-structure exit 0; validate-orchestration-evals exit 0 (CS-01..CS-15 ok); npm ci, typecheck, 245 of 245 tests; check:bundle (0.14.0) and check:offline pass; eval:agents --dry-run lists 6 scenarios; `status --json` and `validate --change cli-change-status --json` exit 0. One reviewer's run hit a timing flake in scripts/agent-checks/test/runner.test.ts:353 (outside this change); it passed on re-run and in the main run.

## Verification snapshot

Fingerprint scope: the literal `**File**:` paths of the plan's Changes Required, plus every path of the commits that Progress names (1797a56, f08556f, d543b13, a4ad93d), excluding `context/` (132 paths; the paths of 66aebde are all inside it). Stream: for each path in byte order, `<path>\0<sha256 of its content, or MISSING>\n`; the fingerprint is the sha256 of that stream.

## Findings

### F1 — An unlistable foundation/ still hides every change

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: cli/src/state.ts:108 (caught at cli/src/commands/status.ts:44-48)
- **Detail**: `listFolder(foundation)` is outside the try/catch that turns an unreadable roadmap into a warning. `chmod 000 context/foundation` gives a root error ("foundation cannot be listed (EACCES)"), no changes, exit 2, against change-state.md:18 ("hides no change") and sdd-cli/SKILL.md:246.
- **Fix**: Catch the listFolder failure in `roadmapLinks`, pass it to `skipped(...)`, return no links; add a test next to "an unreadable roadmap is a warning".
- **Decision**: PENDING

### F2 — U+2028 in a Verdict line can let a later verdict win

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: cli/src/state.ts:85; cli/src/plan.ts:6-7
- **Detail**: `VERDICT_LINE = /^- \*\*Verdict\*\*: (.*)$/` skips a first Verdict line with U+2028 in it, so a later `- **Verdict**: APPROVED` decides; the contract reads the first Verdict line (should be `verdict-mismatch`). Errs toward positive, needs crafted content. `PHASE_HEADING` and `PROGRESS_PHASE` have the same hole (validate agrees there).
- **Fix**: `[^\n]*` in all three regexes, with a test for the Verdict case.
- **Decision**: PENDING

### F3 — Two contract sentences read against the rules

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: skills/sdd-run/references/change-state.md:30; skills/sdd-run/references/verification-freshness.md:44
- **Detail**: (1) "Manual steps never hold a change back from verification", while `manual-pending` ranks above `needs-verification` without a current snapshot. (2) freshness.md says a factory-log verdict comes from the run's "closing" Verification line; change-state.md:56 and state.ts read the first one.
- **Fix**: (1) "never make a snapshot stale"; (2) "first" in both.
- **Decision**: PENDING

### F4 — running-the-cli.md §6 and change-state.md leave cases unstated

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: skills/sdd-cli/references/running-the-cli.md:112-118; skills/sdd-run/references/change-state.md:55,104
- **Detail**: What to report on exit 2 `change-not-found`; whether a partial run prints the fallback sentence; "step 4" is ambiguous (§6 has its own step 4); no-`.git` fallback to the current folder unstated; the §2 mapping omits `unplanned`, `plan-invalid`, `unreadable`.
- **Fix**: One sentence each.
- **Decision**: PENDING

### F5 — Record check: JS realpath and an unresolved read

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: cli/src/state.ts:353-369
- **Detail**: `fileInside` uses `realpathSync` (not `.native`, unlike roots.ts and select.ts), so a wrong-case path on macOS is `source-missing` (safe direction); the read uses the unresolved path, leaving a check-then-read race that needs local write access.
- **Fix**: `.native`, and read the resolved path that passed the check.
- **Decision**: PENDING

### F6 — Text output passes bidi controls and U+2028 from step titles

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: cli/src/output.ts:101 via cli/src/commands/status.ts:74
- **Detail**: `printable` escapes only C0/C1; `status` is the first command that echoes free text from user files.
- **Fix**: Also escape U+2028/9, U+200E/F, U+202A–E, U+2066–9.
- **Decision**: PENDING

### F7 — Roadmap links use a looser table rule than the one cited

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: cli/src/state.ts:121
- **Detail**: `roadmapLinks` needs only `ID` and `Change ID`; the cited "Roadmap" rule needs `ID`, `Change ID`, `PRD refs`, `Status`, and tracing.ts:155-175 already reads it.
- **Fix**: Reuse `roadmapItems`, or require all four columns.
- **Decision**: PENDING

### F8 — Sample test and test gaps

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: cli/test/status-samples.test.ts:28; cli/test/status.test.ts
- **Detail**: The sample test depends on `os.tmpdir()` having no `.git` above it; no test that `status` exits 2 for an unreadable root; with `--root`, an unsearchable change folder vanishes without a warning (documented as "treated as absent").
- **Fix**: Pass `--dir` in the sample test; add an unreadable-root test.
- **Decision**: PENDING
