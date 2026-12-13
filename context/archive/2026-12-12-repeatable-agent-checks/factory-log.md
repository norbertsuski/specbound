# Factory Log — repeatable-agent-checks

> Append-only orchestration event ledger written by /sdd-run. Execution truth is plan.md ## Progress; retry, verification-source, and project-impact events are crash-safety inputs.

## Run 1 — 2026-12-12

- **Mode**: attended
- **Entry state**: no change folder; created with /sdd-new, planned inline with /sdd-plan (research folded into planning), plan-review skipped by choice; 0/16 progress rows done
- **Plan fingerprint**: `sha256:74ddc9af0985`
- **Strategy**: single-agent
- **Why**: Linear graph (no Depends on lines): P2's driver imports P1's scenario/workspace/grade modules and P3's scenarios and CI step need P2's runner. Write scopes overlap (package.json in P1 and P2) and each phase is moderate, so separate workers would cost more than they save. Attended, so execution is inline: a dispatched executor could not relay the per-phase manual pause or the commit-message approval.

### Phases

| Phase | Worker | Profile | Model / effort | Outcome | Retries | Commit |
|---|---|---|---|---|---|---|
| P1 Scenario format and grading | inline | standard | inherited / medium | done | 0 | 36b6032 |
| P2 Agent driver and batch runner | inline | deep | inherited / high | done | 0 | 2d7251c |
| P3 First scenarios and wiring | inline | standard | inherited / medium | done | 0 | 89fad8e |

- Adaptation P2: Ctrl-C handling added (stop starting runs, finish in-flight, verdict incomplete with stop reason `interrupted`); a relative `--claude` path is made absolute because agents start inside the workspace copy (found by a demo batch, regression-tested).
- Review triage (round 1, delegated to the factory by the operator): fixed F1–F8 and F10, and the removeWorkspace guard from F9. Process-group signalling was skipped because detached agents would outlive a closed terminal. The changed contracts are in plan.md "Review Addendum"; 133 tests pass, and each fix was mutation-tested.
- Live run P3: help-recommends-plan proven 3 of 3 ($0.33), ps-01-no-root proven 3 of 3 ($0.25); every run changed no files and isolation checks passed.
- Live smoke after round-1 fixes (dab5d5a): both scenarios proven 1 of 1 ($0.23); runs loaded the per-run plugin copy and showed `apiKeySource: none`.
- Review triage (round 2, delegated to the factory by the operator): fixed R1–R10 (reviews/impl-review-2.md): wider env filter, host Claude Code session variables dropped, SIGTERM/SIGHUP quit path, run ends on agent exit, exit by verdict after a harmless Ctrl-C, verbatim plugin links, NUL validation, and bounded, self-cleaning Ctrl-C tests. 139 tests pass; each fix was mutation-tested.

### Execution profile decisions

- `P1 — profile=standard; tier=standard; model=inherited; effort=medium; context=scoped (carrier=inline, advisory); verification=independent; why=new pure-logic modules inside one repo-only subsystem, existing node:test/tsconfig patterns, no API/schema/security effect`
- `P2 — profile=deep; tier=strong; model=inherited; effort=high; context=broad (carrier=inline, advisory); verification=independent; why=new integration with an external agent process (signals, stream parsing, isolation verification, concurrency, spend cap); a false pass would undermine S-03's proof`
- `P3 — profile=standard; tier=standard; model=inherited; effort=medium; context=scoped (carrier=inline, advisory); verification=independent; why=fixtures, docs and validator/CI wiring following existing patterns, plus one live run`
- `reviewer — profile=deep; tier=strong; model=to be resolved at dispatch; effort=high; context=broad; verification=independent; why=strongest implementation signal is deep (P2); no critical signal (no auth or secrets: credentials stay with the claude binary)`

Review-fix commits (attended triage delegated to the factory, inline, after P3): dab5d5a (round 1, F1–F10), 0b4295c (round 2, R1–R10). Plan fingerprint after the Review Addendum: `sha256:f6681b57182f`.

- **Reviewer profile**: deep — two independent general-purpose reviewer agents per pass (plan drift; safety, quality and patterns), three full passes — model inherited — effort default — why: P2 integrates an external agent process with signals, isolation and a spend cap; a false pass would undermine S-03
- **Verification**: impl-review: NEEDS ATTENTION (`reviews/impl-review.md`, final pass at 0b4295c, 0 critical / 6 warnings / 4 observations, recorded as-is and queued in `follow-ups/review-fixes.md`; earlier passes NEEDS ATTENTION and NEEDS ATTENTION, every finding fixed). Fingerprint over 30 paths: each path hashed with its content, digests streamed into one sha256.
- **Human interventions**: plan review skipped by choice; live runs approved (3 per scenario on 89fad8e, 1-run smokes on dab5d5a and 0b4295c, $1.04 in all); operator confirmed the manual rows; triage of both review rounds delegated to the factory; operator chose to record the final verdict as-is unless critical
- **Project impact**: none
- **Result**: complete
