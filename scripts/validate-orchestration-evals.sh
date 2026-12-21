#!/usr/bin/env bash
# Deterministic reference cases for the orchestration state transitions, each
# tied to the contract clause it encodes.
#
# A case passes only when BOTH hold:
#   1. the reference function below returns the expected decision, and
#   2. every clause listed with the case still appears, word for word, in the
#      skill contract it names.
# Removing or rewording a covered rule therefore fails here. When that happens,
# re-check the function and expected value against the new rule, then update the
# clause; never just paste the new wording in.
#
# What this does NOT prove: that an agent following the skills makes these
# decisions, or that a contradicting rule was not added elsewhere. The functions
# are a hand-written model of the prose. Agent behaviour is described by the
# prompt fixtures in skills/sdd-project-run/references/eval-cases.md. Cases with
# a scenario under fixtures/scenarios/ can be run against a real agent, on demand,
# with npm run eval:agents.

set -u
cd "$(dirname "$0")/.." || exit 1

STATE=skills/sdd-project-run/references/project-state.md
PROJECT_RUN=skills/sdd-project-run/SKILL.md
FRESHNESS=skills/sdd-run/references/verification-freshness.md
PROFILES=skills/sdd-run/references/execution-profiles.md
REVIEW_REF=skills/sdd-impl-review-ci/references/impl-review-instructions.md
RUN_RESULT=skills/sdd-run/references/run-result-contract.md
CHANGE_STATE=skills/sdd-run/references/change-state.md

fail=0
# check <id> <expected> <actual> <contract file> <clause> [<clause>...]
check() {
  local id="$1" expected="$2" actual="$3" contract="${4:-}" clause bad=0
  if [[ "$actual" != "$expected" ]]; then
    echo "FAIL: $id expected '$expected', got '$actual'"; bad=1
  fi
  if [[ $# -lt 5 ]]; then
    echo "FAIL: $id names no contract clause"; bad=1
  else
    shift 4
    for clause in "$@"; do
      if [[ -z "$clause" ]] || ! grep -qF -- "$clause" "$contract"; then
        echo "FAIL: $id rule changed or missing in $contract: '$clause'"; bad=1
      fi
    done
  fi
  if [[ $bad -eq 0 ]]; then echo "  ok: $id -> $actual"; else fail=1; fi
}

derive_change_state() {
  local automated_complete="$1" status="$2" snapshot="$3" verdict="$4" pending="$5" mr="$6"
  if [[ "$automated_complete" != yes ]]; then echo in-progress; return; fi
  if [[ "$status" != impl_reviewed || "$snapshot" != current ]]; then echo in-progress; return; fi
  if [[ "$verdict" == REJECTED || ( "$verdict" == NEEDS_ATTENTION && "$pending" == yes ) ]]; then
    echo needs-triage; return
  fi
  if [[ "$mr" == open ]]; then echo awaiting-merge; else echo awaiting-closeout; fi
}

# change-state.md's States table, top-down. Inputs: readable, plan.md present,
# Progress usable (valid), an Automated step pending, any step done, a Manual step
# pending, the snapshot (current|stale|absent) and its evidence (positive|negative).
change_state() {
  local readable="$1" plan="$2" progress="$3" automated_pending="$4" any_done="$5" manual_pending="$6" snapshot="$7" evidence="$8"
  if [[ "$readable" != yes ]]; then echo unreadable; return; fi
  if [[ "$plan" != yes ]]; then echo unplanned; return; fi
  if [[ "$progress" != valid ]]; then echo plan-invalid; return; fi
  if [[ "$automated_pending" == yes ]]; then
    if [[ "$any_done" == yes ]]; then echo in-progress; else echo ready; fi
    return
  fi
  if [[ "$snapshot" == current ]]; then
    if [[ "$evidence" == negative ]]; then echo needs-triage; else echo verified; fi
    return
  fi
  if [[ "$manual_pending" == yes ]]; then echo manual-pending; return; fi
  echo needs-verification
}

# cs_check <id> <expected> <model result> <sample> <change path> <clause>...
# Like check, and the sample's hand-written expected-status.tsv must give the same
# state for that change, so the model, the contract and the CLI's samples agree.
cs_check() {
  local id="$1" expected="$2" actual="$3" sample="$4" change="$5" from_sample
  shift 5
  from_sample=$(awk -F '\t' -v path="$change" '$1 == path { print $2 }' "fixtures/status/$sample/expected-status.tsv" 2>/dev/null)
  if [[ "$from_sample" != "$expected" ]]; then
    actual="$actual (fixtures/status/$sample $change: ${from_sample:-missing})"
  fi
  check "$id" "$expected" "$actual" "$CHANGE_STATE" "$@"
}

primary_event() {
  local outcome="$1" stop="$2" verification="$3"
  if [[ "$verification" == REJECTED ]]; then echo CHANGE_REJECTED
  elif [[ "$outcome" == completed && "$verification" == NEEDS_ATTENTION ]]; then echo CHANGE_NEEDS_ATTENTION
  elif [[ "$outcome" == completed ]]; then echo CHANGE_COMPLETED
  elif [[ "$stop" == gate-failure ]]; then echo CHANGE_STOPPED
  elif [[ "$stop" == structural-mismatch ]]; then echo SPEC_MISMATCH
  elif [[ "$stop" == missing-prep || "$stop" == human-decision ]]; then echo HUMAN_DECISION_REQUIRED
  else echo ENVIRONMENT
  fi
}

profile_for() {
  local signal="$1"
  case "$signal" in
    auth|permissions|secrets|irreversible) echo critical ;;
    schema|migration|cross-module|research) echo deep ;;
    bounded-feature) echo standard ;;
    mechanical) echo light ;;
    *) echo standard ;;
  esac
}

