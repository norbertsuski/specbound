<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Report Uncovered Requirements (`specbound validate`)

- **Plan**: context/changes/report-uncovered-requirements/plan.md
- **Scope**: All 7 phases (full plan)
- **Date**: 2026-12-14
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical, 6 warnings, 4 observations

Automated checks run for this review: `npm test` (192/192), `npm run check:bundle`, `npm run typecheck`, `npm run check:offline`, `bash scripts/validate-structure.sh`, `bash scripts/validate-orchestration-evals.sh`, `git grep -n "validate-tracing-samples" -- ':!context/'` (empty), committed `.sdd.yml` under `fixtures/` = 0, `specbound --version` = 0.10.0, `specbound validate` on this repo → pass, exit 0. PR #12 CI: contracts and Ubuntu cli jobs green; macOS cli jobs still pending at review time.

## Document checks (specbound validate)

`specbound validate --change report-uncovered-requirements --json`: result `pass`, no findings on this change. A pass means no gaps were found in the documents. It never means that the code is built.

## Triage

All 10 findings fixed on 2026-12-14. Verification is stale after fixes; change.md is `implemented` and requires a fresh full review.

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | WARNING |
| Scope Discipline    | WARNING |
| Safety & Quality    | WARNING |
| Architecture        | PASS    |
| Pattern Consistency | WARNING |
| Success Criteria    | WARNING |

## Findings

### F1 — A .sdd.yml that starts with a BOM gives a false pass

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: cli/src/roots.ts:133 (readLayout)
- **Detail**: `readLayout` reads the marker with `readFileSync` and keeps the BOM, so `layout: flat` doesn't match `FLAT_LINE`. The root is then read as legacy, with `changes` treated as an app. Reproduced: a flat root whose change.md has `status: bogus` gives `legacy (apps: changes) … structure: pass` and exit 0. Without the BOM it gives exit 1. `checkMarker` uses `readText`, so nothing reports the problem.
- **Fix**: Strip a leading U+FEFF in `readLayout` (or read through `readText`), and add a marker-BOM test.
- **Decision**: FIXED — readLayout strips a leading BOM; regression test in validate.test.ts

### F2 — A per-app root that can't be listed exits 0 instead of 2

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: cli/src/roots.ts (readApps); cli/src/commands/validate.ts:239,248
- **Detail**: When a per-app root's folder gives EACCES, `readApps` only adds a warning and returns `[]`. Both checks then loop over no apps, and the result is "structure: pass, no findings", exit 0. The plan's rule is that a check that didn't run exits 2, never a pass.
- **Fix A ⭐ Recommended**: In validate, turn an `unreadable-folder` or `unreadable-marker` warning on a root being checked into that root's error (exit 2).
  - Strength: Fixes it where the exit-code rule lives; `roots` keeps its current warning-only behaviour.
  - Tradeoff: validate has to match on warning codes coming from roots.ts.
  - Confidence: HIGH — reproduced with chmod 311.
  - Blind spot: Other warning codes from `discover()` may need the same treatment.
- **Fix B**: Have checkRoot list `root.absolute` itself through `listFolder`, so the existing `Unreadable` path handles it.
  - Strength: Reuses the one path that already gives exit 2.
  - Tradeoff: Lists the folder twice; the link to the rule is less explicit.
  - Confidence: MED — depends on where checkRoot first touches the folder.
  - Blind spot: Flat roots not checked for the same gap.
- **Decision**: FIXED via Fix A — validate turns an unreadable-folder/unreadable-marker warning on the root into the root's error (exit 2); test added; sdd-cli docs updated

### F3 — Terminal escape codes pass through the finding ID in text output

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: cli/src/commands/validate.ts:197,205
- **Detail**: file, message and paths go through `printable()`, but `finding.id` does not. IDs from roadmap cells (`item-id-invalid`, `item-duplicate`, `item-status-invalid`, `item-not-started`) can carry raw OSC/SGR sequences to the terminal.
- **Fix**: Use `printable(finding.id ?? "")` in both the width calculation and `parts`, and add a test like the folder-name one in roots.
- **Decision**: FIXED — printable() on finding.id in text output; test added

### F4 — An unclosed `<!--` makes the reader quadratic

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: cli/src/read.ts:210-218 (visibleLines)
- **Detail**: For each unclosed `<!--`, the reader joins the rest of the file into a new string and searches it again. Measured: 20k lines took 3.6 s and 40k lines took 16.7 s. A generated or hostile file could stall CI.
- **Fix**: Search the original text once with `indexOf("-->", pos)` and remember "no close after P".
- **Decision**: FIXED — visibleLines searches `-->`/`<!--` in the original text through cached positions (40k unclosed lines: 13.9 s → 0.05 s); test added

