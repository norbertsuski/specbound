---
project: 'Invoice Kit'
version: 1
status: reviewed
created: 2025-11-03
context_type: greenfield
---

# Invoice Kit: product requirements

## Vision & Problem Statement

A freelancer who bills a few clients a month adds up invoice lines by hand and retypes them into the accounting tool, and gets totals wrong about once a month.

Invoice Kit is a small Node.js module that the freelancer's own billing script calls: it totals an invoice and exports its lines for the accounting tool's CSV import.

## User & Persona

Maya, a freelance designer, runs her own billing script at the end of each month to produce invoices for her clients.

## Success Criteria

### Primary

- Every invoice total matches the sum of its lines.
- The accounting tool imports an exported invoice without manual edits.

### Secondary

- The module has no runtime dependencies.

### Guardrails

- Amounts are whole cents, so no total is off by a rounding error.

## User Stories

The billing script builds an invoice, asks for its total, and exports it for the accounting tool. Both steps are covered by the functional requirements below.

## Functional Requirements

- FR-001: Billing script can get an invoice's total in cents, which is the sum of quantity × unit price in cents over all of the invoice's lines, and 0 for an invoice with no lines. Priority: must-have
- FR-002: Billing script can export an invoice as CSV text: a header row `description,quantity,unit_price_cents,line_total_cents`, then one row per invoice line in the invoice's order, where line_total_cents is quantity × unit price in cents; a field that contains a comma, a double quote or a line break is wrapped in double quotes, with each double quote inside it doubled. Priority: must-have

## Non-Functional Requirements

- All amounts, in and out, are whole numbers of cents.
- The module installs with no runtime dependencies.

## Business Logic

An invoice's total is always the sum of its line totals, and a line total is always quantity × unit price, both in whole cents.

The billing script supplies the invoice lines (description, quantity, unit price in cents). Invoice Kit returns the total and the CSV text; the billing script decides where they go.

## Access Control

Single user; no auth; the module runs inside the user's own script on their machine.

## Non-Goals

- No taxes, currencies or discounts: Maya bills in one currency without VAT.
- No input validation: invoices are built by the user's own billing script, which is trusted.
- No spreadsheet-formula escaping: the CSV goes only to the accounting tool's import, never to a spreadsheet.

## Open Questions

1. **Should a later version add VAT?** — Owner: Maya. Not blocking.
