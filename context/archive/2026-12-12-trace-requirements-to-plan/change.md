---
change_id: trace-requirements-to-plan
title: Carry roadmap requirement IDs into the change and plan coverage
status: archived
created: 2026-12-12
updated: 2026-12-14
archived_at: 2026-12-14T11:13:37Z
project_slug: sdd-core
requirements: [FR-002, FR-004, FR-015, FR-018]
verified_source: review:reviews/impl-review.md
verified_verdict: APPROVED
verified_fingerprint: sha256:a8e24e0356dcd02a661113af36e89472cb7763bb44ca13f58a5a744850c99890
verified_at: 2026-12-13
---

## Notes

Roadmap item S-01 in `context/foundation/sdd-core/roadmap.md`. PRD refs: FR-002, FR-004, FR-015,
FR-018. Outcome: user can opt a `context/` folder in to tracing, create a change that carries its
roadmap slice's requirement IDs, and see which plan phase covers each one. Builds on the format
defined by F-01 (`context/archive/2026-12-08-requirement-tracing-format/`). Roadmap risk: it must
not add questions to the normal flow.
