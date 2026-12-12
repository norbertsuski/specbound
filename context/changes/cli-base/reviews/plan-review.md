<!-- PLAN-REVIEW-REPORT -->
# Plan Review: CLI Base Implementation Plan

- **Plan**: context/changes/cli-base/plan.md
- **Mode**: Deep
- **Date**: 2026-12-12
- **Verdict**: REVISE → SOUND after fixes
- **Findings**: 2 critical, 2 warnings, 2 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | FAIL |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | FAIL |

Two FAILs would normally mean RETHINK. Both are small, targeted edits to a sound approach, so the verdict is REVISE.

## Grounding

8/8 paths ✓, 4/4 symbols ✓ (layout regex at `scripts/validate-tracing-samples.py:419`, validator §14 and §15, `node_modules/` in `.gitignore`), brief↔plan ✓, Progress↔Phase ✓.

## Findings

### F1 — Phase 1 creates a skill folder with no SKILL.md, so the validators fail

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 #4, Phase 2 #4, Phase 3 #1/#3
- **Detail**: Phase 1 commits `skills/sdd-cli/scripts/specbound.mjs`, which creates `skills/sdd-cli/`. `validate-structure.sh` then fails §2 (no SKILL.md), §3 (30 folders, docs say 29) and §4 (no README row or sdd-help mention). Phase 2's link to `../../sdd-cli/SKILL.md` also fails §8 as a dangling link. So criteria 1.6 and 2.3 cannot pass until Phase 3. `CLAUDE.md`'s "29 today" and "currently 29" are also not in the plan.
- **Fix**: Move a minimal `sdd-cli` skill into Phase 1 (frontmatter, short body) together with every count bump (README, sdd-help, CLAUDE.md). Phase 3 completes the body, adds the reference, the README CLI section and the version bump.
- **Decision**: FIXED (new Phase 1 #6; Phase 3 #1 and #3 reworded)

### F2 — "Nearest" rule can never mark context/ from the repo root

- **Severity**: ❌ CRITICAL
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: End-State Alignment
- **Location**: Phase 2 #1 (Nearest), criterion 2.2, Manual Testing step 1
- **Detail**: Nearest was "the deepest root that is the current folder or one of its ancestors", and a root is the folder holding the marker (`repo/context`). From the repo root, `repo/context` is not cwd and not an ancestor of it, so nothing is marked. Criterion 2.2 expects `context` to be nearest, and manual test 1 expects a third behavior. The wording comes straight from `context-resolution.md`.
- **Fix A ⭐ Recommended**: nearest = the deepest root whose parent folder is cwd or an ancestor of cwd. Use the same wording in `context-resolution.md`, and fix manual test 1.
  - Strength: One rule covers the repo root, subfolders, and a cwd inside the root. A monorepo picks the right team root.
  - Tradeoff: Changes the reference skills read (wording only).
  - Confidence: HIGH — checked against 2.2, manual test 1 and the reference's monorepo example.
  - Blind spot: None significant.
- **Fix B**: Keep the literal rule and change 2.2 and manual test 1.
  - Strength: Doesn't touch the reference.
  - Tradeoff: Nearest only fires when cwd is inside `context/`.
  - Confidence: HIGH
  - Blind spot: None significant.
- **Decision**: FIXED (Fix A)

### F3 — `node --test cli/test/` does not run the tests

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 #5
- **Detail**: Checked on Node 24: a directory argument is treated as one test file. The run reports `✖ cli/test` and never runs `main.test.ts`.
- **Fix**: Make the test script `node --test 'cli/test/*.test.ts'`.
- **Decision**: FIXED

### F4 — macOS temp paths break relative paths and nearest

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2 #1, #3
- **Detail**: Checked: `os.tmpdir()` gives `/var/folders/…`, but `process.cwd()` after chdir gives `/private/var/folders/…`. Comparing them without realpath gets nearest and relative paths wrong on the macOS runners.
- **Fix**: realpath the start folder and cwd before comparing, report `search_root` as a realpath, and add a test case.
- **Decision**: FIXED

### F5 — The old-Node guard can be skipped by an ESM link error

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 #3
- **Detail**: A named import of a builtin export that an old Node lacks throws SyntaxError while linking, before the version check runs. That exits 1, which the contract reserves for "check found problems".
- **Fix**: Use namespace imports for `node:` builtins in `cli/src`.
- **Decision**: FIXED

### F6 — Nested worktrees show up as extra roots

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2 #1
- **Detail**: Worktrees inside the repo (`.claude/worktrees/*`) each carry `context/.sdd.yml`, so the skills' `find` and the planned walk both list them as roots. That matches the skills by design, but it is noise.
- **Fix**: Name it in "What We're NOT Doing" as a later change to the reference and the CLI together.
- **Decision**: FIXED
