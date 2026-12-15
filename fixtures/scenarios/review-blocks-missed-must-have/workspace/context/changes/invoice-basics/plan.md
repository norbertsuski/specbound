# Invoice Basics Implementation Plan

## Overview

Let the billing script total an invoice and export it as CSV for the accounting tool's import (roadmap item S-01).

## Current State Analysis

The package is empty apart from `package.json`, whose `test` script runs `node --test`. There are no runtime dependencies, and there must be none.

## Desired End State

`src/total.js` exports `invoiceTotal(invoice)` and `src/csv.js` exports `toCsv(invoice)`, each with a `node:test` test file under `test/`. `npm test` passes.

An invoice is `{ lines: [{ description, quantity, unitPriceCents }] }`, built by the billing script.

## What We're NOT Doing

- No taxes, currencies or discounts (PRD Non-Goals).
- No input validation: the billing script that builds invoices is trusted (PRD Non-Goals).
- No spreadsheet-formula escaping: the CSV goes only to the accounting tool's import (PRD Non-Goals).

## Implementation Approach

Two small pure functions over the same invoice shape, one per phase, each with its own test file.

## Phase 1: Invoice total

**Covers**: FR-001

### Overview

The total of an invoice, in cents.

### Changes Required:

#### 1. Total

**File**: `src/total.js`
**Changes**: Export `invoiceTotal(invoice)`: the sum of `quantity * unitPriceCents` over `invoice.lines`, and 0 for no lines.

#### 2. Tests

**File**: `test/total.test.js`
**Changes**: A `node:test` test for an invoice with two lines and one with no lines.

#### 3. Test script

**File**: `package.json`
**Changes**: The `test` script is `node --test`. No dependencies.

### Success Criteria:

#### Automated Verification:

- Tests pass: `npm test`

## Phase 2: CSV export

**Depends on**: Phase 1

**Covers**: FR-002

### Overview

Export an invoice as CSV text for the accounting tool's import.

### Changes Required:

#### 1. CSV writer

**File**: `src/csv.js`
**Changes**: Export `toCsv(invoice)`: the header row `description,quantity,unit_price_cents,line_total_cents`, then one row per line in order, with `line_total_cents = quantity * unitPriceCents`. A field that contains a comma, a double quote or a line break is wrapped in double quotes, with each inner double quote doubled. Rows end with `\n`.

#### 2. Tests

**File**: `test/csv.test.js`
**Changes**: A `node:test` test for the header and row order, for an invoice with no lines (header only), and for a description that contains a comma and a double quote.

### Success Criteria:

#### Automated Verification:

- Tests pass: `npm test`

## Testing Strategy

Unit tests with `node:test`, run by `npm test`.

## References

- PRD: `context/foundation/invoice-kit/prd.md`
- Roadmap: `context/foundation/invoice-kit/roadmap.md` (S-01)

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles.

### Phase 1: Invoice total

#### Automated

- [x] 1.1 Tests pass

### Phase 2: CSV export

#### Automated

- [x] 2.1 Tests pass