carrier_for() {
  local model_override="$1" interaction="$2" profile_diff="$3"
  if [[ "$model_override" == yes && "$interaction" == supported && "$profile_diff" == yes ]]; then
    echo profiled-executor
  else
    echo inline-advisory
  fi
}

effort_resolution() {
  local effort_override="$1" requested="$2"
  if [[ "$effort_override" == yes ]]; then echo "$requested"; else echo host-default; fi
}

archive_gate() {
  local integrated="$1" clean="$2" target="$3" synced="$4"
  if [[ "$integrated" == yes && "$clean" == yes && "$target" == yes && "$synced" == yes ]]; then
    echo archive
  else
    echo stop
  fi
}

review_floor() {
  local parent="$1" strongest="$2"
  local p=0 s=0
  case "$parent" in light) p=1;; standard) p=2;; deep) p=3;; critical) p=4;; esac
  case "$strongest" in light) s=1;; standard) s=2;; deep) s=3;; critical) s=4;; esac
  if (( p >= s )); then echo "$parent"; else echo "$strongest"; fi
}

retry_profile() {
  local current="$1" stronger_helps="$2" critical_signal="$3"
  if [[ "$stronger_helps" != yes ]]; then echo "$current"; return; fi
  case "$current" in
    light) echo standard ;;
    standard) echo deep ;;
    deep) [[ "$critical_signal" == yes ]] && echo critical || echo deep ;;
    *) echo critical ;;
  esac
}

source_is_current() {
  local selected="$1" evidence="$2" fingerprint="$3"
  [[ "$selected" == "$evidence" && "$fingerprint" == match ]] && echo current || echo stale
}

# Requirements dimension for one listed requirement (impl-review-instructions.md, dimension 4).
# listed: yes when the gate applies; verdict: BUILT|PARTIAL|MISSING|NOT_VERIFIED;
# priority: must|nice; record: none|waived|checked.
requirements_grade() {
  local listed="$1" verdict="$2" priority="$3" record="$4" covered=no
  if [[ "$listed" != yes ]]; then echo NOT_CHECKED; return; fi
  if [[ "$verdict" == BUILT ]]; then echo PASS; return; fi
  if [[ "$record" == waived ]]; then covered=yes
  elif [[ "$record" == checked && "$verdict" == NOT_VERIFIED ]]; then covered=yes
  fi
  if [[ "$priority" == must && "$covered" == no ]]; then echo FAIL; else echo WARNING; fi
}

# Overall verdict once the Requirements grade is known; <others> is the verdict
# the other seven dimensions give on their own.
overall_with_requirements() {
  local requirements="$1" others="$2"
  if [[ "$requirements" == FAIL ]]; then echo REJECTED; else echo "$others"; fi
}

impact_is_resolved() {
  local change="$1" run="$2" impact="$3" ack_change="$4" ack_run="$5" ack_impact="$6"
  [[ "$change" == "$ack_change" && "$run" == "$ack_run" && "$impact" == "$ack_impact" ]] \
    && echo resolved || echo unresolved
}

