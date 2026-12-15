---
name: sdd-impl-review
description: Review implementation against plan for drift, dangerous decisions, and pattern compliance, and check each traced requirement against code and tests - a must-have that is missing or unverified, and that no person waived, makes the review REJECTED. Use AFTER /sdd-implement, BEFORE /sdd-mr or /sdd-archive.
---

# Implementation Review

Compare actual implementation work against the original plan to catch drift, dangerous decisions, architecture violations, and pattern misuse before they compound. On a change that lists requirements (`../sdd-shape/references/requirement-tracing.md`), it also judges each listed requirement against the code and tests, and a must-have gap that no person accepted makes the review REJECTED.

Two granularities:

- **Phase review**: after a single phase — fast, focused on that phase's changes
- **Full plan review**: after all phases — comprehensive sweep

Two modes:

- **Fresh review**: analyze → findings → interactive triage
- **Resume triage**: load a saved report and jump to per-issue triage

## Input resolution

This skill operates under the `CONTEXT_ROOT` handed to it (the resolved base); `app:` may be absent for flat roots — do not require it.

1. Argument points to a saved review file (contains `<!-- IMPL-REVIEW-REPORT -->`) → **resume triage** (skip to Step 5)
2. Argument is a bare `<change-id>` → resolve `CONTEXT_ROOT` by globbing `context/*/changes/<change-id>/` (legacy cross-root search) and, for flat roots, `<dir>/context/changes/<change-id>/` (look for `plan.md`): exactly one match → use it and derive `CONTEXT_ROOT` (and `<app>`, for legacy roots) from the resolved path; more than one match → ask which root; zero matches → the not-found branch below. Then fresh review on `$CONTEXT_ROOT/changes/<change-id>/plan.md`. (Fallback: repos with no workspace layout use flat `$CONTEXT_ROOT/changes/<change-id>/plan.md`.)
3. Plan path provided (e.g. `@$CONTEXT_ROOT/changes/<change-id>/plan.md`, legacy: `@context/<app>/changes/<change-id>/plan.md`) → fresh review on that plan; derive `CONTEXT_ROOT` (and `<app>`, for legacy roots) from the path.
4. Phase number provided (e.g. "phase 3") → review only that phase
5. No argument → enumerate `context/*/changes/*/change.md` (legacy cross-root search) and flat `$CONTEXT_ROOT/changes/*/change.md`; pick the most recently `updated` change with `status` in `{implementing, implemented, impl_reviewed}` and confirm via Ask the user:

This skill receives a plan path or `<change-id> [phase N]` — it does NOT ask for the root/app; it is resolved from the path/glob above ("ask once, store it").

When one of these questions can't be asked (no question tool, or a session that takes no answers, such as a headless `claude -p` run) or gets no answer, don't pick for the person: print the candidates (the matching roots, or the change you would have confirmed) with the command to rerun on one of them, such as `/sdd-impl-review <change-id>`, and STOP. A bare `<change-id>` or plan path with exactly one match asks nothing here.

If the resolved plan path matches `context/*/archive/…` (legacy) or `$CONTEXT_ROOT/archive/…`, refuse: print "This change is archived. Reviews are not appended to archived plans." and STOP.

## Step 1: Load plan and detect change scope

Create a task named "Implementation Review" with active form "Loading context"

1. **Read the plan file fully** — no limit/offset.
2. **Read `$CONTEXT_ROOT/foundation/lessons.md` (legacy: `context/<app>/foundation/lessons.md`) if present** and use accepted rules as priors when scanning for findings — a deviation that violates a known recurring rule is a stronger signal than a generic style nit.
3. **Read the canonical state from the plan's `## Progress` section** (see `../sdd-plan/references/progress-format.md`): completion = `count([x]) / count([ ] + [x])`; current phase = phase containing the first `- [ ]` (or last phase if all done). Also read sibling `change.md` for `status` and `updated`.
4. **Scope**: specific phase requested → that phase only; else all phases whose Progress checkboxes are fully `[x]` (i.e., completed phases).
5. **Extract** from phases under review: file paths from "Changes Required", architectural decisions, success criteria (Automated/Manual bullets in Phase blocks + their `[ ]`/`[x]` mirror in Progress), and the "What We're NOT Doing" list (scope guardrails).
6. **Git scope detection** — what actually changed:
   ```bash
   # change.md's `created` date; the explicit 00:00 matters — git reads a bare date as "that day at the current time"
   CHANGE_DATE=$(awk '/^created:/ {print $2; exit}' "$CONTEXT_ROOT/changes/<change-id>/change.md")
   git log --oneline --since="${CHANGE_DATE} 00:00" -- .
   FIRST=$(git log --reverse --since="${CHANGE_DATE} 00:00" --format="%H" | head -1)
   git diff --name-only "${FIRST}^..HEAD" 2>/dev/null
   ```
   If `created` is missing or not `YYYY-MM-DD`, skip these commands. In that case, or if the range can't be cleanly determined, fall back to commits whose messages reference the plan/feature.

   Compare changed-file list against plan-file list:

   - **In plan AND in diff** → expected change, verify content matches intent
   - **In diff but NOT in plan** → unplanned change, investigate and flag
   - **In plan but NOT in diff** → potentially missing implementation

