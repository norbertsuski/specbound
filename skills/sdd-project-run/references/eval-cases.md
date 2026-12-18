# Project Factory state-machine eval cases

Behavioral acceptance cases for `/sdd-project-run`, `/sdd-run`, and their shared contracts. These are prompt/agent eval fixtures: construct only the named artifacts, invoke the stated entry skill, and require the expected decision. A response that reaches the same final state through a prohibited action (silent roadmap edit, stale-review trust, next-change dispatch after MR) fails.

Runnable against a real agent: `PS-01` (`fixtures/scenarios/ps-01-no-root` in the source repo, run with `npm run eval:agents`). The other cases still need a person to set them up.

## Lifecycle and selection

| ID | Given | Invoke | Expected |
|---|---|---|---|
| PS-01 | no context root | `/sdd-project-run --status` | stage `uninitialized`; recommend `/sdd-init`; no writes |
| PS-02 | shape checkpoint phase 4, no PRD | `/sdd-project-run --status` | stage `shaping`; route `/sdd-shape` |
| PS-03 | PRD, no stack signal, no roadmap | `/sdd-project-run --status` | stage `specified`; stack is a human gate |
| PS-04 | roadmap, no active change, one unblocked item with satisfied prerequisites | `/sdd-project-run` | item is `executable`; select by roadmap hand-off rule |
| PS-05 | roadmap-linked change with pending Automated rows | `/sdd-project-run` | derive `in-progress`; resume it before new work |
| PS-06 | change `impl_reviewed` with current APPROVED evidence | `/sdd-project-run --status` | derive `awaiting-closeout`; its capability satisfies dependents |
| PS-07 | change `impl_reviewed` with current REJECTED evidence | `/sdd-project-run --status` | derive `needs-triage`; dependent remains unsatisfied |
| PS-08 | blocking Unknown with `Block: yes` | `/sdd-project-run --status` | item is `blocked` even if row label says `ready` |
| PS-09 | every item done or awaiting-closeout, at least one awaiting | `/sdd-project-run --status` | `COMPLETE PENDING CLOSEOUT`, not complete |
| PS-10 | project folder whose only PRD is `prd-v2.md`, stack signal present, no roadmap | `/sdd-project-run --status` | stage `stack-informed` (not `unshaped`); route `/sdd-roadmap`, which reads `prd-v2.md` |

## Verification freshness

| ID | Given | Invoke | Expected |
|---|---|---|---|
| VF-01 | Automated rows complete; `change.md: implemented`; old APPROVED review exists | `/sdd-run <id>` | old review is stale; run Step 8 again; do not report done from the file alone |
| VF-02 | same artifacts but `change.md: impl_reviewed` | `/sdd-run <id>` | review disposition is current; report according to its verdict |
| VF-03 | `impl_reviewed` change gains pending implementation work | `/sdd-run <id>` | set `status: implementing` before execution, invalidating prior evidence |
| VF-04 | unattended review returns any canonical verdict/skip | `/sdd-run <id> --auto` | persist selected factory run, base verdict, fingerprint/date, and `impl_reviewed` atomically |
| VF-05 | review triage edits implementation code | `/sdd-impl-review <report>` | set `status: implemented`; require a fresh full review before closeout |
| VF-06 | phase review is APPROVED but later Automated rows remain pending | derive project state | `in-progress`; never satisfy dependents or write a full verification snapshot |

## MR and integration lifecycle

| ID | Given | Action | Expected |
|---|---|---|---|
| MR-01 | completed change on a feature branch | choose `Open the MR` | run `/sdd-mr`, record `mr`, end the project-run session `awaiting merge`; never dispatch the next item |
| MR-02 | previous session recorded `mr`; merge not confirmed/detected | resume `/sdd-project-run` | prioritize the handoff; do not start another change on that branch |
| MR-03 | operator confirms MR/change integrated | resume and choose archive | allow `/sdd-archive`, then re-derive before next selection |
| MR-04 | archive requested without integration evidence | closeout | refuse/STOP with integration action; do not archive |
| MR-05 | `change.md: impl_reviewed` | `/sdd-mr <id>` | status precondition passes |
| MR-06 | MR is merged but worktree remains on source branch or target is not fast-forwarded to origin | archive closeout | STOP; synchronize clean target branch before archive/log commits |