echo "orchestration evals (reference model + contract clauses; no agent is run)"

# --- verification freshness and change state -----------------------------
check VF-pending in-progress "$(derive_change_state no impl_reviewed current APPROVED no none)" "$STATE" \
  '**First require every Automated Progress row complete**; if any is pending, state is **in-progress**'
check VF-stale-review in-progress "$(derive_change_state yes implemented stale APPROVED no none)" "$STATE" \
  'Current evidence requires: all Automated rows complete; status `impl_reviewed`;' \
  '**in-progress** = absent/stale/ambiguous snapshot'
check VF-current-approved awaiting-closeout "$(derive_change_state yes impl_reviewed current APPROVED no none)" "$STATE" \
  '**awaiting-closeout** = current positive snapshot' \
  '- **positive** — `APPROVED`,'
check VF-current-rejected needs-triage "$(derive_change_state yes impl_reviewed current REJECTED yes none)" "$STATE" \
  '**needs-triage** = current REJECTED, or NEEDS ATTENTION with pending decisions'
check VF-source-exact current "$(source_is_current factory-log:run-2 factory-log:run-2 match)" "$FRESHNESS" \
  '`verified_source` selects exactly one evidence record'
check VF-old-file-cannot-win stale "$(source_is_current factory-log:run-2 review:reviews/impl-review.md match)" "$FRESHNESS" \
  'readers never choose between an old review file and a newer factory log by precedence or mtime'
check VF-fingerprint-mismatch stale "$(source_is_current factory-log:run-2 factory-log:run-2 mismatch)" "$FRESHNESS" \
  'A mismatch, missing selected source, verdict mismatch, missing snapshot field, pending Automated row, or dirty verification-scope path means **stale**'
check MR-open-awaiting awaiting-merge "$(derive_change_state yes impl_reviewed current APPROVED no open)" "$STATE" \
  '**awaiting-merge** = latest closeout event is `MR_HANDOFF_REQUESTED` without later `INTEGRATION_CONFIRMED`, or live MR is open'

# --- outcome and impact axes ---------------------------------------------
check IM-completed CHANGE_COMPLETED "$(primary_event completed none APPROVED)" "$STATE" \
  '| **CHANGE_COMPLETED** | `Outcome: completed` + `Verification: APPROVED`,'
check IM-completed-impact-primary-unchanged CHANGE_COMPLETED "$(primary_event completed none APPROVED)" "$STATE" \
  '`ROADMAP_IMPACT` is deliberately not a primary event because impact and outcome are not mutually exclusive'
check IM-structural SPEC_MISMATCH "$(primary_event stopped structural-mismatch none)" "$STATE" \
  '| **SPEC_MISMATCH** | `stopped` + `structural-mismatch` |'
check IM-exact-ack resolved "$(impact_is_resolved A 2 roadmap A 2 roadmap)" "$STATE" \
  'An impact is resolved only when a later project-log line explicitly names the same `<change-id>`, factory `Run <K>`, impact value(s), and re-evaluation decision'
check IM-old-run-ack unresolved "$(impact_is_resolved A 2 roadmap A 1 roadmap)" "$STATE" \
  'an acknowledgement for an earlier run cannot clear a later impact from the same change'
check IM-other-change-ack unresolved "$(impact_is_resolved A 2 roadmap B 2 roadmap)" "$STATE" \
  'an acknowledgement for change B cannot clear change A'

# --- requirement gate (RQ-01..RQ-05 in eval-cases.md) ---------------------
check RQ-missed-must-have-rejected CHANGE_REJECTED \
  "$(primary_event completed none "$(overall_with_requirements "$(requirements_grade yes MISSING must none)" APPROVED)")" "$STATE" \
  '| **CHANGE_REJECTED** | `Verification: REJECTED` (this row keys on the verdict alone, whatever the `Outcome` field says)' \
  'The event is still **CHANGE_REJECTED** — no new event, no new verdict.' \
  'Unattended: STOP and name every ID with its line.'
check RQ-missed-must-have-grade REJECTED \
  "$(overall_with_requirements "$(requirements_grade yes MISSING must none)" APPROVED)" "$REVIEW_REF" \
  'FAIL on any missed must-have (a must-have that is MISSING, PARTIAL or NOT VERIFIED with no covering record)' \
  'Any Requirements FAIL makes the overall verdict REJECTED, whatever the other dimensions say.'
