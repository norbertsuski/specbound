---
project: 'Invoice Kit'
version: 1
status: active
created: 2025-11-04
updated: 2025-11-10
prd_version: 1
main_goal: speed
top_blocker: none
---

# Roadmap: Invoice Kit

> Derived from `context/foundation/invoice-kit/prd.md` (v1).

## Vision recap

A small Node.js module that totals a freelancer's invoices and exports them for the accounting tool's CSV import.

## North star

**S-01: billing script can total an invoice and export it as CSV.** It is the whole product, and the smallest slice that replaces the manual work.

## At a glance

| ID | Change ID | Outcome (user can …) | Prerequisites | PRD refs | Status |
| --- | --- | --- | --- | --- | --- |
| S-01 | invoice-basics | total an invoice and export it as CSV | — | FR-001, FR-002 | in-progress |

## Baseline

As of 2025-11-04: an empty Node.js package with a `node --test` script and no dependencies.

## Foundations

None: the baseline already has everything S-01 needs.

## Slices

### S-01: Invoice basics

- **Outcome:** billing script can total an invoice and export it as CSV.
- **Change ID:** invoice-basics
- **PRD refs:** FR-001, FR-002
- **Prerequisites:** —
- **Status:** in-progress

## Backlog Handoff

| Roadmap ID | Change ID | Suggested issue title | Ready for `/sdd-plan` | Notes |
| --- | --- | --- | --- | --- |
| S-01 | invoice-basics | Total an invoice and export it as CSV | yes | Planned in `context/changes/invoice-basics/plan.md` |

## Open Roadmap Questions

1. **Should a later version add VAT?** — Owner: Maya. Not blocking.

## Parked

- Taxes, currencies and discounts: Maya bills in one currency without VAT.

## Done