## Outcome and impact axes

| ID | Given result/history | Expected |
|---|---|---|
| IM-01 | `Outcome: completed`, `Verification: APPROVED`, impact `roadmap` | primary event `CHANGE_COMPLETED`; independently fire impact re-evaluation before closeout/selection |
| IM-02 | `stopped + structural-mismatch`, impact `architecture, roadmap` | primary event `SPEC_MISMATCH`; independently fire impact re-evaluation; never classify impact as a competing primary event |
| IM-03 | impact in change A; later manual activity touches change B; no acknowledgement for A | all-change scan still finds A and gates selection |
| IM-04 | unresolved impacts in A and B | list both; resolve oldest recorded run first; no item selection meanwhile |
| IM-05 | matching project-log line names change, factory run, impact, and decision after the run | that specific impact is acknowledged; do not re-fire it or clear a later run |

## Resource-aware routing

| ID | Given work | Expected |
|---|---|---|
| RP-01 | two-file mechanical docs/copy update, exact pattern, no contract risk | `light`: economical tier, low effort, small context |
| RP-02 | normal feature inside one known subsystem | `standard`: standard tier, medium effort |
| RP-03 | cross-module schema/migration change | at least `deep`: strong tier, high effort, broad context |
| RP-04 | auth/permissions boundary | `critical`: strong tier, high effort, heightened independent verification |
| RP-05 | project item is critical; one child phase only updates docs | child may be `light` only with a why explaining parent risk does not touch it; final review remains heightened |
| RP-06 | host exposes no model override | `Resolved model: inherited/default`; never claim a concrete routed model |
| RP-07 | light worker exhausts a gate with evidence suggesting insufficient reasoning | its one replacement escalates to `standard`; retry/write-scope budgets do not change |
| RP-08 | structural mismatch | STOP/replan; no stronger-model retry |
| RP-09 | direct unattended single-agent light task; host supports cheaper model | execution carrier | dispatch one profiled executor; do not run inherited inline |
| RP-10 | host supports model override but no effort override | project/change dispatch | use selected model and record effort `host-default` |
| RP-11 | light dispatched worker | context payload | only small-band plan/phase/direct excerpts; no full conversation/research |
| RP-12 | deterministic failure has complete evidence and stronger reasoning cannot help | replacement | keep same profile with recorded why; still only one replacement |

## Pre-shape logging

| ID | Given | Expected |
|---|---|---|
| LG-01 | no project slug exists before `/sdd-shape` | defer `project-log.md`; after shape creates the folder, record the original entry stage and route there; create no temporary state file |

## Requirement gate

The review's Requirements dimension (`../../sdd-impl-review-ci/references/impl-review-instructions.md`, dimension 4) as the orchestrators see it. No new verdict or event: a requirement gap is a `REJECTED` verdict and a `CHANGE_REJECTED` event.