check RQ-unverified-must-have-human-action REJECTED \
  "$(overall_with_requirements "$(requirements_grade yes NOT_VERIFIED must none)" APPROVED)" "$RUN_RESULT" \
  '`<ID>: build it, or have a person waive it with a reason (change.md ## Waivers)`'
check RQ-waived-must-have-not-fail WARNING "$(requirements_grade yes MISSING must waived)" "$REVIEW_REF" \
  'a `waived` record covers MISSING, PARTIAL and NOT VERIFIED;' \
  'WARNING when the only gaps are nice-to-haves or covered must-haves.'
check RQ-checked-does-not-cover-missing FAIL "$(requirements_grade yes MISSING must checked)" "$REVIEW_REF" \
  'a `checked` record covers only NOT VERIFIED. Against MISSING or PARTIAL it covers nothing'
check RQ-untraced-not-checked NOT_CHECKED "$(requirements_grade no MISSING must none)" "$REVIEW_REF" \
  'Such a change is never blocked by this dimension' \
  '`NOT CHECKED` counts as neither: it never blocks and never lowers the verdict.'
# RQ-05: a person's waiver written in triage sets status implemented, so a resumed run
# finds the snapshot stale and reviews again; that review reads the record from change.md.
check RQ-05-waiver-write-makes-review-stale in-progress \
  "$(derive_change_state yes implemented stale REJECTED no none)" "$FRESHNESS" \
  'A `## Waivers` record in `change.md` does the same' \
  'so the status, not the fingerprint, makes the earlier review stale, and the next full review counts the record.'
check RQ-05-resumed-review-counts-waiver APPROVED \
  "$(overall_with_requirements "$(requirements_grade yes MISSING must waived)" APPROVED)" skills/sdd-run/SKILL.md \
  '**Waivers survive resume because they live in `change.md`.**' \
  'every Step 8 review, in this run or a resumed one, reads `## Waivers` afresh'

# --- resource-aware routing ----------------------------------------------
check RP-mechanical light "$(profile_for mechanical)" "$PROFILES" \
  '**Light must be evidenced**: isolated/mechanical, exact pattern, small write scope, no API/schema/security/architecture consequence -> `light`'
check RP-migration deep "$(profile_for migration)" "$PROFILES" \
  '**Deep complexity wins next**: architecture or schema changes, migrations, multiple subsystems, novel integration, plan uncertainty, research, cross-cutting behavior, or broad blast radius -> at least `deep`'
check RP-auth critical "$(profile_for auth)" "$PROFILES" \
  '**Critical risk wins**: security/auth/permissions, destructive or irreversible data work, secrets, public compatibility guarantees, or a failure whose blast radius crosses trust boundaries -> `critical`'
check RP-direct-light-carrier profiled-executor "$(carrier_for yes supported yes)" "$PROFILES" \
  'when host model override is available and materially differs, dispatch a single profiled executor even for `single-agent`/single-phase work'
check RP-no-model inline-advisory "$(carrier_for no supported yes)" "$PROFILES" \
  'Otherwise record inherited/inline advisory honestly'
check RP-model-only-effort host-default "$(effort_resolution no low)" "$PROFILES" \
  'Does dispatch accept reasoning effort?' 'if not, record the host default'
check RP-effort-override low "$(effort_resolution yes low)" "$PROFILES" \
  'Does dispatch accept reasoning effort? If yes, pass `low` / `medium` / `high`'
check RP-critical-review-floor critical "$(review_floor critical light)" "$PROFILES" \
  "the final verification profile is at least the project profile's verification strength" \
  'any `critical` signal -> `critical`/heightened review'
check RP-deterministic-retry-same light "$(retry_profile light no no)" "$PROFILES" \
  'deterministic failures with complete evidence may keep the same profile when more reasoning would not help'
check RP-evidence-escalation standard "$(retry_profile light yes no)" "$PROFILES" \
  '`light -> standard` and `standard -> deep` when a gate failure'
check RP-deep-no-critical deep "$(retry_profile deep yes no)" "$PROFILES" \
  '`deep -> critical` only when a critical-risk signal was discovered'

# --- archive closeout gate -----------------------------------------------
check MR-synced-archive archive "$(archive_gate yes yes yes yes)" "$PROJECT_RUN" \
  'require integration evidence, append `INTEGRATION_CONFIRMED`' \
  'Only on that synchronized target branch run `/sdd-archive`'
