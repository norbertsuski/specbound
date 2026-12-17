# Requirement IDs for Existing Systems — Plan Brief

> Full plan: `context/changes/brownfield-requirement-ids/plan.md`

## What & Why

PRDs for existing systems (brownfield) list their scope items with a change tag but no requirement ID
or priority, so the roadmap can't reference them and tracing can't check them. This change makes every
`## Scope of Change` item a numbered, prioritized requirement, so brownfield projects can be traced like
greenfield ones. Delivers roadmap item S-06 (FR-001).

## Starting Point

`/sdd-shape` already numbers brownfield FRs (with a trailing `Change:` field), but the PRD schema's
Scope of Change template and `/sdd-prd` drop the IDs and priorities, and `/sdd-roadmap` only knows
greenfield section names. The CLI already parses the target form; this repo's own PRD uses it.

## Desired End State

A new brownfield PRD has lines like `- FR-003: [removed] Customer can no longer pay by cheque. Priority: must-have`,
`/sdd-roadmap` references those IDs, and `specbound validate` traces the project. Old ID-less PRDs keep
working, untraced, and a new `/sdd-prd` save upgrades them.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Tag position | `[tag]` right after `FR-NNN: `, in shape-notes and PRD | One format end to end; matches this repo's PRD and already parses. | Plan |
| Removed items | FR with `[removed]`, added to `/sdd-shape` | A removal is a behaviour change review should check. | Plan |
| Preserved items | FR IDs, must-have by default | Guardrails become checkable obligations, as in this repo's PRD. | Plan |
| Old PRD in `/sdd-roadmap` | Proceed, print one untraced line | Old PRDs stay valid; no new question in the normal flow. | Plan |
| Migration | Re-run `/sdd-prd` (versioned save) | No new machinery; the versioned save already exists. | Plan |
| Testing | Tracing sample + validator guards | Deterministic and runs in CI; no live agent cost. | Plan |
| sdd-pm-toolkit | Out of scope, noted | Separate plugin; roadmap marks it not blocking. | Roadmap |
| CLI | No code change | `FR_LINE` already treats the tag as text. | Plan |

## Scope

**In scope:**
- `prd-schema.md` Scope of Change format; one clarifying sentence in `requirement-tracing.md`
- `/sdd-shape`, `/sdd-prd`, `/sdd-roadmap` brownfield rules; one line in `/sdd-help`
- New `brownfield-traced` tracing sample
- Validator guards; release 0.13.0

**Out of scope:**
- CLI code, migration tool, agent scenario
- Changing old PRDs' validity; greenfield PRDs
- Porting to `sdd-pm-toolkit`

## Architecture / Approach

Schema first (it is the contract both skills conform to), proven by a hand-written tracing sample, then
`/sdd-shape` writes the form, `/sdd-prd` carries it (converting older trailing `Change:` fields and
self-checking the result), and `/sdd-roadmap` reads brownfield sections. Guards pin the wording.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Format contract and sample | Schema rule, contract sentence, `brownfield-traced` sample | Expected result written from tool output instead of the contract |
| 2. Skills write and read the format | Shape, PRD and roadmap skills agree with the schema | Missed greenfield-only wording left in a skill |
| 3. Guards and release | Validator guards, 0.13.0, rebuilt bundle | A guarded phrase that appears twice, so the guard can't catch a deletion |

**Prerequisites:** none (S-06 has no prerequisites).
**Estimated effort:** ~1–2 sessions across 3 phases.

## Requirement Coverage

Coverage shows where the work is planned. It does not show that the work is built.

| Requirement | Priority | Phase(s) |
| --- | --- | --- |
| FR-001 PRD for an existing system with requirement IDs and priorities | must-have | 1, 2 |

## Open Risks & Assumptions

- `sdd-pm-toolkit` keeps the old format until it adopts this change, so the shared format drifts for a while.
- Preserved must-haves each need a roadmap slice, which adds roadmap noise (the trade-off FR-001's Socrates note named).
- Agent compliance with the new `/sdd-prd` rules is checked by reading only, not by a repeated scenario.

## Success Criteria (Summary)

- A brownfield PRD generated from shape-notes has an ID, tag and priority on every scope item.
- `specbound validate` traces such a project and reports a must-have missing from its roadmap.
- An old ID-less brownfield PRD still passes and `/sdd-roadmap` says it is untraced.
