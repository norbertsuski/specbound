---
change_id: cli-change-status
title: Report the state of changes from the CLI
status: archived
created: 2026-12-17
updated: 2026-12-21
archived_at: 2026-12-21T10:30:52Z
verified_source: review:context/changes/cli-change-status/reviews/impl-review.md
verified_verdict: APPROVED
verified_fingerprint: sha256:2ed7a9a97182e9f33aaa553d2e4d25b0c24f04ef29e04032a702433982629e48
verified_at: 2026-12-21
project_slug: sdd-core
requirements: [FR-009, FR-015]
---

## Notes

Roadmap item S-07 in `context/foundation/sdd-core/roadmap.md`. PRD refs: FR-009, FR-015. Outcome:
user can get the current state of changes from the CLI. Prerequisites F-01 and F-02 (both done).
Roadmap risk: state rules are prose today, and the CLI and skills must give the same answer on the
shared sample folders, or agents act on conflicting states.
