# Tighten the Requirement-Form Rules for Changes on No Roadmap — Plan Brief

> Full plan: `context/changes/tighten-no-roadmap-form-rules/plan.md`

## What & Why

The last review of `trace-changes-without-prd` (APPROVED) left seven findings for a follow-up. Two
drift paths in "Backfill and drift" skip a check, the "ask once" rule and the no-wait rule are
worded so they can block or mislead, the plain hand-off shows a command, and the validator pins too
little of the rules the headless scenario depends on.

## Starting Point

Release 0.12.0 on `main`: `/sdd-plan` asks one question to settle `own` or `none` for a change on no
roadmap, and never writes a form without a person's answer. The scenario
`plan-leaves-form-to-person` is proven 5 of 5 on the current wording, after two 4 of 5 batches with
different failures.

## Desired End State

Every person-chosen form is routed by roadmap membership alone: on a roadmap it gets the drift
question, off a roadmap it gets the re-plan check. A person can answer the form question after the
hand-off and have it written at once. Headless runs still write the plan and no form; an attended
session on any host still asks and waits. Plain operators see no command or Change ID, and the
validator fails when any of these rules is removed.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) |
| --- | --- | --- |
| Roadmap change with `own` (F2) | Ask the drift question, as for `none` | One rule for every person-chosen form on a roadmap change, and the CLI already reports the gap. |
| Late answer (F6) | Write it right away; ask once per run | A choosing reply after the person saw the proposal is their answer, so a second run would only repeat it. |
| No-wait case (F7) | Told to go on, or the run ends with the turn | Keeps attended Codex and Cursor sessions asking, while headless runs still write the plan. |
| Proof | Two live batches of 5 | The stop-and-ask failure appeared about once in 10 to 15 runs, so one batch can miss it. |
| Requirement form | `own`, FR-001 to FR-006 | Chosen by the person in this session. |

## Scope

**In scope:**
- `skills/sdd-shape/references/tracing-in-skills.md`: "Backfill and drift", the scope lines of "Changes on no roadmap", asking once, the late answer, the no-wait rule.
- `skills/sdd-plan/SKILL.md`: Step 1 and item 7 wording, late answer after the hand-off, plain hand-off.
- `scripts/validate-structure.sh`: guards for each new rule and the no-answer line.
- Two live batches, the scenario README, release 0.12.1.

**Out of scope:**
- CLI code, new tracing samples, new scenarios, `scenario.json` changes.
- `requirement-tracing.md`, `/sdd-new`, `/sdd-research`, `/sdd-frame`, review skills.

## Architecture / Approach

Contract first, each new sentence guarded in the same phase; then `/sdd-plan`, which only routes to
the contract and adds its hand-off and late-answer steps; then prove on the final text and release.
The no-answer line the scenario reads is left word for word and gets a guard.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Contract and its guards | New routing, ask-once, late-answer and no-wait rules in the shared contract, guarded | A guarded phrase that repeats lets a guard pass with the rule deleted |
| 2. `/sdd-plan` text and its guards | Skill aligned with the contract; plain hand-off without command | Rewording the no-answer bullet reopens the stop-and-ask failure |
| 3. Prove and release | Two 5 of 5 batches, scenario README, 0.12.1 | A batch fails and the wording needs another round |

**Prerequisites:** Claude Code 2.1.302 or later for live batches; the person's go-ahead for each batch.
**Estimated effort:** ~1 session across 3 phases, plus about $2.80 of live runs.

## Requirement Coverage

Coverage shows where the work is planned. It does not show that the work is built.

| Requirement | Priority | Phase(s) |
| --- | --- | --- |
| FR-001 Update a roadmap change with `own` from its roadmap item | must-have | 1 |
| FR-002 Settle the form by answering after the hand-off | must-have | 1, 2 |
| FR-003 Re-plan an off-roadmap `none` that has a `project_slug` | must-have | 1 |
| FR-004 Headless run writes the plan with no form; attended runs ask and wait | must-have | 1, 2, 3 |
| FR-005 Plain hand-off without a command or Change ID | must-have | 2 |
| FR-006 Structure check fails when the no-answer line or no-wait rule is removed | must-have | 1, 2 |

## Open Risks & Assumptions

- Rewording the no-wait rule may shift headless behaviour again; two batches lower, but do not remove, that risk.
- The attended paths (late answer, drift question for `own`) are checked by hand only.

## Success Criteria (Summary)

- A roadmap change with `own`, and an off-roadmap `none` with a `project_slug`, both get the right question when re-planned.
- A person can answer the form question after the hand-off and see it written.
- `plan-leaves-form-to-person` passes 10 of 10 on the final text.
