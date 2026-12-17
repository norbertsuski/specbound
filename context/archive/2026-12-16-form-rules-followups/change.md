---
change_id: form-rules-followups
title: Close the skipped review findings on the requirement-form rules
status: archived
created: 2026-12-16
updated: 2026-12-17
archived_at: 2026-12-17T11:46:59Z
verified_source: review:context/changes/form-rules-followups/reviews/impl-review.md
verified_verdict: APPROVED
verified_fingerprint: sha256:f8d44a32aeafe360284f84882d3d75161a8a8fd0e105a024b987c586294ae446
verified_at: 2026-12-17
requirements: own
---

## Notes

Follow-up to `tighten-no-roadmap-form-rules` (v0.12.1). Its reviews
(`context/changes/tighten-no-roadmap-form-rules/reviews/impl-review.md`, earlier reports at
`5ccf6fb` and `549226a`) skipped these findings on purpose:

1. "Backfill and drift": a roadmap item that lists no FR/US (or an untraced project) still gets
   the drift question for an `own` form, recommending an update that deletes `## Requirements`,
   though a check accepts `own` there; the branch's closing claim (`change-gap` or
   `change-extra`) is false in that case (`cli/src/checks/tracing.ts:466-480`).
2. A reply like "go with your recommendation" after the hand-off can read as choosing the
   recommended form or as approving the plan; settle it in the non-answers list.
3. The no-wait example "an unattended `/sdd-run`" names a path that never runs `/sdd-plan`
   (unattended `/sdd-run` STOPs on a missing plan); use a sub-agent whose reply goes to another
   agent.
4. Guard gaps in `scripts/validate-structure.sh`: "show the difference and ask once: update" in
   Re-planning, the full clause "An `own` form never counts as the same IDs", and `<change-id>`
   in the plain hand-off.
5. `fixtures/scenarios/README.md:29` says the batches ran "on that final text".

Items 2 and 3 reword text the headless scenario `plan-leaves-form-to-person` reads, so it needs
two live batches again. Release 0.12.2.

## Requirements

- FR-001: A developer can re-plan a roadmap change that has `own` or `none` while its roadmap item lists no FR or US (or its project is untraced), and /sdd-plan keeps the form instead of recommending to replace it. Priority: must-have
- FR-002: A developer whose reply after the hand-off names no form, such as "go with your recommendation", keeps the change without a form. Priority: must-have
- FR-003: A developer can recognise a sub-agent run, as well as a headless run, as a run that does not wait for the form answer. Priority: must-have
- FR-004: A maintainer can see the structure check fail when the Re-planning question, the own-never-matches clause or a new rule of this change is removed, or when the plain hand-off names a Change ID. Priority: must-have