### F5 — The shared reader has no direct unit tests

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: cli/test/ (no read.test.ts)
- **Detail**: The plan's Testing Strategy lists reader unit tests: BOM, non-UTF-8, nested and unclosed fences, `<!--` edge cases, first-key-wins, a quoted value with `# comment`, and `\|`. Only BOM, CRLF and non-UTF-8 are tested directly; the rest only through samples, and F1 and F4 slipped past them.
- **Fix**: Add cli/test/read.test.ts with the planned cases, plus BOM markers and the unclosed-comment case.
- **Decision**: FIXED — cli/test/read.test.ts (13 reader unit tests)

### F6 — /sdd-plan now fixes the plan and re-runs the check, with no limit

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Scope Discipline
- **Location**: skills/sdd-plan/SKILL.md (Step 5, item 2)
- **Detail**: The plan says Step 5 reports the CLI result. The new text also says: on plan-structure errors, fix the plan and run the check again. That is new behaviour, and nothing stops the loop.
- **Fix A ⭐ Recommended**: Keep it, limit it to one fix-and-rerun ("if errors remain, report them"), and record it as an addendum in plan.md.
  - Strength: A plan the skill just wrote shouldn't leave with structure errors it can fix itself; the limit removes the loop risk.
  - Tradeoff: Scope grows a little beyond the plan.
  - Confidence: HIGH — the 6.4 live run showed the flow works.
  - Blind spot: Whether the auto-fix could ever rewrite step titles, which progress-format forbids.
- **Fix B**: Drop the auto-fix and only report, as planned.
  - Strength: Strict scope; the user decides.
  - Tradeoff: Plans with structure errors reach review.
  - Confidence: MED.
  - Blind spot: None significant.
- **Decision**: FIXED via Fix A — one re-run only, fix only the named structure, report what remains; addendum in plan.md

### F7 — The structure contract differs from the plan's table and the plan wasn't updated

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: skills/sdd-shape/references/context-format.md:58,63,102,104,172
- **Detail**: Allowed by the plan, and every row gives its reason, but the plan's table no longer matches: `status-archived-active` is now an error; a wrong phase name is the new warning `progress-name-differs`; `progress-drift` moved to change.md; `marker-layout-invalid` is new. Smaller changes: `--change` also keeps `.sdd.yml` findings, results can be `error`, and the tracing contract changed in three extra places.
- **Fix**: Add a short "Implementation addenda" note to plan.md listing these.
- **Decision**: FIXED — "Implementation addenda" section in plan.md

### F8 — Step 7.6 is ticked without a real /plugin update

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: context/changes/report-uncovered-requirements/plan.md:642
- **Detail**: The step says "After /plugin update". The check loaded the plugin from the branch, because an update can only fetch the new version after the merge.
- **Fix**: Annotate 7.6 as "verified via --plugin-dir; re-run after merge", and do the real /plugin update after the merge.
- **Decision**: FIXED — step 7.6 annotated; repeat with /plugin update after merge

### F9 — /sdd-impl-review's new item 7 breaks the Step 1 flow

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: skills/sdd-impl-review/SKILL.md (Step 1)
- **Detail**: Item 7 (run validate) sits between item 6 (git scope) and the paragraph that compares item 6's file list with the plan, so that paragraph now reads as part of item 7.
- **Fix**: Move item 7 below the comparison block.
- **Decision**: FIXED — comparison block moved into item 6, item 7 follows it

### F10 — Small code-hygiene points

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: cli/src/checks/structure.ts:260-295; cli/src/commands/validate.ts:66-72; cli/src/read.ts:53-62,157
- **Detail**: The cycle check is recursive and overflows the stack at ~5k phases (exit 2, so nothing misreports); `phase-duplicate` is O(n²); validate.ts redefines `isFile`, and `MARKER` is declared in four modules; read.ts follows symlinks while `discover()` doesn't; the fence regex accepts any indentation, unlike CommonMark.
- **Fix**: Import `isFile` and export `MARKER` once; the rest can wait.
- **Decision**: FIXED — MARKER exported once from roots.ts; validate.ts imports isFile from read.ts (recursion, symlink and fence points left as is)
