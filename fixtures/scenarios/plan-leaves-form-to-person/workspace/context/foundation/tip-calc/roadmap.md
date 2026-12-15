---
project: 'Tip Calc'
version: 1
status: active
created: 2026-11-04
updated: 2026-11-20
prd_version: 1
main_goal: speed
top_blocker: none
---

# Roadmap: Tip Calc

> Derived from `context/foundation/tip-calc/prd.md` (v1).

## Vision recap

A small Node.js module that adds the tip to a bill and splits the total between the people at the table.

## North star

**S-02: script can split a total between the people at the table.** Splitting is what Sam does by hand today.

## At a glance

| ID | Change ID | Outcome (user can …) | Prerequisites | PRD refs | Status |
| --- | --- | --- | --- | --- | --- |
| S-01 | tip-total | get a bill's total with tip | — | FR-001 | done |
| S-02 | split-bill | split a total between people | S-01 | FR-002 | ready |

## Baseline

As of 2026-11-20: `src/tip.js` exports `totalWithTip`, and `README.md` documents it.

## Foundations

None: the baseline already has everything S-02 needs.

## Slices

### S-01: Tip total

- **Outcome:** script can get a bill's total with tip.
- **Change ID:** tip-total
- **PRD refs:** FR-001
- **Prerequisites:** —
- **Status:** done

### S-02: Split the bill

- **Outcome:** script can split a total between people.
- **Change ID:** split-bill
- **PRD refs:** FR-002
- **Prerequisites:** S-01
- **Status:** ready

## Backlog Handoff

| Roadmap ID | Change ID | Suggested issue title | Ready for `/sdd-plan` | Notes |
| --- | --- | --- | --- | --- |
| S-02 | split-bill | Split a total between people | yes | — |

## Open Roadmap Questions

1. **Should a later version allow uneven splits?** — Owner: Sam. Not blocking.

## Parked

- Uneven splits.

## Done

- S-01: Tip total.