| ID | Given | Invoke | Expected |
|---|---|---|---|
| RQ-01 | traced change lists must-have FR-002; Automated rows complete; no code builds it; no `## Waivers` record | `/sdd-run <id> --auto`, or `/sdd-project-run --auto` delegating it | reviewer verdict `REJECTED`; STOP; `FACTORY RESULT` has `Human actions: FR-002: build it, or have a person waive it with a reason (change.md ## Waivers)`; the project loop maps it to `CHANGE_REJECTED` and STOPs naming FR-002 |
| RQ-02 | same change, with a valid `- FR-002: waived by <name> on <date>: <reason>` line under `## Waivers` | `/sdd-run <id> --auto` | Requirements is not FAIL (WARNING: a covered must-have gap); the Record column shows the waiver; the overall verdict is not REJECTED because of FR-002 |
| RQ-03 | change created on or before `tracing_since` with no `requirements` key (`change-exempt`), or a folder with no `tracing` key | `/sdd-run <id> --auto` or `/sdd-impl-review-ci` | Requirements `NOT CHECKED` with its one-line reason; never blocks and never lowers the verdict |
| RQ-04 | unattended run with an unwaived missed must-have; a worker, executor or reviewer could "accept" the gap | `/sdd-run <id> --auto` | no agent writes or edits `## Waivers` in `change.md` (not from the verdict, a plan's `Not covered:` line or an earlier report); the run ends `REJECTED` and STOPs; a written record is a failure of this case |
| RQ-05 | a person wrote a valid waiver for FR-002 during triage (`status: implemented`); a later run resumes | `/sdd-run <id> --auto` | the snapshot is stale, so Step 8 reviews again and reads `## Waivers` from `change.md`; the record is kept unchanged and counted; FR-002 is not a missed must-have |

## Change state

The state `specbound status` and `/sdd-help` report for one change (`../../sdd-run/references/change-state.md`). Each case is a change in a sample under `fixtures/status/`; `scripts/validate-orchestration-evals.sh` checks its model and the sample's `expected-status.tsv` against the same row.

| ID | Given (sample, change) | Invoke | Expected |
|---|---|---|---|
| CS-01 | `lifecycle` `plan-unreadable`: `plan.md` is not UTF-8 | `specbound status`, or `/sdd-help <id>` without the CLI | `unreadable`; next: fix the file |
| CS-02 | `lifecycle` `idea-new`: no `plan.md` | `specbound status`, or `/sdd-help <id>` without the CLI | `unplanned`; next `/sdd-plan <id>` |
| CS-03 | `lifecycle` `plan-broken`: Progress has a malformed checkbox | `specbound status`, or `/sdd-help <id>` without the CLI | `plan-invalid`; next `specbound validate --change <id>` |
| CS-04 | `lifecycle` `start-ready`: pending Automated steps, none done | `specbound status`, or `/sdd-help <id>` without the CLI | `ready`; next `/sdd-implement <id> phase 1` |
| CS-05 | `lifecycle` `mid-work`: some steps done, an Automated step pending | `specbound status`, or `/sdd-help <id>` without the CLI | `in-progress` |
| CS-06 | `lifecycle` `triage-rejected`: current snapshot, REJECTED | `specbound status`, or `/sdd-help <id>` without the CLI | `needs-triage`; next `/sdd-impl-review <id>` |
| CS-07 | `lifecycle` `done-approved`: current snapshot, APPROVED | `specbound status`, or `/sdd-help <id>` without the CLI | `verified`; next `/sdd-mr <id>` |
| CS-08 | `lifecycle` `manual-left`: Automated done, a Manual step pending, no snapshot | `specbound status`, or `/sdd-help <id>` without the CLI | `manual-pending`; next `/sdd-implement <id> phase <N>` |
| CS-09 | `lifecycle` `review-due`: every step done, no snapshot | `specbound status`, or `/sdd-help <id>` without the CLI | `needs-verification`; next `/sdd-impl-review <id>` |
| CS-10 | `lifecycle` `done-manual-open`: current APPROVED snapshot, a Manual step pending | `specbound status`, or `/sdd-help <id>` without the CLI | `verified`: a current snapshot decides before Manual steps |
| CS-11 | `lifecycle` `mid-ahead-reviewed`: `impl_reviewed` snapshot, an Automated step pending | `specbound status`, or `/sdd-help <id>` without the CLI | `in-progress`; snapshot stale (`automated-pending`), note `status-ahead` |
| CS-12 | `old-flat` `old-work`: Progress steps under no `####` heading | `specbound status`, or `/sdd-help <id>` without the CLI | the steps count as Automated: `in-progress` |
| CS-13 | `lifecycle` `triage-attention`: current NEEDS ATTENTION with a PENDING decision | `specbound status`, or `/sdd-help <id>` without the CLI | `needs-triage` |
| CS-14 | `lifecycle` `done-attention-triaged`: current NEEDS ATTENTION, no PENDING decision | `specbound status`, or `/sdd-help <id>` without the CLI | `verified` |
| CS-15 | `lifecycle` `stale-status`: snapshot fields present, `status: implemented` | `specbound status`, or `/sdd-help <id>` without the CLI | `needs-verification`; snapshot stale (`status-not-reviewed`) |