check MR-wrong-branch stop "$(archive_gate yes yes no yes)" "$PROJECT_RUN" \
  'checkout the MR target/integration branch' \
  'A dirty, diverged, wrong, or unverifiable target branch -> STOP'
check MR-dirty-target stop "$(archive_gate yes no yes yes)" "$PROJECT_RUN" \
  'then require: clean worktree/index' \
  'A dirty, diverged, wrong, or unverifiable target branch -> STOP'
check MR-unsynced-target stop "$(archive_gate yes yes yes no)" "$PROJECT_RUN" \
  'fetch and fast-forward it to `origin/<target>`' \
  'A dirty, diverged, wrong, or unverifiable target branch -> STOP'

# --- change state (CS-01..CS-15 in eval-cases.md; samples in fixtures/status/) ---
cs_check CS-01-unreadable unreadable "$(change_state no yes valid no no no absent none)" lifecycle changes/plan-unreadable \
  '| `unreadable` | `change.md` or `plan.md` exists but is not a readable UTF-8 regular file, or the selected record is a regular file that can'\''t be read or is not UTF-8 |'
cs_check CS-02-unplanned unplanned "$(change_state yes no none no no no absent none)" lifecycle changes/idea-new \
  '| `unplanned` | The change has no `plan.md` | `/sdd-plan <id>` |'
cs_check CS-03-plan-invalid plan-invalid "$(change_state yes yes invalid no no no absent none)" lifecycle changes/plan-broken \
  '| `plan-invalid` | `plan.md` has no `## Progress` or more than one, a malformed checkbox line in Progress, or no step |'
cs_check CS-04-ready ready "$(change_state yes yes valid yes no no absent none)" lifecycle changes/start-ready \
  '| `ready` | A pending Automated step, and no step of any kind is done |'
cs_check CS-05-in-progress in-progress "$(change_state yes yes valid yes yes no absent none)" lifecycle changes/mid-work \
  '| `in-progress` | A pending Automated step |'
cs_check CS-06-needs-triage needs-triage "$(change_state yes yes valid no yes no current negative)" lifecycle changes/triage-rejected \
  '| `needs-triage` | Verification is current and its evidence is negative |' \
  'negative: `REJECTED`'
cs_check CS-07-verified verified "$(change_state yes yes valid no yes no current positive)" lifecycle changes/done-approved \
  '| `verified` | Verification is current and its evidence is positive |' \
  'positive: `APPROVED`'
cs_check CS-08-manual-pending manual-pending "$(change_state yes yes valid no yes yes absent none)" lifecycle changes/manual-left \
  '| `manual-pending` | A pending Manual step |'
cs_check CS-09-needs-verification needs-verification "$(change_state yes yes valid no yes no absent none)" lifecycle changes/review-due \
  '| `needs-verification` | Every other change: every step done, and verification stale or absent |'
cs_check CS-10-verified-before-manual verified "$(change_state yes yes valid no yes yes current positive)" lifecycle changes/done-manual-open \
  '`needs-triage` and `verified` come before `manual-pending`'
cs_check CS-11-automated-pending-stale in-progress "$(change_state yes yes valid yes yes no stale positive)" lifecycle changes/mid-ahead-reviewed \
  '| `automated-pending` | Progress has a pending Automated step, or the change has no readable Progress |'
cs_check CS-12-old-plan-automated in-progress "$(change_state yes yes valid yes yes no absent none)" old-flat changes/old-work \
  'Every other step, including one under no `####` heading (plans written before the subsections existed), is an **Automated** step.'
cs_check CS-13-attention-untriaged needs-triage "$(change_state yes yes valid no yes no current negative)" lifecycle changes/triage-attention \
  '`NEEDS ATTENTION` from a review file with at least one `- **Decision**: PENDING` line'
cs_check CS-14-attention-triaged verified "$(change_state yes yes valid no yes no current positive)" lifecycle changes/done-attention-triaged \
  '`NEEDS ATTENTION` from a review file with no line `- **Decision**: PENDING`'
cs_check CS-15-status-not-reviewed needs-verification "$(change_state yes yes valid no yes no stale positive)" lifecycle changes/stale-status \
  '| `status-not-reviewed` | `status` is not `impl_reviewed` |'

if [[ $fail -eq 0 ]]; then
  echo "validate-orchestration-evals: ALL CASES PASSED"
else
  echo "validate-orchestration-evals: FAILURES ABOVE"
fi
exit $fail
