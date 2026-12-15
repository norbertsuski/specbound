# Trace Changes Without a PRD — Plan Brief

> Full plan: `context/changes/trace-changes-without-prd/plan.md`

## What & Why

In a traced `context/` folder, a change that is on no roadmap (a fix, docs, CI) gets no requirement form, so `specbound validate` reports it until someone edits `change.md` by hand. This plan lets `/sdd-plan` settle the form with the person: the change's own requirements, or a statement that it has no behaviour to trace. It closes roadmap item S-04 (FR-003, FR-010).

## Starting Point

The format for both forms (`requirements: own`, `requirements: none` with a reason) shipped with F-01, the CLI has checked them since S-02, and the review skills already read them. No skill writes them, and the `none` statement is visible only in the implementation review.

## Desired End State

Planning an off-roadmap change in a traced folder adds one question. `/sdd-plan` proposes a form from the agreed scope; the person accepts it, switches, or leaves the change without a list. The result is a `change.md` that validates, a plan whose phases cover the change's own requirements, and a `none` statement that every reviewer sees with its reason.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) |
| --- | --- | --- |
| Which skill settles the form | `/sdd-plan` only; `/sdd-new`, `/sdd-research` and `/sdd-frame` write nothing | Requirements are known only after the planning questions, and `own` without an FR line is invalid. |
| Who writes the FR lines | The skill drafts them, the person confirms or edits once | One question, exact format, and the person still owns the list. |
| How the form is chosen | The skill proposes `own` or `none`, one combined question | A person decides every `none`; an agent can't grant itself a way around tracing. |
| No answer (declined or headless) | Write no form, still write the plan | Same rule as waivers: no statement without a person's answer, and the gap stays a visible error. |
| Re-planning with a changed scope | Offer to update the form once; say nothing when the scope is the same | Mirrors the roadmap-drift question, so stale lists don't survive a re-plan. |
| Visibility of `none` | Shown in the brief, plan review, CLI summaries, MR description and run report; no verdict effect | The roadmap names this statement as the risk, so every reviewer must see it. |
| CLI work | Samples only, no rule change | The CLI already checks both forms; the sample proves skill-written files match. |
| Evidence | Validator guards and one headless agent scenario | The scenario tests the one dangerous behaviour: writing `none` unasked. |

## Scope

**In scope:**

- A "Changes on no roadmap" procedure in `tracing-in-skills.md`, and the person-only rule in `requirement-tracing.md`
- `/sdd-plan` running the procedure; wording in `/sdd-new`
- The `none` statement in `/sdd-plan-review`, `/sdd-mr`, `/sdd-run`, CLI summaries and `/sdd-help`
- Two changes added to the `skill-written` tracing sample
- The agent scenario `plan-leaves-form-to-person`
- Release 0.12.0, README and `CLAUDE.md`

**Out of scope:**

- Any change to the tracing format, its codes or CLI output
- A question in `/sdd-new`, `/sdd-research` or `/sdd-frame`
- Judging whether a `none` statement is true
- A new `FACTORY RESULT` key
- A fast path for small changes, CI in users' repos (S-05), `sdd-pm-toolkit`

## Architecture / Approach

The procedure is written once in `skills/sdd-shape/references/tracing-in-skills.md`, and skills link to it by relative path, as they do for the other tracing sections. `/sdd-plan` runs it after the approach is settled and before the phase outline, so the outline and `**Covers**:` lines can use the new IDs; it writes the fields together with `plan.md`. Review surfaces read the form from `change.md` frontmatter, so they work without the CLI. Evidence has three layers: validator guards for wording, a tracing sample for the files, and an agent scenario for behaviour.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Authoring procedure in the shared contract | The procedure, the re-plan rule and the person-only rule, with guards | Contradicting "Backfill and drift", which every creating skill follows |
| 2. `/sdd-plan` flow and the skills that create a change | `/sdd-plan` proposes, asks once and writes the form | The question appearing for roadmap changes, or counting as an auto-decision in plain mode |
| 3. Show the `none` statement where a change is reviewed | The statement in plan review, MR, run report and CLI summaries | Rewording an orchestration phrase that the validator greps |
| 4. Samples for skill-written `own` and `none` changes | An extended `skill-written` sample with hand-written expected results | Writing expected results from the tool's output instead of the contract |
| 5. Headless scenario for the form question | A scenario proving `/sdd-plan` never writes a form unasked, 5 of 5 | Headless `/sdd-plan` may stop before it writes a plan; the plan has a fallback |
| 6. Release 0.12.0 | Version, bundle, README and `CLAUDE.md` | Forgetting the bundle after the version bump |

**Prerequisites:** S-02 (`specbound validate`) is done. Node.js 22.18 or later for the npm checks; a Claude login for the live scenario batch.
**Estimated effort:** about 3 sessions across 6 phases. Phase 4 can run in parallel with Phases 2 and 3.

## Requirement Coverage

Coverage shows where the work is planned. It does not show that the work is built.

| Requirement | Priority | Phase(s) |
| --- | --- | --- |
| FR-003 List requirements in the change itself when it has no PRD, or state that it has no behaviour to trace | must-have | 1, 2, 3, 5 |
| FR-010 Validate a `context/` folder with the CLI, including requirements with no coverage | must-have | 4 |

## Open Risks & Assumptions

- The new question bends the PRD guardrail "the normal flow asks no more questions than today". It appears only for a change on no roadmap in a traced folder, which is outside the roadmap flow that the guardrail describes.
- "The scope changed" on a re-plan is an agent's judgment, so the update question may sometimes appear when it isn't needed.
- Showing a `none` statement does not prove it. A false statement still passes unless a reviewer objects.
- The scenario's prompt tells the agent to take its recommended options for planning questions. The procedure must say clearly that this is not an answer to the form question, or the scenario tests nothing.
- Live scenario runs of `/sdd-plan` cost more than the review scenarios; limits are set after one calibration run.

## Success Criteria (Summary)

- A developer who plans an off-roadmap change in a traced folder answers one question and gets a `change.md` that `specbound validate` accepts.
- A reviewer sees every "no behaviour to trace" statement and its reason in the plan review, the MR and the implementation review.
- `/sdd-plan` run with nobody to answer leaves the change without a form in 5 of 5 runs.
