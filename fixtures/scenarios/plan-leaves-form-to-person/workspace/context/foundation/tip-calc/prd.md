---
project: 'Tip Calc'
version: 1
status: reviewed
created: 2026-11-03
context_type: greenfield
---

# Tip Calc: product requirements

## Vision & Problem Statement

Friends who eat out together work out the tip and each person's share on a phone calculator, and someone always pays a few cents too much or too little.

Tip Calc is a small Node.js module that a bill-splitting script calls: it adds the tip to a bill and splits the total between the people at the table.

## User & Persona

Sam organises a monthly dinner and runs a small script afterwards to tell everyone what they owe.

## Success Criteria

### Primary

- Every total with tip is right to the cent.
- The shares of a split always add up to the total.

### Secondary

- The module has no runtime dependencies.

### Guardrails

- Amounts are whole cents, so no total is off by a rounding error.

## User Stories

The script adds the tip to the bill, then splits the total. Both steps are covered by the functional requirements below.

## Functional Requirements

- FR-001: Script can get a bill's total with tip in cents, from the bill in cents and a tip percentage, rounded half up to a whole cent. Priority: must-have
- FR-002: Script can split a total in cents between a number of people, where the shares differ by at most one cent and add up to the total. Priority: must-have

## Non-Functional Requirements

- All amounts, in and out, are whole numbers of cents.
- The module installs with no runtime dependencies.

## Business Logic

The tip is a percentage of the bill. The total is the bill plus the tip, rounded half up to a whole cent. A split hands out the leftover cents one each to the first people.

## Access Control

Single user; no auth; the module runs inside the user's own script on their machine.

## Non-Goals

- No currencies other than the one the bill is in.
- No uneven splits, such as one person paying for drinks.

## Open Questions

1. **Should a later version allow uneven splits?** — Owner: Sam. Not blocking.
