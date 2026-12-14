<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Report Uncovered Requirements (`specbound validate`)

- **Plan**: context/changes/report-uncovered-requirements/plan.md
- **Mode**: Deep
- **Date**: 2026-12-14
- **Verdict**: REVISE → SOUND after fixes
- **Findings**: 0 critical, 5 warnings, 1 observation

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | WARNING |

## Grounding

14/14 paths ✓, 5/5 symbols ✓ (`main.ts` command list is at `:19`, not `:17`), brief↔plan ✓. Requirement coverage: 4/4 must-haves covered (FR-010, FR-015, FR-016, FR-018), no extra IDs, Covers lines well-formed. Coverage shows where the work is planned, not that it is built. Progress↔Phase: 7/7 phases, 43/43 steps match their criteria.

## Findings

### F1 — Phase 6 swaps plan-review's checks for CLI codes that cover less

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 6 §3 — `/sdd-plan-review`
- **Detail**: "Use the CLI's findings when it ran" drops checks plan-review makes today (`skills/sdd-plan-review/SKILL.md:48-60`): near-miss `**Covers:**` lines (no CLI code), the "What We're NOT Doing" reason that turns an uncovered must-have into a WARNING (`plan-gap` is an error regardless), every Success Criteria bullet having a Progress step (no code), `## Progress` at the bottom (`progress-missing` only counts), and checkboxes outside Progress as CRITICAL (CLI: warning).
- **Fix A ⭐ Recommended**: CLI findings are added to the prose checks, merged by (code, ID)
  - Strength: No check lost; the CLI cross-checks the prose. No contract change.
  - Tradeoff: Two sources can report the same gap, so the skill must merge them.
  - Confidence: HIGH — the gaps are listed against the code tables.
  - Blind spot: The wording for merging needs care so findings aren't listed twice.
- **Fix B**: New codes (covers-near-miss, criteria-step-missing, progress-not-last) in the contracts and samples
  - Strength: One implementation; `/sdd-plan` gets the checks too.
  - Tradeoff: Makes Phases 1 and 3 bigger; the NOT Doing exception still needs prose.
  - Confidence: MED — makes an item that is already wide even wider.
  - Blind spot: Whether a near-miss code fits tracing v1 without a release note.
- **Decision**: FIXED (Fix A)

### F2 — Scanning all roots by default also scans `.claude/worktrees/*/context`

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 2 §3; success criteria 3.4, 4.4, 7.4
- **Detail**: Run from the main checkout, the current bundle's `roots` lists 6 roots, 5 of them worktree copies under `.claude/worktrees/`. With no `--root`, `validate` would exit 1 when a stale worktree fails and would repeat its findings. CI (a fresh checkout) does not see this.
- **Fix A ⭐ Recommended**: Skip roots inside a nested checkout (own `.git` file or folder) as `nested-checkout` warnings, with a test
  - Strength: The default does what a person expects; `--root` still reaches any root.
  - Tradeoff: `validate` and `roots` list different roots.
  - Confidence: MED — the effect on monorepos with submodules is unverified.
  - Blind spot: Submodules (also a `.git` file) are skipped too.
- **Fix B**: Keep discovery; criteria and CI use `--root context`; docs say the default includes nested worktrees
  - Strength: No behaviour change.
  - Tradeoff: Users still get a confusing exit 1 locally.
  - Confidence: HIGH — a doc-only change.
  - Blind spot: None significant.
- **Decision**: FIXED (Fix A)

### F3 — Phase 5 misses files, and criterion 5.1 can never pass

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 5 §2; criteria 5.1, 5.5
- **Detail**: `git grep validate-tracing-samples` matches 8 archived files. The lists miss `README.md:353`, `cli/src/roots.ts:12`, `cli/src/output.ts:3`, `context-resolution.md:46`, and `sdd-cli/SKILL.md` (description, `:24`, `:118`). 5.5 says Linux and macOS, but the contracts job runs on ubuntu only.
- **Fix**: Add the files, limit the grep with `-- ':!context/'`, reword 5.5.
- **Decision**: FIXED

### F4 — Phase 1 needs Python changes that its file list doesn't include

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 §1–2; criterion 1.1
- **Detail**: 1.1 needs `code-block-unclosed` in the script's `CODES` and reading rules; its code-table guard (`:607-625`) fails otherwise. The script isn't under Changes Required. `\|` is already handled (`:306`).
- **Fix**: Add §6 "Python checker" to Phase 1.
- **Decision**: FIXED

### F5 — Phase 6 points `/sdd-plan` at the wrong step

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 6 §2
- **Detail**: The "Uncovered requirements" check is in Step 4 (`skills/sdd-plan/SKILL.md:432`), not Step 5; Step 5 only has the plain-mode sentence (`:679`).
- **Fix**: Reword it as "compare with Step 4's Uncovered requirements result".
- **Decision**: FIXED

### F6 — One unreadable file makes every skill skip validation

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details; Phase 6 §1
- **Detail**: An unreadable or non-UTF-8 file anywhere in a root gives exit 2 even with `--change`, so all three skills print "Skipped …" for every change.
- **Fix**: In `running-the-cli.md`, the Skipped reason names the root's error code and file on exit 2.
- **Decision**: FIXED
