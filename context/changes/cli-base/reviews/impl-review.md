<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: CLI Base Implementation Plan

- **Plan**: context/changes/cli-base/plan.md
- **Scope**: Phases 1–4 of 4 (full plan; 4.4 waiting on CI, 4.5 after merge)
- **Date**: 2026-12-12
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical, 5 warnings, 5 observations
- **Reviewed at**: c8a00e7 (two independent reviewer agents: plan drift; safety, quality and patterns)

> All ten findings were fixed in the follow-up commit (`fix(cli-base): …`, after c8a00e7). This report describes c8a00e7 and is **stale after those fixes**: a fresh full review of the fixed code decides the verification snapshot.

## Verdicts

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
