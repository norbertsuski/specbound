# Review follow-ups — trace-requirements-to-plan

From `../reviews/impl-review.md` (2026-12-13). Everything else in that review was fixed in this change.

## F8 — Stack skills still read a fixed `prd.md`

- **Where**: `skills/sdd-tech-stack-selector`, `skills/sdd-stack-assess`, `skills/sdd-test-plan`, `skills/sdd-health-check`; wording in `skills/sdd-roadmap/SKILL.md:136` and the `skills/sdd-help/SKILL.md` rows that name `prd.md`.
- **Why it matters**: `skills/sdd-project-run/references/project-state.md` now routes a project whose only PRD is versioned (eval case PS-10) to these skills, and they won't find that PRD.
- **Why not here**: the plan's "What We're NOT Doing" scoped it out (the bug predates tracing).
- **Next step**: a roadmap item, or a fix change, that makes these skills use "Current PRD" in `skills/sdd-shape/references/prd-schema.md`.
