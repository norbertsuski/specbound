---
change_id: report-uncovered-requirements
title: Validate context folders with the CLI and report uncovered requirements
status: archived
created: 2026-12-14
updated: 2026-12-14
archived_at: 2026-12-14T18:51:25Z
verified_source: review:reviews/impl-review.md
verified_verdict: NEEDS ATTENTION
verified_fingerprint: sha256:9943eaede036ab01be28c14d5db2328b34e5b32df1cfb2160602cf458b0da98a
verified_at: 2026-12-14
project_slug: sdd-core
requirements: [FR-010, FR-015, FR-016, FR-018]
---

## Notes

Roadmap item S-02 in `context/foundation/sdd-core/roadmap.md`. PRD refs: FR-010, FR-015, FR-016,
FR-018. Outcome: user can validate a `context/` folder with the CLI and see every requirement that
has no coverage, including IDs that no longer match the PRD or roadmap. Builds on F-01 (tracing
format and samples), F-02 (CLI base) and S-01 (skills write the tracing fields). Scope widened
during planning to structural checks of `change.md`, `plan.md`, `roadmap.md`, PRDs and `.sdd.yml`,
following OpenSpec's one-`validate`-command approach.
