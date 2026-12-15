# Factory Log — block-missed-requirements

> Append-only orchestration event ledger written by /sdd-run. Execution truth is plan.md ## Progress; retry, verification-source, and project-impact events are crash-safety inputs.

## Run 1 — 2026-12-15

- **Mode**: attended
- **Entry state**: planned, 0/30 progress rows done; plan-review: skipped (user chose to proceed)
- **Plan fingerprint**: `sha256:781c73261599`
- **Strategy**: multi-agent DAG
- **Why**: P1 (agent runner: scripts/agent-checks, scenario fixtures) and P2 (waiver contract, CLI tracing check, tracing samples, bundle) declare no dependencies and pass all four independence tests: disjoint files, no shared contracts, neither phase's criteria consume the other's output, no shared generated artifact (the runner is never bundled). P4 (reviewer reference, CI skill, orchestration, eval cases) and P5 (new agent scenarios) both follow P3 and are likewise disjoint. Every phase is multi-file and the plan is long (6 phases, ~38 KB), so fresh scoped context per phase pays. Execution is serialized; the graph isolates failures between siblings.
- **Graph**: `{P1 ∥ P2}; P2 → P3; P3 → {P4 ∥ P5}; P1 → P5; {P4, P5} → P6`

### Phases

| Phase | Worker | Profile | Model / effort | Outcome | Retries | Commit |
|---|---|---|---|---|---|---|
| P2 Waiver format and CLI checks | w1-phase-2 | deep | opus / default | done | 0 | 4338b0f |
| P1 Harden the agent runner | w2-phase-1 | standard | sonnet / default | done | 0 | dcb6692 |
| P3 Requirements gate in /sdd-impl-review | w3-phase-3 | deep | opus / default | done | 0 | 59ae1fa |
| P4 Unattended review, CI review and orchestration | w4-phase-4 | deep | opus / default | done | 0 | 08c4106 |
| P5 Agent scenarios for the gate | w5-phase-5 | deep | opus / default | done | 0 | ef0f527, 7f85ca3 |
| P6 Release and dogfood (items 1–2) | w6-phase-6 | standard | sonnet / default | done (dogfood 6.4, 6.5 pending) | 0 | (this commit) |

SCOPE+ P5: skills/sdd-impl-review/SKILL.md, scripts/validate-structure.sh (calibration showed the headless control run ending with "Verdict: APPROVED" instead of the "► Overall:" line; user chose to tighten the skill: the final message must end with the exact verdict lines, plus a guard)
Note P5: live runs need Claude Code ≥ 2.1.302 (`--permission-prompts`); PATH had 2.1.218/2.1.234, so calibration used the desktop-bundled 2.1.345 via --claude (user's choice). Calibration: blocking pass (12 turns, $0.21, 38 s); control fail then, after the fix, pass (14 turns, $0.21, 24 s). Limits set to 30 turns, 300 s, $0.75 per run (user chose headroom over strict 1.5×).
Live P5: review-blocks-missed-must-have 10/10 ($2.11), review-passes-built-requirements 3/3 ($0.65), Claude Code 2.1.345 (user-approved). Manual 3.4 (hand-run with waive in triage) still open for a person.
