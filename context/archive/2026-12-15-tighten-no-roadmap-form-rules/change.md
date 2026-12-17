---
change_id: tighten-no-roadmap-form-rules
title: Tighten the requirement-form rules for changes on no roadmap
status: archived
created: 2026-12-15
updated: 2026-12-17
archived_at: 2026-12-17T12:25:29Z
verified_source: review:context/changes/tighten-no-roadmap-form-rules/reviews/impl-review.md
verified_verdict: APPROVED
verified_fingerprint: sha256:df5de0b1cae97cc88fdaded3d98d53f25b9caa952d4c93b9f4ff70258c103399
verified_at: 2026-12-16
requirements: own
---

## Notes

Follow-up to the archived change `trace-changes-without-prd`. Its last implementation review
(`context/archive/2026-12-15-trace-changes-without-prd/reviews/impl-review.md`) was APPROVED, and
seven findings were left for a follow-up: F1 (plain hand-off names a command and a Change ID), F2
(a roadmap change with `own` is kept silently), F3 (an off-roadmap `none` that holds a
`project_slug` skips the re-plan check), F4 (the no-answer line has no guard), F6 ("Don't ask again
in the same session" can block settling the form), F7 (the wording of the no-wait rule invites
misreading) and F8 (the no-wait rule is guarded only by its lead sentence).

## Requirements

- FR-001: A developer can update a roadmap change that has `requirements: own` from its roadmap item when /sdd-plan finds they differ. Priority: must-have
- FR-002: A developer can settle the requirement form by answering after the hand-off, without planning the change again. Priority: must-have
- FR-003: A developer can re-plan a change on no roadmap that has `requirements: none` and a `project_slug`, and is asked when the new scope contradicts it. Priority: must-have
- FR-004: A developer can run /sdd-plan where nobody can reply and still get the plan with no form, while an attended session on any host still asks and waits. Priority: must-have
- FR-005: A non-technical operator can read the no-form hand-off without a command or a Change ID in it. Priority: must-have
- FR-006: A maintainer can see the structure check fail when the no-answer line or the no-wait rule is removed. Priority: must-have
