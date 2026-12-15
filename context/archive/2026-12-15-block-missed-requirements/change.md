---
change_id: block-missed-requirements
title: Block approval when a must-have requirement is missing
status: archived
created: 2026-12-15
updated: 2026-12-15
archived_at: 2026-12-15T11:27:44Z
verified_source: review:context/changes/block-missed-requirements/reviews/impl-review.md
verified_verdict: APPROVED
verified_fingerprint: sha256:7f86758f330b8045eaa311f788801c6b98fbdfe7136a57c363416288a7acf32e
verified_at: 2026-12-15
project_slug: sdd-core
requirements: [US-01, FR-005, FR-006, FR-016, FR-017]
---

## Notes

Roadmap item S-03 in `context/foundation/sdd-core/roadmap.md`. PRD refs: US-01, FR-005, FR-006,
FR-016, FR-017. Outcome: user can run a review that checks each requirement against code and tests,
names any missed must-have, and blocks approval until it is built or a person waives it with a
reason. Builds on F-03 (repeatable agent checks) and S-02 (`specbound validate`). Also closes the
F-03 runner follow-ups that the 10-of-10 scenario relies on (F2, F3, F5, F7, F10).