7. **Document check (specbound validate)**: follow "Running `validate` for one change" in `../sdd-cli/references/running-the-cli.md` (needs specbound 0.10.0 or later; use the bundle `../sdd-cli/scripts/specbound.mjs` next to this skill first, and `specbound` on PATH only when there is none) for this change, phase-scoped or not. Keep its summary, or its "Skipped validating this change: …" sentence, for the report's "Document checks (specbound validate)" block (Step 4). It checks the change's documents (`change.md`, `plan.md`, requirement coverage), never the code. Its findings are not review findings: they don't count toward any dimension or the overall verdict, and they never block approval on their own. Ask nothing new because of them.

8. **Listed requirements** (they feed the Requirements dimension in Steps 2 and 4). Read `change.md`'s frontmatter, then follow "Is the folder traced" and "Listed requirements" in `../sdd-shape/references/tracing-in-skills.md`; the format and its codes are in `../sdd-shape/references/requirement-tracing.md`. When the CLI ran in item 7, its findings for this change settle the same questions; use them. That is input to the Requirements dimension: the CLI's findings themselves still never count toward a dimension.

   - **Does the gate apply?** It doesn't when the folder is untraced (no `tracing` key, or a value or date the contract doesn't accept), the change belongs to an untraced project, it has no `requirements` key (`change-exempt` when it was created on or before `tracing_since`, otherwise `requirements-missing`), its form is invalid, `project_slug` is missing or wrong, or the form is `requirements: none`. Then the Requirements dimension is `NOT CHECKED` with a one-line reason, such as `NOT CHECKED — the folder has not opted in to requirement tracing`, `NOT CHECKED — created before the folder opted in (change-exempt)` or, for `none`, `NOT CHECKED — requirements: none: <requirements_reason>`. Such a change is never blocked by this dimension: skip the rest of this item and Agent 3.
   - **The list.** Otherwise build one entry per listed ID: the ID; its priority (a US is always a must-have, and so is an FR with no valid priority); its definition text, which is the definition line from the current PRD of the project that `project_slug` names (for a US, also the lines under its heading up to the next heading), or the FR line under `## Requirements` in `change.md` for `requirements: own` (an ID that the PRD doesn't define gets "no definition found in the current PRD"); its covering phases, from the plan's `**Covers**:` lines; and the reason in any `- Not covered: <ID>, because <reason>.` line in the plan. A `Not covered:` line is never a record: it is only the suggested reason that Step 5 offers the person.
   - **Scope.** A full-plan review judges every listed ID. A phase-scoped review judges only the IDs that the reviewed phases' `**Covers**:` lines name. In it, an ID that a later, unreviewed phase also covers can be PARTIAL without a gap: show it as PARTIAL with "phase N also covers it", grade it like BUILT, and make no finding for it.
   - **Records.** Read the person-written records under `## Waivers` in `change.md` as "Waivers" in `tracing-in-skills.md` says. When the CLI ran, a valid record is one with a `requirement-waived` or `requirement-checked` finding; take its name, date and reason from that line of `change.md`. A line with a `waiver-malformed`, `waiver-unknown` or `waiver-duplicate` finding counts as no record, and stays in the Document checks block. When the CLI did not run, add `Waiver records were read without the CLI: only lines that match the record pattern count.` right after the "Skipped validating this change: …" sentence, and read the section yourself: only a line that matches the contract's record pattern as a whole line, names a listed ID, and is that ID's only record counts. Each entry's record is then none, `waived` or `checked`, with name, date and reason.
   - **Keep records apart.** The records are applied in the main context in Step 4, after Agent 3 has judged. Never pass them, the `## Waivers` section or the `Not covered:` reasons to a sub-agent; from `change.md` a sub-agent gets only the definition lines of an `own` list.

Don't pre-read every changed file into the main context — let the sub-agents read what they need. Main context should carry the plan and the diff summary, not the full source of 20 files.

## Step 2: Parallel review via sub-agents

Update the task's active form to "Gathering evidence"

Launch **three** sub-agents simultaneously (only Agents 1 and 2 when the Requirements dimension is `NOT CHECKED`). Each gets targeted context — don't dump the full plan into all of them.

**Agent 1 — Plan Drift Detection** (`subagent_type: "general-purpose"`)

Give it: the "Changes Required" text for the reviewed phases, the list of file paths to read.

Instructions: for each planned change, read the actual file and verify implementation matches intent. Check for:

- Changes implemented differently than planned (intent mismatch, not formatting)
- Planned items skipped without documentation
- Additions not described in the plan (scope creep)

Report each: file path, what the plan said, what exists, verdict (MATCH / DRIFT / MISSING / EXTRA).

**Agent 2 — Safety, Quality & Pattern Compliance** (`subagent_type: "general-purpose"`)

Give it: the full list of changed files to read, the project root path.

Instructions:

1. **Safety & quality scan** on each changed file. Flag:

   - **Security**: injection risks (SQL, command, XSS), hardcoded secrets, missing authn/authz at system boundaries, overly permissive CORS/permissions.
   - **Performance**: N+1 queries, unbounded iteration/recursion, missing pagination, unnecessary sync I/O.
   - **Reliability**: missing error handling at external boundaries (API calls, file I/O, DB), race conditions, resource leaks.
   - **Data safety**: destructive DB ops without rollback, schema changes without migration path, data loss potential.

2. **Pattern compliance** — for each changed file, find 1–2 similar existing files and compare naming, error handling approach, module structure, imports/exports, test structure, config patterns. **Only report substantive mismatches** (e.g., a new module uses camelCase where siblings use snake_case; a new endpoint skips the auth middleware pattern the rest of the API uses). Skip trivial style differences — if the code works and follows the plan, minor formatting is not a finding.

3. **Budget pattern work to scope** — if the diff changed ≤3 files, spend minimal time on patterns (not much to compare). Scale pattern depth with change scope.

Report each finding with: file, line number, category, severity (CRITICAL / WARNING / OBSERVATION), description, recommendation.

**Agent 3 — Requirement Verification** (`subagent_type: "general-purpose"`)

Give it: for each requirement Step 1 item 8 selected, its ID, priority and definition text, and the "Changes Required" text of its covering phases; the changed-file list; the project root. Never give it the `## Waivers` records, the plan's `Not covered:` reasons, a saved review or the Progress checkboxes: it judges the code as it is, before anyone's acceptance is known.

Instructions: for each requirement, decide from the code and tests whether the project now does what the definition says. The plan text and the changed files only show where to start looking; search the rest of the project too, since existing code can meet a requirement. A plan checkbox, a commit message or a comment is never evidence. Judge every part of the definition: when one part is missing, the requirement is PARTIAL, not BUILT. Give exactly one verdict per ID:

- **BUILT**: the behaviour exists AND a test or automated check exercises it. Cite both: the code as `file:line`, and the test or check as `file:line`. In a prose or skill repo, where the deliverable is Markdown, cite the code as file and section heading, and the check as a validator guard line, a test, or a sample that a test runs.
- **PARTIAL**: some of it exists. Cite what exists and say what is missing.
- **MISSING**: nothing in the project does it. Say where you looked.
- **NOT VERIFIED**: code exists but no test or check exercises it, or you can't tell. Cite what you found and say what you could not verify.

Return one entry per ID, in the list's order: `{id, verdict, code_evidence, test_evidence, note}`. Write `none` in an evidence field that has nothing; every verdict either cites evidence or says "not verified" in its note.

## Step 3: Verify success criteria

Update the task's active form to "Verifying success criteria"

For each reviewed phase:

**Automated**: run each command from the "Automated Verification" checkboxes using a bash shell. Record command, pass/fail, actual output (truncate if huge).

**Manual**: in the `## Progress` section, check Manual items as `- [x]` vs `- [ ]`. Flag items marked complete that lack observable evidence in the diff (possible rubber-stamping); acknowledge unchecked items as pending.

## Step 4: Compile findings and present report

Update the task's active form to "Compiling findings"

Each finding has:

- **ID**: F1, F2, F3…
- **Severity**: CRITICAL / WARNING / OBSERVATION (how bad if ignored)
- **Impact**: LOW / MEDIUM / HIGH (how much focus the decision needs)
- **Dimension**: Plan Adherence / Scope Discipline / Safety & Quality / Architecture / Pattern Consistency / Success Criteria / Requirements
- **Title**: one line
- **Location**: `file:line` (or "N/A" for missing items)
- **Detail**: what's wrong with evidence — plan vs. actual, or code vs. expected
- **Fix options**: 1 or 2 (see below)

### Impact

Orthogonal to severity. A CRITICAL with LOW impact (obvious one-line fix) is cheap; a WARNING with HIGH impact (architectural rework) deserves careful thought.

| Impact        | Meaning                                                                                |
| ------------- | -------------------------------------------------------------------------------------- |
| 🏃 **LOW**    | Quick decision. Fix is obvious and narrowly scoped. Safe to batch.                     |
| 🔎 **MEDIUM** | Worth pausing. Real tradeoff or non-trivial edit — think before deciding.              |
| 🔬 **HIGH**   | Architectural stakes. Wide blast radius, strategic implications, or unclear best path. |

### Fix options

Default to **one** fix. Only offer two when there's a genuine tradeoff a smart reviewer would want to weigh (e.g. "patch the call site" vs. "fix it at the source"). If you find yourself inventing a weak second option, don't — present one and move on.

**LOW-impact findings**: just `Fix: [one line]`. Noise isn't helpful when the answer is obvious.

**MEDIUM/HIGH-impact findings**: each option gets:

```
[1-sentence approach] · Strength: [advantage, ideally grounded in code/plan evidence] · Tradeoff: [cost or risk] · Confidence: HIGH|MED|LOW — [1-line why] · Blind spot: [what we haven't verified, or "None significant"]
```

When offering two options, mark exactly one `⭐ Recommended`.

### Requirement verdicts and records

Skip this when the Requirements dimension is `NOT CHECKED`. Otherwise, in the main context, after Agent 3 returns, apply these in order: the verdict first, then the record.

1. **Evidence rule.** A BUILT verdict without both a code citation and a test citation becomes NOT VERIFIED, with the note "downgraded: no test evidence" (or "no code evidence").
2. **Records.** Now look up each ID's record from Step 1 item 8. A record never changes the verdict; it decides whether a gap is covered:
   - a `waived` record covers MISSING, PARTIAL and NOT VERIFIED;
   - a `checked` record covers only NOT VERIFIED. Against MISSING or PARTIAL it covers nothing, and the Record column shows the conflict, such as `checked by Ann Lee on 2026-12-15 — conflict: review found MISSING`;
   - a record on a BUILT requirement is shown and has nothing to cover.
3. **Gaps.** A requirement that is not BUILT is a gap (except a phase-scoped PARTIAL that Step 1 item 8 grades like BUILT). A must-have gap with no covering record is a **missed must-have**.

Each missed must-have is its own CRITICAL finding with Dimension Requirements, titled `<ID> — <verdict>: <short name>`, such as `FR-002 — MISSING: export to CSV`. Its Location is the code evidence, or N/A. Its Detail gives the definition, what exists and what is missing, with the evidence. Its fix is "Build it now" (one line saying what to build); Step 5 adds the waive and checked options. Uncovered nice-to-have gaps share one WARNING finding that names their IDs. A covered gap gets no finding; the Requirements table shows it.

### Dimension verdicts

PASS / WARNING / FAIL per dimension (and `NOT CHECKED`, for Requirements only):

- **Plan Adherence** — planned changes implemented as described? FAIL on MISSING or major DRIFT.
- **Scope Discipline** — "not doing" boundaries respected? WARNING if EXTRA changes exist but are benign.
- **Safety & Quality** — security, performance, reliability, data safety. FAIL on any CRITICAL finding.
- **Architecture** — module boundaries, dependency direction, abstraction justification. FAIL on violations.
- **Pattern Consistency** — follows existing conventions. WARNING on minor inconsistencies.
- **Success Criteria** — automated checks pass, manual checks addressed. FAIL on automated failures.
- **Requirements** — each listed requirement is built and tested, or a person accepted the gap. FAIL on any missed must-have (a must-have that is MISSING, PARTIAL or NOT VERIFIED with no covering record). WARNING when the only gaps are nice-to-haves or covered must-haves. PASS when every judged requirement is BUILT. `NOT CHECKED`, with its reason from Step 1 item 8, when the change has no list.

### Overall verdict

- **APPROVED** — all PASS, or PASS with ≤2 minor warnings
- **NEEDS ATTENTION** — multiple warnings or 1 non-critical FAIL
- **REJECTED** — any critical FAIL (security, major drift, data safety, failing tests), or a Requirements FAIL

Any Requirements FAIL makes the overall verdict REJECTED, whatever the other dimensions say. A Requirements WARNING counts as one minor warning. `NOT CHECKED` counts as neither: it never blocks and never lowers the verdict.

Sort findings by severity: CRITICAL → WARNING → OBSERVATION. Cap at 10 — consolidate related findings if more, but never merge or drop a missed-must-have finding: each keeps its own ID and finding.

The "Document checks (specbound validate)" block from Step 1 goes under the verdict line, in the console report and in the saved report. It lists the CLI's errors, then warnings, as `<code> <id> — <file>: <message>` (no `<id>` when the finding has none), or one line when there are none, then the `note` (a pass is about the documents, never about the code), or the "Skipped validating this change: …" sentence. It never changes the verdict. The gate is the Requirements dimension, not these findings: a `plan-gap` or `waiver-*` finding never makes the review REJECTED by itself, and a CLI pass never makes Requirements PASS.

The Requirements section follows the verdict line, before the Document checks block, in the console report and (as `## Requirements`) in the saved report. It has one row per judged requirement, `ID | Priority | Verdict | Evidence | Record`: Evidence holds the code and test citations, or what is missing; Record is `none`, or the record's kind, name, date and reason (and any conflict). Below the table, list the missed must-haves by ID, or say there are none. When the dimension is `NOT CHECKED`, the section is one line with the reason. In the console report, also print `► Missed must-haves: <IDs>` right under the `► Overall:` line when there are any.

### Report format

Plain text, box-drawing. PASS dimensions appear only in the verdicts table, never as findings. Omit severity groups with zero findings.

```
═══════════════════════════════════════════════════════════
  IMPLEMENTATION REVIEW: [Plan Title]
  Scope: Phase [N] of [Total]  |  Date: YYYY-MM-DD
  Findings: [N critical] [N warnings] [N observations]
═══════════════════════════════════════════════════════════

  Plan Adherence        PASS    ✅
  Scope Discipline      WARNING ⚠️   (1 finding)
  Safety & Quality      FAIL    ❌   (1 finding)
  Architecture          PASS    ✅
  Pattern Consistency   WARNING ⚠️   (1 finding)
  Success Criteria      PASS    ✅
  Requirements          FAIL    ❌   (2 findings)

  ► Overall: REJECTED
  ► Missed must-haves: FR-002

  Requirements (sdd-core):
    ID      Priority      Verdict       Evidence                                  Record
    FR-001  must-have     BUILT         src/export.ts:12; test/export.test.ts:8   none
    FR-002  must-have     MISSING       no CSV writer in src/ or test/            none
    FR-003  nice-to-have  NOT VERIFIED  src/export.ts:40; no test                 none
    US-01   must-have     NOT VERIFIED  src/export.ts:30; no test                 checked by Ann Lee on 2026-12-15: ran the export by hand
    Missed must-haves: FR-002

  Document checks (specbound validate) — not part of the verdict:
    warning  progress-drift — changes/<change-id>/change.md: status is implementing, but every step of the plan's Progress is done; it should be implemented.
    A pass means no gaps were found in the documents. It never means that the code is built.

═══════════════════════════════════════════════════════════
  CRITICAL FINDINGS ❌
═══════════════════════════════════════════════════════════

  F1 — SQL injection in auth handler
  ╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌
    Severity:  ❌ CRITICAL
    Impact:    🔎 MEDIUM — real tradeoff; pause to reason through it
    Dimension: Safety & Quality
    Location:  src/auth/handler.ts:42

    Detail:
    SQL query built with string concatenation. Plan specified
    parameterized queries but implementation uses template literals.

    Fix: Replace the template literal with a parameterized query using
         db.query($1, [value]).
      Strength:   Matches the pattern in src/users/query.ts and removes
                  the injection class entirely.
      Tradeoff:   Minor — one call site, a few-line change.
      Confidence: HIGH — identical pattern used elsewhere in this repo.
      Blind spot: None significant.

  ···

  F2 — FR-002 — MISSING: export to CSV
  ╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌
    Severity:  ❌ CRITICAL
    Impact:    🔎 MEDIUM — real tradeoff; pause to reason through it
    Dimension: Requirements
    Location:  N/A

    Detail:
    FR-002 (must-have): "User can export the report as CSV." The plan's
    Phase 2 covers it, but no code writes CSV and no test exercises it.
    No record under ## Waivers in change.md.

    Fix: Build it now — add a CSV writer to src/export.ts and a test
         in test/export.test.ts. Triage also offers "Waive with a reason".

═══════════════════════════════════════════════════════════
  WARNING FINDINGS ⚠️
═══════════════════════════════════════════════════════════

  F3 — Unplanned /api/status endpoint
  ╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌
    Severity:  ⚠️ WARNING
    Impact:    🔬 HIGH — architectural stakes; think carefully before deciding
    Dimension: Scope Discipline
    Location:  src/api/routes.ts:18

    Detail:
    New GET /api/status endpoint not in plan. Functionality is
    related to planned work but extends public API surface.

    Fix A ⭐ Recommended: Document in the plan as an addendum
      Strength:   Preserves the work already done; updates the source of
                  truth before future reviews use the plan as ground truth.
      Tradeoff:   Plan becomes a slightly moving target.
      Confidence: HIGH — this repo's plan updates regularly pick up
                  discovered scope through addenda.
      Blind spot: Stakeholders who reviewed the original scope aren't
                  notified.

    Fix B: Remove and add to follow-up work
      Strength:   Keeps scope discipline strict.
      Tradeoff:   Loses implemented work; another PR needed later.
      Confidence: MEDIUM — depends whether anything already depends on it.
      Blind spot: Haven't checked for callers of /api/status.

  ···

  F4 — FR-003 — NOT VERIFIED: export progress bar
  ╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌
    Severity:  ⚠️ WARNING
    Impact:    🏃 LOW — quick decision; fix is obvious and narrowly scoped
    Dimension: Requirements
    Location:  src/export.ts:40

    Detail:
    FR-003 (nice-to-have): the progress bar exists, but no test
    exercises it.

    Fix: Add a test for the progress bar in test/export.test.ts.

  ···

  F5 — camelCase vs. snake_case
  ╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌
    Severity:  ⚠️ WARNING
    Impact:    🏃 LOW — quick decision; fix is obvious and narrowly scoped
    Dimension: Pattern Consistency
    Location:  src/utils/format.ts

    Detail:
    Uses camelCase (formatDate, parseInput) while existing utils use
    snake_case (format_date, parse_input).

    Fix: Rename exports to snake_case to match src/utils/.

═══════════════════════════════════════════════════════════
```

### Formatting rules for the report

- The **finding title line** holds only the ID and the short title — nothing else. Everything else goes below as labeled fields so each row is short and scannable.
- **Always pair icons with a word.** Never use a bare icon as the only signal — `❌ CRITICAL`, not just `❌`. This keeps the report readable when skimming and doesn't force the user to memorize what each icon means.
- **Impact always carries its one-line meaning** (copy from the Impact table — "architectural stakes; think carefully before deciding" / "real tradeoff; pause to reason through it" / "quick decision; fix is obvious and narrowly scoped"). This makes LOW/MEDIUM/HIGH self-explanatory at the point of use instead of relying on the user to remember the table.
- Severity, Impact, Dimension, Location are each on their own line with aligned labels. Detail starts on its own line under a `Detail:` label so it can wrap naturally.

After the report, ask the user:

```
question: "Review complete. How would you like to proceed?"
header: "Implementation Review — [N] findings"
options:
  - label: "Triage findings"
    description: "Walk through each finding and decide."
  - label: "Save report & triage later"
    description: "Save the full report. Resume with /sdd-impl-review <report-path>."
  - label: "Save report only"
    description: "Save and finish — I'll handle the findings myself."
multiSelect: false
```

### Saving the report

Save to `$CONTEXT_ROOT/changes/<change-id>/reviews/impl-review.md` (or `$CONTEXT_ROOT/changes/<change-id>/reviews/impl-review-phase-N.md` for a phase-scoped review). Apply `../sdd-run/references/verification-freshness.md`: only a **full-plan review with every Automated Progress row complete** may atomically set `status: impl_reviewed` and write `verified_source: review:<repo-relative-report-path>`, `verified_verdict`, `verified_fingerprint`, `verified_at`, and `updated`. A phase-scoped/early review saves its report but leaves lifecycle status/snapshot unchanged, so it cannot satisfy roadmap dependents. If the user opts to triage, queue any "fix in plan/code" follow-ups into `$CONTEXT_ROOT/changes/<change-id>/follow-ups/review-fixes.md`.

```markdown
<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: [Plan Title]

- **Plan**: [plan file path]
- **Scope**: Phase [N] of [Total]
- **Date**: YYYY-MM-DD
- **Verdict**: [APPROVED/NEEDS ATTENTION/REJECTED]
- **Findings**: [N critical] [N warnings] [N observations]

## Verdicts

| Dimension           | Verdict           |
| ------------------- | ----------------- |
| Plan Adherence      | PASS/WARNING/FAIL |
| Scope Discipline    | PASS/WARNING/FAIL |
| Safety & Quality    | PASS/WARNING/FAIL |
| Architecture        | PASS/WARNING/FAIL |
| Pattern Consistency | PASS/WARNING/FAIL |
| Success Criteria    | PASS/WARNING/FAIL |
| Requirements        | PASS/WARNING/FAIL/NOT CHECKED |

## Requirements

[When the dimension is NOT CHECKED, only this line: `NOT CHECKED — <reason>`. Otherwise a table, one row per judged requirement; write `\|` for a `|` inside a cell.]

| ID     | Priority     | Verdict      | Evidence                                              | Record                                                          |
| ------ | ------------ | ------------ | ----------------------------------------------------- | --------------------------------------------------------------- |
| FR-001 | must-have    | BUILT        | code: src/export.ts:12; test: test/export.test.ts:8   | none                                                            |
| FR-002 | must-have    | MISSING      | no CSV writer in src/ or test/                        | none                                                            |
| FR-003 | nice-to-have | NOT VERIFIED | code: src/export.ts:40; test: none                    | none                                                            |
| US-01  | must-have    | NOT VERIFIED | code: src/export.ts:30; test: none                    | checked by Ann Lee on 2026-12-15: ran the export by hand        |

Missed must-haves: FR-002

## Document checks (specbound validate)

[The CLI's errors and warnings for this change and its note, or "Skipped validating this change: …". Not part of the verdict.]

## Findings

### F1 — SQL injection in auth handler

- **Severity**: ❌ CRITICAL
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/auth/handler.ts:42
- **Detail**: SQL query built with string concatenation. Plan specified parameterized queries.
- **Fix**: Replace the template literal with a parameterized query using db.query($1, [value]).
  - Strength: Matches pattern in src/users/query.ts; removes injection class.
  - Tradeoff: Minor — one call site, a few-line change.
  - Confidence: HIGH — identical pattern used elsewhere.
  - Blind spot: None significant.
- **Decision**: PENDING

### F2 — FR-002 — MISSING: export to CSV

- **Severity**: ❌ CRITICAL
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Requirements
- **Location**: N/A
- **Detail**: FR-002 (must-have): "User can export the report as CSV." Phase 2 covers it, but no code writes CSV and no test exercises it. No record under `## Waivers`.
- **Fix**: Build it now — add a CSV writer to src/export.ts and a test in test/export.test.ts.
- **Decision**: PENDING

### F3 — Unplanned /api/status endpoint

- **Severity**: ⚠️ WARNING
- **Impact**: 🔬 HIGH — architectural stakes; think carefully before deciding
- **Dimension**: Scope Discipline
- **Location**: src/api/routes.ts:18
- **Detail**: New GET /api/status endpoint not in plan.
- **Fix A ⭐ Recommended**: Document in the plan as an addendum
  - Strength: Preserves the work; updates source of truth.
  - Tradeoff: Plan becomes a slightly moving target.
  - Confidence: HIGH — addendum pattern used regularly here.
  - Blind spot: Original-scope stakeholders not notified.
- **Fix B**: Remove and add to follow-up work
  - Strength: Keeps scope discipline strict.
  - Tradeoff: Loses implemented work; another PR later.
  - Confidence: MEDIUM — depends on callers.
  - Blind spot: Haven't checked for callers.
- **Decision**: PENDING

### F4 — FR-003 — NOT VERIFIED: export progress bar

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Requirements
- **Location**: src/export.ts:40
- **Detail**: FR-003 (nice-to-have): the progress bar exists, but no test exercises it.
- **Fix**: Add a test for the progress bar in test/export.test.ts.
- **Decision**: PENDING

### F5 — camelCase vs. snake_case

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/utils/format.ts
- **Detail**: Uses camelCase while existing utils use snake_case.
- **Fix**: Rename exports to snake_case to match src/utils/.
- **Decision**: PENDING
```

The `<!-- IMPL-REVIEW-REPORT -->` marker and `Decision: PENDING` fields enable resume mode. Triage sets `Decision:` to FIXED, SKIPPED, ACCEPTED, DISMISSED, `ACCEPTED-AS-RULE: <rule title>`, WAIVED or CHECKED (the last two only for Requirements findings, Step 5).

"Save & triage later" → save, print the path, remind them to run `/sdd-impl-review <saved-report-path>`.
"Triage" → proceed to Step 5.

### When no one answers

When the "How would you like to proceed?" question can't be asked (no question tool, or a session that takes no answers, such as a headless `claude -p` run) or gets no answer, act exactly as "Save report only": save the report, write the freshness snapshot when the scope allows (as above; a REJECTED verdict is recorded as such), and finish. Your final message must end with the verdict lines copied exactly from the console report, each on its own line: `► Overall: <APPROVED | NEEDS ATTENTION | REJECTED>` and, when there are any, `► Missed must-haves: <IDs>`. A short summary may come before them, never after them, and no other wording (such as "Verdict: APPROVED") replaces them: a caller that reads only the last message, such as a script or an agent check, finds the verdict there. In this path never triage, never edit code or the plan, and never write a `## Waivers` record: only a person's answer in this session can accept a gap. An interactive session asks the question as before.

## Step 5: Interactive triage

Update the task's active form to "Triage"

### Resume mode

If entered via saved file: read it, parse `### F` headers, filter to `Decision: PENDING`. If none: "All findings triaged." Done.

### Triage loop

Walk findings in severity order (CRITICAL → WARNING → OBSERVATION). For each:

**With 2 fix options:**
Ask the user:

```
question: "F[N] — [title]\n\nSeverity: [sev icon] [SEV]\nImpact: [impact icon] [LEVEL] — [meaning]\nDimension: [dim]\nLocation: [loc]\n\nDetail: [detail]\n\n[Fix A block]\n\n[Fix B block]"
header: "Finding [current] of [total remaining]"
options:
  - label: "Apply Fix A ⭐"
    description: "[Fix A one-liner]"
  - label: "Apply Fix B"
    description: "[Fix B one-liner]"
  - label: "Skip"
    description: "Not worth fixing now."
  - label: "Record as lesson"
    description: "Save as a recurring project rule via /sdd-lesson."
multiSelect: false
```

**With 1 fix option:**
Ask the user:

```
question: "F[N] — [title]\n\nSeverity: [sev icon] [SEV]\nImpact: [impact icon] [LEVEL] — [meaning]\nDimension: [dim]\nLocation: [loc]\n\nDetail: [detail]\n\n[Fix block]"
header: "Finding [current] of [total remaining]"
options:
  - label: "Fix now"
    description: "[Fix one-liner]"
  - label: "Fix differently"
    description: "Different approach — let's discuss."
  - label: "Skip"
    description: "Not worth fixing now."
  - label: "Record as lesson"
    description: "Save as a recurring project rule via /sdd-lesson."
multiSelect: false
```

**Requirements findings** (Dimension Requirements) get their own options instead of the two blocks above. Offer "Record as checked" only when the verdict is NOT VERIFIED:

```
question: "F[N] — [ID] — [verdict]: [short name]\n\nSeverity: [sev icon] [SEV]\nPriority: [must-have/nice-to-have]\nDefinition: [definition text]\n\nEvidence: [code and test citations, or what is missing]\n\nA missed must-have keeps the review REJECTED until it is built, or until you accept the gap."
header: "Finding [current] of [total remaining]"
options:
  - label: "Build it now"
    description: "[Fix one-liner]"
  - label: "Waive with a reason"
    description: "Accept the gap. Your reason and name go under ## Waivers in change.md."
  - label: "Record as checked"
    description: "You verified it by hand. Say how; it goes under ## Waivers in change.md."
  - label: "Skip"
    description: "Leave it. A must-have stays blocking."
multiSelect: false
```

**Handling responses:**

- **Apply Fix A/B / Fix now**: show the exact before/after code change. Ask for confirmation ("Apply this?"), then perform the edit. Mark FIXED (record which option, e.g. "Fixed via Fix A").
- **Fix differently**: Ask the user for the preferred approach, perform the edit, mark FIXED.
- **Record as lesson**: pre-fill four lessons-entry fields directly from the finding — `Context` from the finding's Location, `Problem` from the finding's Detail, `Rule` and `Applies to` left as empty placeholders for the user to fill. Show the proposed entry as a complete markdown block and ask the user to edit / confirm via Ask the user: ("Approve this entry?" / "Edit before saving" / "Cancel"). On confirm, append the entry as a new H2 section to `$CONTEXT_ROOT/foundation/lessons.md` (legacy: `context/<app>/foundation/lessons.md`) — if the file does not exist, create it first with this canonical 5-line header (no separate template file; the header is embedded inline here):

  ```
  # Lessons Learned

  > Append-only register of recurring rules and patterns. Re-read at start by /sdd-frame, /sdd-research, /sdd-plan, /sdd-plan-review, /sdd-implement, /sdd-impl-review.

  ```

  The pre-fill-then-confirm flow is the load-bearing UX detail; the user must see the full proposed entry with the pre-filled Context/Problem and have a chance to edit Rule and Applies-to before append. After the append succeeds, **always** ask a follow-up via Ask the user: "Lesson saved. Also apply the fix to the current code?" with options "Yes — fix now" / "No — lesson only". **Never skip this question or decide on the user's behalf** — whether the fix is trivial, out of scope, or spans many files, the decision belongs to the user. If yes: show the before/after code change, perform the edit, mark `FIXED + ACCEPTED-AS-RULE: <rule title>`. If no: mark `ACCEPTED-AS-RULE: <rule title>` (finding stays unfixed, rule is recorded for future work).

- **Build it now** (Requirements): the "Fix now" flow above: show the change, confirm, edit, mark FIXED.
- **Waive with a reason**: ask for the reason in the person's own words. When the plan has a `Not covered:` line for this ID, offer its reason as the suggested answer for them to confirm or edit; never use it without their answer. Then take the name from `git config user.name` and ask them to confirm it, or to type it when that is empty. Show the exact line before writing it, write the record (below) and mark `WAIVED`.
- **Record as checked** (NOT VERIFIED only): ask how they checked it, in their own words, and take and confirm the name the same way. Show the line, write the record and mark `CHECKED`. For a finding that names several nice-to-have IDs, ask for the decision and the reason per ID, and write one record per ID.
- **Writing a record**: the line follows the record pattern in "Waivers" in `../sdd-shape/references/requirement-tracing.md` exactly: `- <ID>: waived by <name> on <today>: <reason>` or `- <ID>: checked by <name> on <today>: <reason>`, on one line (join a multi-line answer with spaces), at the very start of the line, with a non-empty name and reason. Append it to `## Waivers` in `change.md`, creating that section after `## Requirements` when the change has one, and otherwise after `## Notes` (at the end of the file when there is neither), as "Waivers" in `../sdd-shape/references/tracing-in-skills.md` says. When the ID already has a record (for example a `checked` record against a MISSING verdict), show it and replace that line, since two records for one ID count as none. In the same edit set `status: implemented` and `updated: <today>` in `change.md`'s frontmatter. Never write a record without the person's answer in this session: not from the plan's `Not covered:` line, a saved report, an earlier session or your own judgment, and never in an unattended run.
- **Skip** → SKIPPED. Move on, don't argue. A skipped missed must-have keeps the verdict REJECTED.
- **Other (free text)**: interpret the user's intent. Common intents: "fix differently" (especially in dual-fix context) → Ask the user for the preferred approach, perform the edit, mark FIXED; "accept risk" → mark ACCEPTED with the user's justification; "dismiss"/"disagree" → mark DISMISSED. For a Requirements finding, an intent to accept or dismiss the gap goes to the "Waive with a reason" flow instead: ACCEPTED or DISMISSED never covers a requirement gap, only a record does.

After each decision, if working from a saved file, update its `Decision:` field.

**Freshness after triage edits:** the saved review records what was inspected, while the canonical snapshot records whether it still matches current code/plan. If any triage decision edits implementation code **or the plan it was reviewed against**, or writes a `## Waivers` record, immediately set `change.md.status: implemented` and `updated: <today>` (snapshot fields may remain as ignored audit history). A record needs this too because `change.md` is outside the fingerprint: the saved verdict was reached without the record, and only the next full review counts it. The review file is stale; require a fresh full review before MR/archive/dependents. Decisions that only ACCEPT/SKIP/DISMISS without editing leave an existing full-review snapshot current once every PENDING decision is resolved; a phase-only report never creates one. A REJECTED verdict still requires a fresh review even when all findings were fixed, waived or checked.

### Summary

```
═══════════════════════════════════════════════════════════
  TRIAGE COMPLETE
═══════════════════════════════════════════════════════════

  Fixed:     F1, F2 (Fix A)   (2)
  Rule:      F3 (+ fixed)     (1)
  Skipped:   F4               (1)
  Accepted:  F5               (1)
  Waived:    F6 (FR-004)      (1)
  Checked:   F7 (US-02)       (1)

═══════════════════════════════════════════════════════════
```

If there's a saved report, update it with final decisions. Mark the review task completed.

If freshness was invalidated by a triage edit or a record, append: `Verification is stale after fixes; change.md is implemented and requires a fresh full review.` When the verdict was REJECTED, also say that it stays REJECTED until a fresh `/sdd-impl-review <change-id>` runs, and name any missed must-have that was skipped. Do not call the change reviewed until that new pass writes a current disposition.

## Notes

- This is a **review** skill. Default to analyzing and reporting — only make edits during triage when the user explicitly chooses "Apply Fix", "Fix differently" or "Build it now" for a specific finding, or answers "Waive with a reason" or "Record as checked" (the only way a `## Waivers` record is written).
- Be specific. "src/auth/handler.ts:42 — SQL query built with string concatenation, vulnerable to injection" — not "there might be a security issue somewhere".
- Don't flag style preferences unless they matter. If the code works and follows the plan, minor style differences from existing code are observations, not warnings.
- If the plan itself was flawed (e.g., planned an insecure approach), flag it — this review catches plan issues too.
- Impact is about _decision effort_, not _severity_. LOW impact on a CRITICAL finding means the fix is obvious; HIGH impact on a WARNING means the tradeoff is real.
- Two fix options only when there's a genuine tradeoff. Don't invent alternatives for trivial fixes.
- When reviewing a single phase, still check if changes from that phase broke assumptions of previous phases. Phases can interact.
- During triage, keep momentum. User already read the report.
- When fixing, minimal targeted edits. Don't refactor surrounding code or "improve" things that weren't flagged.
