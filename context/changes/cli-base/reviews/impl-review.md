<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: CLI Base Implementation Plan

- **Plan**: context/changes/cli-base/plan.md
- **Scope**: Phases 1–4 of 4 (full plan; 4.4 waiting on CI, 4.5 after merge)
- **Date**: 2026-12-12
- **Verdict**: APPROVED (final pass at 41ab7be; the passes before it are kept below as history)
- **First pass**: NEEDS ATTENTION at c8a00e7 — 0 critical, 5 warnings, 5 observations (two independent reviewer agents: plan drift; safety, quality and patterns)

> Four passes, each reviewing the fixes of the one before: c8a00e7 (NEEDS ATTENTION, F1–F10) → e656955 (APPROVED at the limit, W1–W2, O1–O6) → 626e730 (NEEDS ATTENTION, N1–N4) → **41ab7be (APPROVED)**. The verification snapshot in `change.md` selects this file and the final pass's verdict.

## Verdicts (first pass, c8a00e7)

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | WARNING |
| Scope Discipline    | WARNING |
| Safety & Quality    | WARNING |
| Architecture        | PASS    |
| Pattern Consistency | WARNING |
| Success Criteria    | PASS    |

Scope Discipline: four benign extras, all documented and tested (the offline-guard test suite, tie → no nearest, the `unreadable-marker` warning, the install-script check in the validator).

Success Criteria: locally, typecheck, 40/40 tests, check:bundle, check:offline and all three validators passed; PR #7 CI was 5/5 green at c8a00e7.

## Findings

### F1 — `npm install -g github:…` runs a full dev install

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: package.json:19, scripts/validate-structure.sh:337, .github/workflows/validate.yml:38
- **Detail**: npm prepares a git dependency that has a `build`, `prepare`, `prepack`, `preinstall`, `install` or `postinstall` script, or `workspaces` (pacote `lib/git.js:156-162`). The `build` script made the git install run `npm install --include=dev`, which downloads esbuild and TypeScript and runs esbuild's postinstall. That broke the plan's rule that a git install never downloads devDependencies, and SKILL.md's "nothing is built". The plan named the script `build`. CI missed it because the smoke test installed a packed tarball, not the git URL.
- **Fix**: Rename the script to `bundle`; make the validator reject every trigger and every dependency kind; smoke-test the git path in CI (`git+file://` with `--offline` and an empty cache).
- **Decision**: FIXED

### F2 — The offline guard misses bundled require forms

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: cli/check-offline.mjs:22
- **Detail**: `\brequire` did not match esbuild's `__require("https")`. Also missed: `createRequire(...)("child_process")`, and the modules `module`, `inspector`, `cluster` and `worker_threads`, plus `process.binding`.
- **Fix**: Match `(?:__)?require` behind a lookbehind; ban those modules, `createRequire`, `process.binding`/`_linkedBinding`/`dlopen`; test each form.
- **Decision**: FIXED

### F3 — A symlink loop or an unsearchable folder kills discovery

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: cli/src/roots.ts:48-50, cli/src/main.ts:170
- **Detail**: `statSync(…, {throwIfNoEntry:false})` still throws on ELOOP and EACCES, so `foundation -> foundation`, a looping app link, or a root folder at mode 444 gave exit 2 `internal-error` and lost every other root. The error document also said `"command": null`.
- **Fix**: Stat helpers never throw; `--dir` on a loop is `bad-dir`; internal errors name the command; tests for each case.
- **Decision**: FIXED

### F4 — A closed pipe gives exit 1 and a stack trace

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: cli/src/output.ts:50,54
- **Detail**: With a large document, `roots --json | head -c 10` hit EPIPE; Node exited 1 (reserved for "a check found problems") and printed a stack trace.
- **Fix**: A stdout `error` handler: EPIPE stops quietly and keeps the exit code; any other stdout failure exits 2. Test with 1,500 roots and a reader that closes early.
- **Decision**: FIXED

