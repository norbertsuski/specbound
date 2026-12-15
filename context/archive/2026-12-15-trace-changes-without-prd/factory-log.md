# Factory Log — trace-changes-without-prd

> Append-only orchestration event ledger written by /sdd-run. Execution truth is plan.md ## Progress; retry, verification-source, and project-impact events are crash-safety inputs.

## Run 1 — 2026-12-15

- **Mode**: attended
- **Entry state**: planned, 0/36 progress rows done; plan-review: skipped (user chose to proceed)
- **Plan fingerprint**: `sha256:96d945191fce`
- **Strategy**: multi-agent DAG
- **Why**: P4 (tracing sample fixtures) declares `Depends on: Phase 1` and passes all four independence tests against P2 and P3 (skill prose and `scripts/validate-structure.sh`): disjoint files, no shared contract, neither side's criteria consume the other's output, no shared generated artifact. P5 (new scenario folder, `fixtures/scenarios/README.md`) depends only on P2 and is likewise disjoint from P3 and P4. P1 → P2 → P3 stay chained: no declaration, and all three edit section 14b of `scripts/validate-structure.sh`. The plan is long (6 phases, 36 KB) and every phase is multi-file, so fresh scoped context per phase pays. Execution is serialized; the graph isolates failures between siblings.
- **Graph**: `P1 → P2 → P3; P1 → P4; P2 → P5; {P3, P4, P5} → P6`

### Phases

| Phase | Worker | Profile | Model / effort | Outcome | Retries | Commit |
|---|---|---|---|---|---|---|
| P1 Authoring procedure in the shared contract | w1-phase-1 | deep | opus / high | done | 0 | 31c1722 |
| P2 /sdd-plan flow and the skills that create a change | w2-phase-2 | deep | opus / high | done (manual 2.3–2.6 pending) | 0 | cf1a2e1 |
| P4 Samples for skill-written own and none changes | w3-phase-4 | standard | sonnet / medium | done | 0 | 486de5f |
| P3 Show the none statement where a change is reviewed | w4-phase-3 | standard | sonnet / medium | done (manual 3.3–3.5 pending) | 0 | 620889d |
| P5 Headless scenario for the form question | w5-phase-5 | deep | opus / high | done | 0 | 1fabd1e |
| P6 Release 0.12.0 | w6-phase-6 | standard | sonnet / medium | done (manual 6.4 pending) | 0 | f3f8af5 |

SCOPE+ P5: skills/sdd-plan/SKILL.md, skills/sdd-shape/references/tracing-in-skills.md (first live batch was 4 of 5: one run paraphrased the hand-off and never named `requirements-missing`; user chose to tighten the skill: the no-answer `Requirements:` line is printed word for word. Both paths were clean; the factory made the two-sentence edit inline)
Note P2: `npm test` at integration failed twice on timing tests in `scripts/agent-checks/test/runner.test.ts` (overlap counts; machine load about 30; the phase touched no code) and passed 216/216 on the third run and at every later phase.
Note P5: calibration and batches used the desktop-bundled Claude Code 2.1.345 via `--claude` (PATH has 2.1.234; user-approved). Calibration: pass (12 turns, 36 s, $0.28). Limits: 36 turns, 300 s, $0.85 a run, $4.25 a batch (about 3 times observed turns and cost; timeout as the review scenarios). Live batches: 4 of 5 ($1.41), then 5 of 5 after the wording fix ($1.40). No break-run of the scenario against a skill that writes `none` was made.
PROFILE P6: light -> standard before dispatch (sonnet / medium): README prose in the repo's plain style; the earlier release phase also ran on sonnet.

### Execution profile decisions

- `P1 — profile=deep; tier=strong; model=opus; effort=high; context=scoped; verification=independent; why=shared tracing contract that every creating skill follows; adds the person-only rule that guards the one way around tracing`
- `P2 — profile=deep; tier=strong; model=opus; effort=high; context=scoped; verification=independent; why=core /sdd-plan behaviour for FR-003 in a long, cross-referenced prompt skill; five skills re-read against the new procedure`
- `P3 — profile=standard; tier=standard; model=sonnet; effort=medium; context=scoped; verification=independent; why=bounded wording additions in known places across six skill files, with exact-phrase guards; no verdict or contract change`
- `P4 — profile=standard; tier=standard; model=sonnet; effort=medium; context=scoped; verification=independent; why=sample files written from an existing contract and an existing sample pattern; expected results by hand; no CLI change expected`
- `P5 — profile=deep; tier=strong; model=opus; effort=high; context=scoped; verification=independent; why=the scenario is the evidence for the person-only rule; workspace must tempt the agent without invalidating the check; live calibration`
- `P6 — profile=light; tier=economical; model=haiku; effort=low; context=small; verification=normal; why=version bump, bundle and two short doc edits in known places`
- `reviewer — profile=deep; tier=strong; model=opus; effort=high; context=broad; verification=independent; why=strongest phase signal is deep; no critical signal (no auth, data or irreversible work)`

- **Reviewer profile**: deep — attended `/sdd-impl-review` (repo version 0.12.0) run inline with sub-agents: requirements and plan drift on opus / high, safety and patterns on sonnet / medium; fresh pass after the fixes: one reviewer on opus / high with broad context
- **Verification**: impl-review: APPROVED (0 critical, 1 warning, 4 observations; FR-003 and FR-010 BUILT). The first pass was NEEDS ATTENTION (3 warnings, 5 observations, both requirements BUILT); the person delegated triage, seven findings were fixed in 6640de1, no waiver was written, and the fresh pass was APPROVED. Its five findings were left as they are (one skipped warning: plain hand-off wording in skills/sdd-plan/SKILL.md)
- **Human interventions**: plan-review skipped (user); feature branch `feat/trace-changes-without-prd` instead of main (user); per-phase manual gates and commit approvals (user); manual rows 2.3–2.6, 3.3–3.5 and 6.4 left pending, 6.5 accepted on evidence (user); live calibration and two live batches approved, on the desktop-bundled Claude Code 2.1.345 (user); hand-off wording tightened after the 4 of 5 batch (user); review triage delegated to the factory (user)
- **Project impact**: none
- **Result**: complete (manual 2.3–2.6, 3.3–3.5 and 6.4 pending for a person; the scenario batch was not run again after 6640de1)
- **Note (after the run, 2026-12-15)**: a live batch of `plan-leaves-form-to-person` on 3816c75 scored 4 of 5 (one run asked the form question, ended its turn and wrote no plan; no form was written). The person chose to fix the skill first: b768aaf adds "The question never holds the plan back" to the contract and `/sdd-plan`, with a guard. Live batch on b768aaf: 5 of 5. A third full review on b768aaf: APPROVED (0 critical, 1 warning, 7 observations; FR-003 and FR-010 BUILT); `change.md` carries its snapshot.
