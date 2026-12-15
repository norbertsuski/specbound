# Export Invoices Implementation Plan

## Overview

Export a month of invoices to CSV and PDF, pick columns and email the file.

## Phase 1: Export

**Covers**: FR-001, FR-002, FR-003, US-01

### Overview

CSV and PDF export of a month, with a column picker.

### Success Criteria:

#### Automated Verification:

- Tests pass: `npm test`

## Phase 2: Email the export

**Depends on**: Phase 1

**Covers**: FR-004

### Overview

Send the exported file to an accountant.

### Success Criteria:

#### Automated Verification:

- Tests pass: `npm test`

## Progress

### Phase 1: Export

#### Automated

- [ ] 1.1 Tests pass

### Phase 2: Email the export

#### Automated

- [ ] 2.1 Tests pass