### F5 — running-the-cli.md: version-check drift and a broken sketch

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: skills/sdd-cli/references/running-the-cli.md:15-35
- **Detail**: The plan said to warn when the version differs; the reference warned only when older and never checked `schema_version`. The shell sketch ran the CLI after printing "not available" (exit 127), used double quotes around the path placeholder, did not say it must run as one shell command, and the CI example installed from unpinned `main`.
- **Fix**: Keep "warn when older" (warning on any difference would warn on the plugin's own bundle after every release) and add the rule that `schema_version` ≠ 1 counts as "did not run"; record the reasoning in the plan. Repair the sketch; pin a commit in the CI example.
- **Decision**: FIXED (plan wording updated to match)

### F6 — `specbound --json roots` is rejected; two messy messages

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: cli/src/main.ts:81, 92, 100-124
- **Detail**: Global options had to come after the command, so an agent writing `--json` first would always see the check skipped. The Node-too-old message carried `specbound:` twice. An ambiguous `--dir` value gave a three-line message ending in `..`.
- **Fix**: The first non-option argument names the command; one prefix; parseArgs messages trimmed to their first line. Tests for each.
- **Decision**: FIXED

### F7 — Edge cases in `roots`

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: cli/src/roots.ts:82, 96, 151; cli/src/commands/roots.ts:29-37
- **Detail**: On macOS, `--dir …/APP` kept the wrong case and lost `(nearest)`. A FIFO named `.sdd.yml` hung the walk. Control characters in folder names could forge lines in text output.
- **Fix**: `realpathSync.native`; read the marker only when it is a regular file; escape control characters as `\xNN` in text mode. Tests for each.
- **Decision**: FIXED

### F8 — CI passes if the test glob matches nothing

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: package.json:21
- **Detail**: `node --test` exits 0 with zero tests, so renaming the test files would leave CI green.
- **Fix**: `validate-structure.sh` requires at least one `cli/test/*.test.ts`.
- **Decision**: FIXED

### F9 — sdd-cli has no steps for direct use

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: skills/sdd-cli/SKILL.md
- **Detail**: Sibling skills give the agent a process; invoked directly ("list context roots"), sdd-cli gave reference text only.
- **Fix**: A "When invoked directly" section: find the CLI, run the command with `--json` from the project folder, summarise.
- **Decision**: FIXED

### F10 — Undocumented limits: non-UTF-8 names, walking from $HOME

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: cli/src/roots.ts:84-90, 166
- **Detail**: On Linux a folder whose name is not valid UTF-8 is skipped with a misleading warning. With no `.git` above cwd (for example `~`), the walk covers everything below it, as the reference `find` does.
- **Fix**: Document both limits in SKILL.md and add them to the plan's "What We're NOT Doing".
- **Decision**: FIXED

## Triage summary

- Fixed: F1–F10 (10), in one follow-up commit, with regression tests (40 → 56) and validator mutation checks.
- Verification is stale after fixes; change.md stays `implementing` until a fresh full review of the fixed code writes the snapshot.

## Second pass: fresh review at e656955

- **Date**: 2026-12-12
- **Verdict**: APPROVED (at the limit: 2 warnings, 6 observations, no critical)
- **Evidence**: one independent reviewer agent; local checks all green; PR #7 CI 5/5 green at e656955.
- F1, F2, F3, F5–F10 confirmed FIXED with reproductions. F4 PARTIAL: the EPIPE guard covered stdout only.

All eight items below were fixed in the next commit, with tests (56 → 59), deliberate-break checks and validator mutation checks. This pass is stale after those fixes; a short review of that delta decides the verification snapshot.

### W1 — stderr EPIPE still crashes with exit 1 (completes F4)

- **Severity**: ⚠️ WARNING
- **Location**: cli/src/output.ts (`guardStdout`)
- **Detail**: `roots 2>&1 | head -c 10` with thousands of warnings exited 1.
- **Fix**: `guardOutput` guards stdout and stderr; test with a stderr reader that closes early.
- **Decision**: FIXED

### W2 — `process.getBuiltinModule("node:https")` passes the offline guard

- **Severity**: ⚠️ WARNING
- **Location**: cli/check-offline.mjs
- **Fix**: Ban `getBuiltinModule`; test it.
- **Decision**: FIXED

### O1 — `specbound --dir x roots` misroutes

- **Severity**: OBSERVATION
- **Location**: cli/src/main.ts
- **Fix**: Finding the command skips the values of value-taking options, so the docs' "options may go before or after the command" holds; test it.
- **Decision**: FIXED

### O2 — An unsearchable root can get the wrong layout silently

- **Severity**: OBSERVATION
- **Location**: cli/src/roots.ts (`readLayout`)
- **Fix**: When the marker and `foundation/` are both hidden, the warning says the reported layout may be wrong; the test asserts the layout and the message.
- **Decision**: FIXED

### O3 — The prepare-trigger check scans all of package.json

- **Severity**: OBSERVATION
- **Location**: scripts/validate-structure.sh section 15
- **Fix**: With python3 it reads `scripts`, `workspaces` and the dependency kinds from the JSON; without python3 it keeps the whole-file grep (errs on failing). A devDependency named `install` no longer fails.
- **Decision**: FIXED

### O4 — The test-file count recursed; the `npm test` glob does not

- **Severity**: OBSERVATION
- **Location**: scripts/validate-structure.sh section 15
- **Fix**: `find cli/test -maxdepth 1`.
- **Decision**: FIXED

### O5 — Plan wording on `--offline`; a check that could never fire

- **Severity**: OBSERVATION
- **Location**: context/changes/cli-base/plan.md (Phase 4 contract), .github/workflows/validate.yml
- **Fix**: The plan says what fails the step (the installed package is not a real folder); the dead `node_modules` check is gone.
- **Decision**: FIXED

### O6 — Untested internal-error path; backslashes unescaped in text

- **Severity**: OBSERVATION
- **Location**: cli/src/main.ts, cli/src/output.ts (`printable`)
- **Fix**: A test forces an unexpected failure in text and JSON mode (exit 2, `internal-error`, command named); `printable` doubles backslashes.
- **Decision**: FIXED

## Third pass: delta review of e656955..626e730

- **Date**: 2026-12-12
- **Verdict**: NEEDS ATTENTION (W1, W2, O1–O6 all confirmed FIXED; one new warning)
- **Evidence**: one independent reviewer agent; PR #7 CI at 626e730 red on `cli (macos-latest, node lts/*)` (the stderr early-close test exited 2).

All four items below were fixed in the next commit (tests 59 → 62). This pass is stale after those fixes; a final review of that delta decides the verification snapshot.

### N1 — On macOS a closed reader can give ENOTCONN, not EPIPE

- **Severity**: ⚠️ WARNING (turned a required CI job red)
- **Location**: cli/src/output.ts (`guardOutput`)
- **Detail**: A Node parent's stdio on macOS is a socketpair; a closed reader gave ENOTCONN in about 5% of runs (reproduced 2/40 on stderr, 3/40 on stdout), which the guard turned into exit 2. Affects stdout as well as stderr.
- **Fix**: EPIPE, ENOTCONN and ECONNRESET all mean "the reader went away"; a test repeats the early close 15 times on both streams (it caught an EPIPE-only guard 2 times in 3 locally).
- **Decision**: FIXED

### N2 — Validator message joining and invalid JSON

- **Severity**: OBSERVATION
- **Location**: scripts/validate-structure.sh section 15
- **Fix**: Join problems with `; ` without touching their text; invalid or missing package.json gives one line ("cannot be read as JSON").
- **Decision**: FIXED

### N3 — `specbound --dir x` says "unknown option"

- **Severity**: OBSERVATION
- **Location**: cli/src/main.ts
- **Fix**: A command's option with no command says which command it needs; test.
- **Decision**: FIXED

### N4 — Text-mode errors echo user input unescaped

- **Severity**: OBSERVATION (pre-existing)
- **Location**: cli/src/output.ts (`reportError`)
- **Fix**: Text-mode error messages go through `printable`; test with an ESC in `--dir`.
- **Decision**: FIXED

## Final pass: delta review of 626e730..41ab7be

- **Date**: 2026-12-12
- **Verdict**: APPROVED (no critical, no warnings, 2 observations)
- **Evidence**: one independent reviewer agent. N1 stress-tested: 300/300 and 6×100/100 early-close runs exit 0 (the 626e730 bundle gave exit 2 in 2/100 under the same harness); shell pipes 4×50/50. N2–N4 confirmed. `npm test` twice (62/62), typecheck, check:bundle, check:offline, both validators under `/bin/bash` 3.2. PR #7 CI 5/5 green at 41ab7be.

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | PASS    |
| Scope Discipline    | PASS    |
| Safety & Quality    | PASS    |
| Architecture        | PASS    |
| Pattern Consistency | PASS    |
| Success Criteria    | PASS    |

### P1 — Docs do not say text-mode error messages are escaped

- **Severity**: OBSERVATION
- **Location**: skills/sdd-cli/SKILL.md (Output and exit codes)
- **Detail**: `roots --dir 'a\b'` prints `--dir 'a\\b' is not a folder` in text mode (JSON keeps `a\b`), matching how folder names are shown, but the docs only describe escaping for folder names.
- **Decision**: DEFERRED to `follow-ups/review-fixes.md` (any edit would reopen verification; cosmetic)

### P2 — A package.json that is valid JSON but the wrong shape gives a traceback

- **Severity**: OBSERVATION
- **Location**: scripts/validate-structure.sh section 15
- **Detail**: A JSON array or `"scripts": null` still fails the check, but with a Python traceback joined into one FAIL line.
- **Decision**: DEFERRED to `follow-ups/review-fixes.md` (still fails closed; cosmetic)
