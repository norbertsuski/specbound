---
change_id: cli-base
title: Create the installable CLI base
status: archived
created: 2026-12-12
updated: 2026-12-12
verified_source: review:reviews/impl-review.md
verified_verdict: APPROVED
verified_fingerprint: sha256:1d326437e5ddd8ae615fc02df67e01629a8c6828eb3797d542a5953b6d478d69
verified_at: 2026-12-12
archived_at: 2026-12-12T16:25:36Z
---

## Notes

Roadmap item F-02 in `context/foundation/sdd-core/roadmap.md`. PRD refs: FR-010, FR-016, Quality
requirements. Settles the item's two unknowns: what the CLI needs on a user's machine and how it is
installed (Node 22 or later, one bundled file), and how Codex and Cursor copies get it (the bundle
lives in the `sdd-cli` skill folder, so `cp -R sdd-*` carries it; Open Roadmap Question 2, CLI
part only).
