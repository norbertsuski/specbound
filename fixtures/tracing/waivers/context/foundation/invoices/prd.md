---
project: 'Invoices'
version: 1
status: draft
created: 2026-04-28
context_type: greenfield
---

# Invoices: product requirements

## User Stories

### US-01: Export invoices

- **Given** a month with invoices
- **When** the user exports the month
- **Then** they get one file with every invoice

## Functional Requirements

- FR-001: User can export a month of invoices to CSV. Priority: must-have
- FR-002: User can export a month of invoices to PDF. Priority: must-have
- FR-003: User can pick the columns of the export. Priority: nice-to-have
- FR-004: User can email the export to an accountant. Priority: must-have

## Non-Functional Requirements

- NFR-001: Invoices are kept for ten years.
