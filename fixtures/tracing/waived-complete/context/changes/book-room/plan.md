# Book a Room Implementation Plan

## Overview

Book a meeting room for a time slot, with an optional note.

## What We're NOT Doing

- Not covered: FR-002, because the calendar API is not ready.

## Phase 1: Book a room

**Covers**: FR-001, US-01

### Overview

A booking form that refuses a slot that is already taken.

### Success Criteria:

#### Automated Verification:

- Tests pass: `npm test`

## Phase 2: Notes on a booking

**Depends on**: Phase 1

**Covers**: FR-003

### Overview

A free-text note on a booking.

### Success Criteria:

#### Automated Verification:

- Tests pass: `npm test`

## Progress

### Phase 1: Book a room

#### Automated

- [ ] 1.1 Tests pass

### Phase 2: Notes on a booking

#### Automated

- [ ] 2.1 Tests pass
