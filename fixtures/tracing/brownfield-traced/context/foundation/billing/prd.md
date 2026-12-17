---
project: 'Billing'
version: 1
status: draft
created: 2026-11-03
context_type: brownfield
---

# Billing: product requirements

## Current System Overview

An online shop's checkout and billing pages, used by about 4,000 customers a month.

## Problem Statement & Motivation

Customers lose their basket when they leave, and paying by card takes two steps.

## User & Persona

Returning customers who pay by card.

## Success Criteria

### Primary

- More baskets turn into orders.

### Guardrails

- Order history and past invoices keep working.

## User Stories

### US-01: Customer comes back to a saved basket

- **Given** a customer who saved a basket
- **When** they sign in again
- **Then** they see the saved basket

## Scope of Change

### Checkout

- FR-001: [new] Customer can save a basket for later. Priority: must-have
- FR-002: [modified] Customer can pay by card in one step (was: two steps). Priority: must-have
- FR-003: [removed] Customer can no longer pay by cheque. Priority: must-have
- FR-004: [new] Customer can get a reminder about a saved basket. Priority: nice-to-have

### Preserved

- FR-005: [preserved] Customer can see their order history. Priority: must-have
- FR-006: [preserved] Customer can download past invoices. Priority: must-have. Change: preserved
- [preserved] Gift wrapping at checkout

## Constraints & Compatibility

- Existing order and invoice links keep working.

## Business Logic Changes

No domain logic change. This is a checkout flow change.

## Access Control Changes

No access control changes — current model preserved.

## Non-Goals

- No new payment providers.

## Open Questions

1. **How long is a saved basket kept?** — Owner: product. By: 2026-12-01.
