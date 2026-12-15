---
change_id: trace-changes-without-prd
title: Support requirements in changes that have no PRD
status: archived
created: 2026-12-15
updated: 2026-12-15
archived_at: 2026-12-15T13:16:34Z
verified_source: review:context/changes/trace-changes-without-prd/reviews/impl-review.md
verified_verdict: APPROVED
verified_fingerprint: sha256:8b3c3e058fb72559046d0586acc04168e98e8415be48f9364733bab99f3cafe8
verified_at: 2026-12-15
project_slug: sdd-core
requirements: [FR-003, FR-010]
---

## Notes

Roadmap item S-04 in `context/foundation/sdd-core/roadmap.md`. PRD refs: FR-003, FR-010. Outcome:
user can list requirements in a change that has no PRD, or state that it has no behaviour to trace,
and have the CLI check it the same way.

The format (`requirements: own` and `requirements: none`) shipped with F-01 and the CLI has checked
both forms since S-02. This change adds the part that is still missing: a flow in the skills that
writes them, and the `none` claim shown wherever a change is reviewed.
