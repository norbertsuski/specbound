# Close the Skipped Review Findings on the Requirement-Form Rules — Plan Brief

> Full plan: `context/changes/form-rules-followups/plan.md`

## What & Why

The 0.12.1 reviews of `tighten-no-roadmap-form-rules` skipped five findings on purpose, because they
touched wording the headless scenario reads, or were edge cases. This change closes them: a drift
question that recommends deleting a valid `own` list, an ambiguous late reply, a wrong no-wait
example, three validator gaps, and a README sentence.

## Starting Point

`tracing-in-skills.md` and `/sdd-plan` (0.12.1) route forms, define the late answer and the
no-wait rule, and `validate-structure.sh` guards most of it exactly once. The scenario
`plan-leaves-form-to-person` was last proven 10 of 10.

## Desired End State

A roadmap change keeps a person's form when its roadmap item gives no IDs. "Go with your
recommendation" never writes a form unless it names one. The no-wait examples are accurate. Every
rule has a guard. The scenario passes 10 of 10 on the final text, and the release is 0.12.2.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) |
| --- | --- | --- |
| Roadmap item with no IDs | Keep the form, follow Re-planning | A check accepts the form there, so never recommend deleting it |
| "Go with your recommendation" after the hand-off | Not an answer unless it names a form or the requirements question | One reading for every run; keeps "only a person's answer" |
| No-wait example | `claude -p` or a sub-agent whose reply goes back to another agent | Unattended `/sdd-run` never runs `/sdd-plan` |
| Guards | All three older gaps plus each new rule | The last review demanded a check for every rule |
| Plain hand-off check | Only its "For a change on no roadmap" tail, rejecting `<change-id>` and `/sdd-` | The same line rightly names `/sdd-implement <change-id>` as a clipboard step |
| Re-proof | Two batches of 5 | The stop-and-ask failure showed up about once in 10 to 15 runs |

## Scope

**In scope:** `skills/sdd-shape/references/tracing-in-skills.md`, `skills/sdd-plan/SKILL.md`,
`scripts/validate-structure.sh`, `fixtures/scenarios/README.md`, version 0.12.2 and the bundle.

**Out of scope:** CLI logic, `requirement-tracing.md`, `plain-mode.md`, the scenario definition,
other skills, the drift question for an item that gives IDs.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Rules and guards | Three rule edits, guards for every rule | A guarded phrase repeated by an example |
| 2. Prove and release | Two live batches, README record, 0.12.2 | Rewording near the no-wait rule fails a run |

**Prerequisites:** Claude Code 2.1.302 or later for the live batches (the desktop app's copy).
**Estimated effort:** one session, 2 phases.

## Requirement Coverage

Coverage shows where the work is planned. It does not show that the work is built.

| Requirement | Priority | Phase(s) |
| --- | --- | --- |
| FR-001 No-ID roadmap item keeps the form | must-have | 1 |
| FR-002 A reply that names no form writes none | must-have | 1, 2 |
| FR-003 Sub-agent run recognised as no-wait | must-have | 1, 2 |
| FR-004 Structure check fails on removed rules or a Change ID | must-have | 1 |

## Open Risks & Assumptions

- The live batches cost about $3 on the maintainer's login.
- FR-001 and FR-002 are attended behaviour: shown by text and guards, not by a scenario.

## Success Criteria (Summary)

- No skill text recommends deleting a form a check accepts, or reads a bare "your recommendation" as a form answer.
- Removing any of these rules fails CI.
- The headless scenario still passes 10 of 10.
