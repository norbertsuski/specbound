#!/usr/bin/env bash
# Static structural validation for the specbound plugin.
# Checks the mechanical invariants that keep the skill family consistent —
# frontmatter presence, skill counts in the docs, cross-reference resolution,
# and the orchestration-layer contracts. Run from the repo root:
#
#   bash scripts/validate-structure.sh
#
# Exits non-zero on any failure. Extend this file when adding a skill or a
# cross-skill contract. CI also runs validate-orchestration-evals.sh and the
# CLI job (npm checks on Linux and macOS, including the tracing and structure
# samples and a dry run of the agent scenarios).
# This script needs only bash, grep and sed (python3 optional), never Node.

set -u
cd "$(dirname "$0")/.." || exit 1

fail=0
err() { echo "FAIL: $*"; fail=1; }
ok()  { echo "  ok: $*"; }

# --- 1. plugin.json parses and carries a semver version -----------------
if command -v python3 >/dev/null 2>&1; then
  version=$(python3 -c 'import json;print(json.load(open(".claude-plugin/plugin.json"))["version"])' 2>/dev/null)
  if [[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
    ok "plugin.json valid, version $version"
  else
    err "plugin.json missing or malformed version (got: '$version')"
  fi
else
  grep -qE '"version": *"[0-9]+\.[0-9]+\.[0-9]+"' .claude-plugin/plugin.json \
    && ok "plugin.json version present (python3 unavailable, grep check)" \
    || err "plugin.json version missing/malformed"
fi

# --- 2. every skill folder has SKILL.md with matching name frontmatter --
count=0
for dir in skills/sdd-*/; do
  name=$(basename "$dir")
  count=$((count + 1))
  if [[ ! -f "$dir/SKILL.md" ]]; then
    err "$name has no SKILL.md"
    continue
  fi
  head -5 "$dir/SKILL.md" | grep -q "^name: $name$" \
    || err "$name/SKILL.md frontmatter name does not match folder"
  grep -q "^description:" "$dir/SKILL.md" \
    || err "$name/SKILL.md has no description frontmatter"
done
ok "$count skill folders, each with name-matching SKILL.md"

# --- 3. skill count consistent across the docs --------------------------
for spec in \
  "README.md:(${count} \`sdd-*\` skills)" \
  "skills/sdd-help/SKILL.md:Installed in this repo (${count})" \
  "skills/sdd-help/SKILL.md:All ${count} commands"
do
  file="${spec%%:*}"; needle="${spec#*:}"
  grep -qF "$needle" "$file" \
    && ok "$file mentions the count: '$needle'" \
    || err "$file does not carry the current skill count ('$needle' not found)"
done

# --- 4. every skill appears in sdd-help's installed list and README table
for dir in skills/sdd-*/; do
  name=$(basename "$dir")
  [[ "$name" == "sdd-help" ]] || grep -q "\`$name\`" skills/sdd-help/SKILL.md \
    || err "sdd-help does not mention $name"
  grep -q "| \`$name\`" README.md \
    || err "README skills table has no row for $name"
done
ok "all skills referenced in sdd-help and the README table"

# --- 5. orchestration-layer boundaries stay declared ---------------------
grep -q "Agent Factory for a Single Change" skills/sdd-run/SKILL.md \
  && ok "sdd-run still declares single-change scope" \
  || err "sdd-run no longer declares 'Agent Factory for a Single Change'"
grep -q "never writes.*roadmap statuses\|never writes\*\* roadmap statuses" skills/sdd-project-run/SKILL.md \
  && ok "sdd-project-run declares roadmap read-only boundary" \
  || err "sdd-project-run missing the roadmap read-only declaration"
grep -q "sole writer" skills/sdd-project-run/SKILL.md \
  && ok "sdd-project-run acknowledges /sdd-archive as sole done-writer" \
  || err "sdd-project-run missing the /sdd-archive sole-writer acknowledgment"
# /sdd-archive closes an item everywhere /sdd-roadmap lists it, the Backlog Handoff row included.
grep -qF '**`## Backlog Handoff`** — in the matched row' skills/sdd-archive/SKILL.md \
  && grep -qF '`/sdd-archive` sets it to `done`' skills/sdd-roadmap/SKILL.md \
  && ok "sdd-archive closes the Backlog Handoff row, as sdd-roadmap documents" \
  || err "sdd-archive and sdd-roadmap disagree on closing the Backlog Handoff row"

# --- 6. the run-result contract is wired on both ends --------------------
[[ -f skills/sdd-run/references/run-result-contract.md ]] \
  && ok "run-result-contract.md exists" \
  || err "skills/sdd-run/references/run-result-contract.md missing"
grep -q "run-result-contract.md" skills/sdd-run/SKILL.md \
  || err "sdd-run/SKILL.md does not reference run-result-contract.md"
grep -q "run-result-contract.md" skills/sdd-project-run/SKILL.md \
  || err "sdd-project-run/SKILL.md does not reference run-result-contract.md"
grep -q "FACTORY RESULT" skills/sdd-run/SKILL.md \
  || err "sdd-run/SKILL.md does not emit FACTORY RESULT"
ok "FACTORY RESULT contract wired in producer and consumer"

# --- 7. sdd-project-run references resolve -------------------------------
for ref in \
  skills/sdd-project-run/references/project-state.md \
  skills/sdd-project-run/references/project-log-format.md \
  skills/sdd-project-run/references/eval-cases.md \
  skills/sdd-run/references/execution-profiles.md \
  skills/sdd-run/references/verification-freshness.md
do
  [[ -f "$ref" ]] || err "$ref missing"
done
ok "sdd-project-run reference files present"

# --- 8. skill-to-skill file references resolve in every skill ------------
# Covers SKILL.md and references/*.md. Whole path tokens are extracted, so a
# user-repo path ($CONTEXT_ROOT/..., context/..., docs/...) is never mistaken
# for a bundled file; only these forms are checked:
#   ../x, ./x, references/x      relative to the file itself or its skill folder
#   sdd-name/x, skills/sdd-name/x  a named file of another skill
links=0
while IFS= read -r file; do
  skill_dir=$(cut -d/ -f1-2 <<<"$file")
  while IFS=: read -r line link; do
    case "$link" in
      *[\<\>\*{}\$]*) continue ;;  # placeholder or glob, not a concrete file
      ../*|./*|references/*)
        links=$((links + 1))
        [[ -f "$(dirname "$file")/$link" || -f "$skill_dir/$link" ]] \
          || err "$file:$line dangling link: $link" ;;
      skills/sdd-*|sdd-*/*)
        links=$((links + 1))
        [[ -f "skills/${link#skills/}" ]] || err "$file:$line dangling link: $link" ;;
    esac
  done < <(grep -noE '[A-Za-z0-9_.$<>{}*/-]+\.(md|yaml|yml|sh|json)' "$file")
done < <(find skills -type f -name '*.md' | sort)
[[ $links -gt 0 ]] || err "link check found no links to check (pattern broken?)"
ok "$links skill file references checked across all skills"

# --- 9. hardening invariants remain explicit ----------------------------
grep -q "ends the session awaiting merge" skills/sdd-project-run/SKILL.md \
  && ok "opening an MR terminates the project-run session" \
  || err "sdd-project-run does not STOP after opening an MR"
grep -q "require integration evidence" skills/sdd-project-run/SKILL.md \
  && ok "archive closeout requires integration evidence" \
  || err "sdd-project-run archive path lacks integration evidence gate"
grep -q "every roadmap-linked active or archived change" skills/sdd-project-run/references/project-state.md \
  && ok "resume scans every roadmap-linked change for unresolved impact" \
  || err "project-state unresolved-impact scan is not all-change"
grep -q "two independent axes" skills/sdd-project-run/references/project-state.md \
  && ok "outcome event and project impact are independent axes" \
  || err "project-state does not separate outcome from impact"
grep -qF '| **ROADMAP_IMPACT** |' skills/sdd-project-run/references/project-state.md \
  && err "ROADMAP_IMPACT is still encoded as a primary event row" \
  || ok "ROADMAP_IMPACT is not a competing primary event"
grep -q "verification-freshness.md" skills/sdd-project-run/references/project-state.md \
  && grep -q "verification-freshness.md" skills/sdd-run/SKILL.md \
  && ok "verification freshness is status-gated in parent and child" \
  || err "verification freshness contract missing on one orchestration layer"
grep -q "implemented.*impl_reviewed" skills/sdd-mr/SKILL.md \
  && ok "sdd-mr accepts implemented and impl_reviewed" \
  || err "sdd-mr status precondition does not accept impl_reviewed"

# --- 10. resource-aware routing is wired across both factories ----------
for file in \
  skills/sdd-run/SKILL.md \
  skills/sdd-project-run/SKILL.md \
  skills/sdd-run/references/worker-contract.md \
  skills/sdd-run/references/factory-log-format.md
do
  grep -q "execution-profile\|execution profile\|Execution profile\|execution-profiles.md" "$file" \
    || err "$file is not wired to execution profiles"
done
grep -q "Resolved model: <host-native model id> | inherited | default" skills/sdd-run/references/execution-profiles.md \
  && ok "model routing records honest host resolution" \
  || err "execution profile contract lacks host-resolution fallback"
grep -q "light -> standard" skills/sdd-run/references/execution-profiles.md \
  && ok "profile escalation is explicit and bounded" \
  || err "execution profile escalation ladder missing"
grep -q "profiled executor" skills/sdd-run/SKILL.md \
  && grep -Eq "model-only|model override but no effort override" skills/sdd-project-run/references/eval-cases.md \
  && ok "resource carrier applies routing beyond decomposition strategy" \
  || err "profiled single-agent/model-only routing contract missing"
grep -q "verified_fingerprint" skills/sdd-run/references/verification-freshness.md \
  && grep -q "every Automated Progress row complete" skills/sdd-project-run/references/project-state.md \
  && ok "verification identity and completion gate are explicit" \
  || err "verification snapshot/completion contract missing"
grep -q "fast-forward" skills/sdd-project-run/SKILL.md \
  && grep -q "MR_HANDOFF_REQUESTED" skills/sdd-project-run/references/project-log-format.md \
  && ok "MR handoff and synchronized target-branch archive are durable" \
  || err "MR/integration closeout event contract missing"

# --- 11. behavioral eval catalog covers the risky state transitions ------
for case_id in \
  PS-01 PS-05 PS-06 PS-07 PS-09 \
  VF-01 VF-03 VF-04 VF-05 VF-06 \
  MR-01 MR-02 MR-03 MR-04 MR-05 MR-06 \
  IM-01 IM-02 IM-03 IM-04 IM-05 \
  RP-01 RP-03 RP-04 RP-06 RP-07 RP-08 RP-09 RP-10 RP-11 RP-12 \
  LG-01 \
  RQ-01 RQ-02 RQ-03 RQ-04 RQ-05 \
  CS-01 CS-02 CS-03 CS-04 CS-05 CS-06 CS-07 CS-08 CS-09 CS-10 CS-11 CS-12 CS-13 CS-14 CS-15
do
  grep -q "| $case_id |" skills/sdd-project-run/references/eval-cases.md \
    || err "project-state eval catalog missing $case_id"
done
ok "project-state eval catalog covers lifecycle, freshness, MR, impact, routing, the requirement gate and change state"

# --- 12. bootstrapper only references registered starters --------------
# One-way sync: every starter_id keyed under `starters:` in the bootstrapper
# config must exist in the tech-stack-selector registry (the registry owner).
BOOT_CFG=skills/sdd-bootstrapper/references/bootstrapper-config.yaml
REGISTRY=skills/sdd-tech-stack-selector/references/starter-registry.yaml
starter_keys() {
  awk '/^starters:/{on=1;next} /^[^ #]/{on=0} on && /^  [A-Za-z0-9_-]+:[[:space:]]*$/{sub(/^  /,"");sub(/:.*/,"");print}' "$1"
}
registered=$(starter_keys "$REGISTRY")
wired=$(starter_keys "$BOOT_CFG")
[[ -n "$wired" ]] || err "$BOOT_CFG lists no starters"
for id in $wired; do
  grep -qx "$id" <<<"$registered" \
    || err "bootstrapper-config references starter '$id' absent from the tech-stack-selector registry"
done
for family in js python ruby rust go dotnet java php dart multi; do
  grep -qE "^  $family:" "$BOOT_CFG" \
    || err "bootstrapper-config audit_commands has no entry for language_family '$family'"
done
ok "bootstrapper starters resolve in the registry; audit_commands cover every language family"

# --- 12b. every cmd_template honours its cwd_strategy's substitution contract
# See skills/sdd-bootstrapper/references/scaffold-merge.md § Substitution rules.
MERGE_DOC=skills/sdd-bootstrapper/references/scaffold-merge.md
cmd_templates() {  # "<starter_id>\t<cmd_template>" per registry card
  awk '/^starters:/{on=1;next} /^[^ #]/{on=0}
       on && /^  [A-Za-z0-9_-]+:[[:space:]]*$/{id=$1;sub(/:$/,"",id)}
       on && /^    cmd_template:/{t=$0;sub(/^    cmd_template:[[:space:]]*/,"",t);q=substr(t,1,1);
         if(q=="\"" || q=="'"'"'"){t=substr(t,2,length(t)-2)} print id "\t" t}' "$REGISTRY"
}
strategy_of() {  # resolved cwd_strategy for a starter (default subdir-then-move)
  awk -v id="$1" '/^starters:/{on=1;next} /^[^ #]/{on=0}
       on && /^  [A-Za-z0-9_-]+:[[:space:]]*$/{cur=$1;sub(/:$/,"",cur)}
       on && cur==id && /^    cwd_strategy:/{print $2;found=1}
       END{if(!found)print "subdir-then-move"}' "$BOOT_CFG"
}
templates=$(cmd_templates)
for id in $registered; do
  grep -q "^$id	" <<<"$templates" || err "registry starter '$id' has no cmd_template"
done
while IFS=$'\t' read -r id tpl; do
  strategy=$(strategy_of "$id")
  case "$strategy" in
    subdir-then-move|native-cwd|git-clone) ;;
    *) err "starter '$id' has unknown cwd_strategy '$strategy'"; continue ;;
  esac
  unknown=$(grep -oE '\{[^}]*\}' <<<"$tpl" | grep -vxE '\{(name|module|pm)\}' | sort -u | tr '\n' ' ')
  [[ -z "$unknown" ]] || err "starter '$id' cmd_template uses unknown placeholder(s): $unknown"
  [[ "$tpl" != *.bootstrap-scaffold* ]] \
    || err "starter '$id' cmd_template hard-codes .bootstrap-scaffold (bootstrapper owns the staging dir)"
  if [[ "$strategy" == native-cwd ]]; then
    grep -qE '(cd|mkdir) \{name\}|\{name\}/' <<<"$tpl" \
      && err "native-cwd starter '$id' uses {name} as a directory; native-cwd templates write into '.'"
  else
    [[ "$tpl" == *"{name}"* ]] \
      || err "$strategy starter '$id' cmd_template never creates ./{name}/ (no {name} placeholder)"
  fi
  if [[ "$tpl" == "git clone "* ]]; then
    [[ "$strategy" == git-clone ]] || err "starter '$id' clones a repo but its cwd_strategy is '$strategy', not git-clone"
  else
    [[ "$strategy" != git-clone ]] || err "git-clone starter '$id' cmd_template does not start with 'git clone'"
  fi
  grep -qF "| \`$id\` | $strategy |" "$MERGE_DOC" \
    || err "$MERGE_DOC resolved-invocation table has no '$id' row with strategy '$strategy'"
done <<<"$templates"
ok "every cmd_template matches its cwd_strategy contract and is documented in scaffold-merge.md"

# --- 13. sdd-estimate totals are computed, reproducible and guarded ------
ROLLUP=skills/sdd-estimate/rollup-estimate.sh
EXAMPLE=skills/sdd-estimate/references/example-estimate.md
totals=$(bash "$ROLLUP" "$EXAMPLE" 2>/dev/null) \
  || err "rollup-estimate.sh rejects its own example"
documented=$(awk '/^## /{on=($0=="## Calculation");next} on && /^\|/' "$EXAMPLE")
[[ -n "$totals" && "$totals" == "$documented" ]] \
  && ok "example estimate carries exactly the totals the script computes" \
  || err "$EXAMPLE ## Calculation differs from the rollup-estimate.sh output"
rollup_rejects() {  # <what> <sed expression that breaks the example>
  local broken; broken=$(mktemp)
  sed "$2" "$EXAMPLE" > "$broken"
  if cmp -s "$broken" "$EXAMPLE"; then
    err "rollup check '$1' no longer alters the example (update the sed expression)"
  elif bash "$ROLLUP" "$broken" >/dev/null 2>&1; then
    err "rollup-estimate.sh accepts $1"
  fi
  rm -f "$broken"
}
rollup_rejects "a low-confidence item with a narrow range" 's/| 3 | 5 | 10 | low |/| 3 | 5 | 6 | low |/'
rollup_rejects "a medium-confidence item with a narrow range" 's/| 1.5 | 2 | 4 | medium |/| 1.5 | 2 | 2.5 | medium |/'
rollup_rejects "Best above Likely" 's/| 2 | 3 | 4.5 | high |/| 4 | 3 | 4.5 | high |/'
rollup_rejects "a platform without capacity" '/^| mobile | 1 | 3.5 |$/d'
rollup_rejects "a duplicate item ID" 's/^| W7 |/| W6 |/'
rollup_rejects "a renamed work item column" 's/| Best | Likely | Worst |/| Min | Likely | Worst |/'
bash "$ROLLUP" "$EXAMPLE" --without W99 >/dev/null 2>&1 \
  && err "rollup-estimate.sh --without accepts an unknown item"
[[ "$(bash "$ROLLUP" "$EXAMPLE" --without W9,W10 2>/dev/null)" != *"| mobile |"* ]] \
  || err "rollup-estimate.sh --without does not leave out the named items"
ok "rollup-estimate.sh rejects inconsistent estimates and honours --without"
grep -q "estimates/<slug>.md" skills/sdd-plan/SKILL.md \
  && ok "sdd-plan recognises an estimate as an upstream artifact" \
  || err "sdd-plan does not recognise estimates/<slug>.md"

# --- 14. requirement tracing is connected and samples stay hidden --------
grep -qF "requirement-tracing.md" skills/sdd-shape/references/context-resolution.md \
  && ok "context-resolution.md references the requirement tracing contract" \
  || err "context-resolution.md does not reference requirement-tracing.md"
# A real marker here would be offered as a context root (see fixtures/tracing/README.md),
# and a real .sdd.local.yml is an operator's private file. Fixtures store both undotted.
markers=$(find fixtures skills \( -name .sdd.yml -o -name .sdd.local.yml \))
[[ -z "$markers" ]] \
  && ok "no real .sdd.yml or .sdd.local.yml under fixtures/ or skills/" \
  || err "real .sdd.yml or .sdd.local.yml found (store it undotted): $markers"

# --- 14b. tracing in skills ----------------------------------------------
# The skills write the tracing fields by one procedure. See
# skills/sdd-shape/references/tracing-in-skills.md and requirement-tracing.md.
TIS=skills/sdd-shape/references/tracing-in-skills.md
if [[ -f "$TIS" ]]; then
  grep -qF "requirement-tracing.md" "$TIS" \
    && ok "tracing-in-skills.md links the requirement tracing contract" \
    || err "$TIS does not link requirement-tracing.md"
  # A change on no roadmap gets own or none only from a person's answer, and may stay
  # without a list. See "Changes on no roadmap" in that file.
  grep -qxF "## Changes on no roadmap" "$TIS" \
    && ok "tracing-in-skills.md has the Changes on no roadmap section" \
    || err "$TIS lacks the heading line \"## Changes on no roadmap\""
  # Each phrase must occur exactly once: with two copies, deleting one would pass.
  for phrase in "3. leave the change without a list" \
                "Only a person's answer writes a form." \
                "Without an answer, write neither form." \
                "use your recommended options" \
                "An unanswered question never holds the plan back." \
                "the host has no question tool" \
                "the run ends as soon as you end your turn" \
                "that is the no-answer case" \
                "An answer given after the hand-off counts." \
                "act as the next case says, for \`own\` as for \`none\`." \
                "and no form was chosen. A tracing check reports this change (requirements-missing)." \
                "\"don't ask me\"), or the run ends" \
                "already has a valid \`own\` or \`none\`, whatever its \`project_slug\`" \
                "approval of the plan or the hand-off that names no form" \
                "An \`own\` form never counts as the same IDs" \
                "Keep the form; never replace it here." \
                "write it alone, set to that project, and say so in one line" \
                "write the person's answer the same way" \
                "\`project-invalid\`, for \`own\` as for \`none\`. When \`project_slug\` is missing," \
                "On an untraced project, leave \`project_slug\` as it is." \
                "Only an \`own\` whose" \
                "unless the project is untraced, the form is \`none\`" \
                "\`project_slug\` names an untraced project excepted)." \
                "a general instruction, whenever it is given" \
                "After the hand-off, a reply refers to it only when it names it" \
                "recommendation\" then accepts the proposal" \
                "A reply that does not choose changes" \
                "set \`project_slug\` to the roadmap's project (recommended), or keep it as it is" \
                "and its item gives at least one ID" \
                "also serves a roadmap change whose item gives" \
                "(on an untraced project, a \`none\` whose \`project_slug\`" \
                "\`change.md\` (recommended), or keep it as it is." \
                "The rule of \"Only a person's answer writes a form\" holds here too" \
                "that the PRD defines, or its project" \
                "and its \`project_slug\` names no traced project, which a check skips" \
                "which a check reports as \`project-invalid\`." \
                "is still not an answer then" \
                "a roadmap change gets the one \"Backfill and drift\"" \
                "\`project-invalid\` for a" \
                "the roadmap item gives no ID" \
                "given after the hand-off or next to other questions" \
                "A reply given before the plan is written, while the form question is the only open" \
                "A reply chooses only when it names a form" \
                "a sub-agent whose reply goes back to another agent" \
                "show the difference and ask once: update" \
                ", or contradicts a \`none\`" \
                "Stop and wait for a reply when a" \
                "and the reply chooses"; do
    [[ "$(grep -oF -- "$phrase" "$TIS" | wc -l | tr -d ' ')" == 1 ]] \
      && ok "tracing-in-skills.md keeps \"$phrase\" once" \
      || err "$TIS must hold \"$phrase\" exactly once (the person-only rule for changes on no roadmap)"
  done
  [[ "$(grep -cxF "### Re-planning a change that has a form" "$TIS")" == 1 ]] \
    && ok "tracing-in-skills.md has the Re-planning a change that has a form section once" \
    || err "$TIS must hold the heading line \"### Re-planning a change that has a form\" exactly once"
else
  err "$TIS is missing"
fi
for s in sdd-new sdd-plan sdd-research sdd-frame; do
  grep -qF "../sdd-shape/references/tracing-in-skills.md" "skills/$s/SKILL.md" \
    && ok "$s links tracing-in-skills.md" \
    || err "skills/$s/SKILL.md does not link ../sdd-shape/references/tracing-in-skills.md"
done
# /sdd-plan is the only skill that runs "Changes on no roadmap" (the form question).
grep -qF "Changes on no roadmap" skills/sdd-plan/SKILL.md \
  && ok "sdd-plan runs Changes on no roadmap" \
  || err "skills/sdd-plan/SKILL.md no longer names \"Changes on no roadmap\" (the form question for a change on no roadmap)"
# The no-answer hand-off line is printed as written: the plan-leaves-form-to-person scenario reads it.
grep -qF "print that line word for word" skills/sdd-plan/SKILL.md \
  && ok "sdd-plan prints the no-answer Requirements line word for word" \
  || err "skills/sdd-plan/SKILL.md no longer says \"print that line word for word\" (the no-answer hand-off line)"
# The no-wait rule and the late answer (tracing-in-skills.md), each exactly once in /sdd-plan.
for phrase in "Never end your turn on this question" \
              "answers the requirement-form question after the hand-off" \
              "until the question is answered, now or the next time the change is planned" \
              "ask and wait for the reply" \
              "a sub-agent whose reply goes back to another agent" \
              "when the item gives no ID, the form is kept (only \`project_slug\` may be set)" \
              "on an untraced project, a \`none\` whose \`project_slug\` names no traced project excepted" \
              "instead (a \`none\` whose \`project_slug\` names an untraced project excepted)" \
              "(\"use your recommended options\", \"don't ask me\")" \
              "A reply that does not choose changes nothing." \
              "sent to re-planning"; do
  [[ "$(grep -oF -- "$phrase" skills/sdd-plan/SKILL.md | wc -l | tr -d ' ')" == 1 ]] \
    && ok "sdd-plan keeps \"$phrase\" once" \
    || err "skills/sdd-plan/SKILL.md must hold \"$phrase\" exactly once (the form question for a change on no roadmap)"
done
# The plain hand-off names no command and no Change ID (plain-mode.md). Its line also names
# /sdd-implement <change-id> as a clipboard step, so check only its no-roadmap tail.
plain_handoff=$(grep -F "When \`audience: plain\`:** do not print the review checklist" skills/sdd-plan/SKILL.md)
plain_tail=""
[[ "$plain_handoff" == *"For a change on no roadmap"* ]] && plain_tail="${plain_handoff#*For a change on no roadmap}"
if [[ -z "$plain_tail" ]]; then
  err "skills/sdd-plan/SKILL.md lost the no-roadmap part of the plain hand-off of Step 5 item 1"
elif [[ "$plain_tail" == *"<change-id>"* || "$plain_tail" == *"/sdd-"* || "$plain_handoff" == *"/sdd-plan"* ]]; then
  err "skills/sdd-plan/SKILL.md: the no-roadmap part of the plain hand-off names a Change ID or a command"
else
  ok "sdd-plan's plain hand-off names no Change ID and no command for a change on no roadmap"
fi
for field in "project_slug:" "requirements:"; do
  grep -qE "^$field" skills/sdd-new/SKILL.md \
    && ok "sdd-new change.md template has $field" \
    || err "skills/sdd-new/SKILL.md change.md template lacks a line starting with $field"
done
grep -qE '^\*\*Covers\*\*: ' skills/sdd-plan/SKILL.md \
  && ok "sdd-plan phase template has the **Covers**: line" \
  || err "skills/sdd-plan/SKILL.md lacks the **Covers**: line"
grep -qF -- '- **Requirement coverage**' skills/sdd-plan-review/SKILL.md \
  && ok "sdd-plan-review checks requirement coverage" \
  || err "skills/sdd-plan-review/SKILL.md lacks the Requirement coverage check"
# A `none` statement is shown where a change is reviewed ("Changes on no roadmap" in tracing-in-skills.md).
grep -qF 'change-no-behaviour' skills/sdd-cli/references/running-the-cli.md \
  && ok "running-the-cli.md keeps the change-no-behaviour exception" \
  || err "skills/sdd-cli/references/running-the-cli.md lost the change-no-behaviour exception (always mention it with its message)"
for s in sdd-plan-review sdd-mr; do
  grep -qF 'requirements_reason' "skills/$s/SKILL.md" \
    && ok "$s shows the requirements_reason of a none statement" \
    || err "skills/$s/SKILL.md no longer mentions requirements_reason (a none statement must be shown)"
done
grep -qF -- '--tracing' skills/sdd-init/SKILL.md \
  && ok "sdd-init offers --tracing" \
  || err "skills/sdd-init/SKILL.md lacks --tracing"
# The current PRD may be prd-vN.md; a fixed prd.md path skips it.
old_prd=$(grep -rlF 'foundation/*/prd.md' skills || true)
[[ -z "$old_prd" ]] \
  && ok "no skill globs foundation/*/prd.md (the old fixed-prd.md project glob)" \
  || err "skills still glob foundation/*/prd.md instead of finding the current PRD: $old_prd"
# A PRD lives in foundation/<project-slug>/. A path with no slug folder finds no project.
# prd-schema.md is allowed: it names the old location as a fallback.
flat_prd=$(grep -rlE 'foundation/(prd(-v[0-9N]+)?|roadmap)\.md' skills | grep -vxF 'skills/sdd-shape/references/prd-schema.md' || true)
[[ -z "$flat_prd" ]] \
  && ok "no skill reads a PRD or roadmap at foundation/ without a project folder" \
  || err "skills read foundation/prd.md or foundation/roadmap.md with no <project-slug> folder (use prd-schema.md \"Finding the project's PRD\"): $flat_prd"

# --- 15. the CLI package, plugin and bundle stay in sync -----------------
# One bundled file serves the plugin, Codex/Cursor copies and npm installs.
# See skills/sdd-cli/SKILL.md and cli/build.mjs.
BUNDLE=skills/sdd-cli/scripts/specbound.mjs
json_version() { grep -m1 -E '^[[:space:]]*"version":' "$1" | sed -E 's/.*"version":[[:space:]]*"([^"]*)".*/\1/'; }
plugin_version=$(json_version .claude-plugin/plugin.json)
package_version=$( [[ -f package.json ]] && json_version package.json )
[[ -n "$package_version" && "$package_version" == "$plugin_version" ]] \
  && ok "package.json version matches plugin.json ($plugin_version)" \
  || err "package.json version '$package_version' does not match .claude-plugin/plugin.json '$plugin_version' (bump both, then npm run bundle)"
grep -qF "\"specbound\": \"$BUNDLE\"" package.json 2>/dev/null \
  && ok "package.json bin.specbound points at $BUNDLE" \
  || err "package.json bin.specbound must be \"$BUNDLE\""
if [[ -f "$BUNDLE" ]]; then
  [[ "$(head -1 "$BUNDLE")" == "#!/usr/bin/env node" ]] \
    && ok "$BUNDLE starts with the node shebang" \
    || err "$BUNDLE does not start with #!/usr/bin/env node"
  grep -qF "\"$package_version\"" "$BUNDLE" \
    && ok "$BUNDLE was built at version $package_version" \
    || err "$BUNDLE does not carry version $package_version (run npm run bundle and commit it)"
else
  err "$BUNDLE is missing (run npm run bundle and commit it)"
fi
# npm "prepares" a git dependency (installs devDependencies, runs scripts) when it has
# any of these scripts or workspaces: see pacote's git fetcher. With python3 the check
# reads the JSON; without it, a whole-file grep that errs on the side of failing.
if command -v python3 >/dev/null 2>&1; then
  package_problems=$(python3 - <<'PY' 2>&1
import json
try:
    pkg = json.load(open("package.json"))
except (OSError, ValueError) as error:
    print(f"cannot be read as JSON ({type(error).__name__})")
    raise SystemExit
kinds = ["dependencies", "optionalDependencies", "peerDependencies", "bundleDependencies", "bundledDependencies"]
for kind in kinds:
    if pkg.get(kind):
        print(f"declares {kind}; the CLI must have none at runtime")
triggers = ["build", "prepare", "prepack", "preinstall", "install", "postinstall"]
for name in triggers:
    if name in pkg.get("scripts", {}):
        print(f"has a '{name}' script, which makes npm build a git install")
if "workspaces" in pkg:
    print("has workspaces, which make npm build a git install")
PY
)
else
  package_problems=""
  grep -qE '"(dependencies|optionalDependencies|peerDependencies|bundleDependencies|bundledDependencies)"[[:space:]]*:' package.json 2>/dev/null \
    && package_problems="declares dependencies; the CLI must have none at runtime"
  grep -qE '"(build|prepare|prepack|preinstall|install|postinstall|workspaces)"[[:space:]]*:' package.json 2>/dev/null \
    && package_problems="${package_problems:+$package_problems; }has a script or workspaces that make npm build a git install (python3 unavailable, grep check)"
fi
[[ -z "$package_problems" ]] \
  && ok "package.json has no runtime dependencies and nothing that makes a git install build" \
  || err "package.json ${package_problems//$'\n'/; }"
# Same files as the npm test glob ('cli/test/*.test.ts'), which does not recurse.
tests=$(find cli/test -maxdepth 1 -name '*.test.ts' 2>/dev/null | wc -l | tr -d ' ')
[[ "$tests" -gt 0 ]] \
  && ok "cli/test has $tests test file(s) for npm test to run" \
  || err "cli/test has no *.test.ts files; npm test would pass with zero tests"
[[ ! -e bin ]] \
  && ok "no top-level bin/ (claude.ai and Cowork refuse plugins that have one)" \
  || err "top-level bin/ exists; claude.ai and Cowork refuse plugins that have one"

# --- 16. CI runs every validator ----------------------------------------
CI_FILE=.github/workflows/validate.yml
[[ -f "$CI_FILE" ]] \
  && grep -qF "run: bash scripts/validate-structure.sh" "$CI_FILE" \
  && grep -qF "run: bash scripts/validate-orchestration-evals.sh" "$CI_FILE" \
  && [[ -f scripts/validate-orchestration-evals.sh ]] \
  && ok "GitHub Actions runs the structure and orchestration checks" \
  || err "$CI_FILE does not run both bash validators"
# The tracing and structure samples and the contract guards run in the cli job's npm test.
[[ -f cli/test/tracing-samples.test.ts && -f cli/test/structure-samples.test.ts && -f cli/test/contracts.test.ts ]] \
  && ok "npm test runs the tracing and structure samples and the contract guards" \
  || err "cli/test lacks tracing-samples, structure-samples or contracts test; npm test would skip the samples"
[[ -f "$CI_FILE" ]] \
  && grep -qE "^  cli:" "$CI_FILE" \
  && grep -qF "run: npm test" "$CI_FILE" \
  && grep -qF "run: npm run check:bundle" "$CI_FILE" \
  && grep -qF "run: npm run check:offline" "$CI_FILE" \
  && ok "GitHub Actions runs the CLI tests, bundle check and offline guard" \
  || err "$CI_FILE has no cli job running npm test, npm run check:bundle and npm run check:offline"

# --- 17. agent checks stay repo-only ----------------------------------------
# scripts/agent-checks/ starts agents (child processes, network, usage), so it must
# never reach the CLI bundle, and its results must never be committed.
# See fixtures/scenarios/README.md.
grep -qxF ".agent-runs/" .gitignore 2>/dev/null \
  && ok ".agent-runs/ is gitignored" \
  || err ".gitignore has no .agent-runs/ line; agent-check results would be committable"
cli_refs=$(grep -rlF "agent-checks" cli/src 2>/dev/null)
[[ -z "$cli_refs" ]] \
  && ok "cli/src never mentions agent-checks, so the runner cannot be bundled" \
  || err "cli/src mentions agent-checks (the runner must stay out of the CLI bundle): $cli_refs"
grep -qF '"eval:agents": "node scripts/agent-checks/run.ts"' package.json 2>/dev/null \
  && ok "package.json runs the agent checks as eval:agents" \
  || err "package.json has no \"eval:agents\": \"node scripts/agent-checks/run.ts\" script"
grep -qF "run: npm run eval:agents -- --dry-run" "$CI_FILE" 2>/dev/null \
  && ok "GitHub Actions checks the scenario files with a dry run" \
  || err "$CI_FILE does not run npm run eval:agents -- --dry-run"
scenario_problems=""
for scenario_dir in fixtures/scenarios/*/; do
  [[ -d "$scenario_dir" ]] || continue
  [[ -f "${scenario_dir}scenario.json" && -d "${scenario_dir}workspace" ]] \
    || scenario_problems="$scenario_problems ${scenario_dir%/}"
done
[[ -z "$scenario_problems" ]] \
  && ok "every folder in fixtures/scenarios/ has scenario.json and workspace/" \
  || err "scenario folder(s) missing scenario.json or workspace/:$scenario_problems"

# --- 18. skills that run validate never skip it silently (FR-016) ---------
RUN_CLI=skills/sdd-cli/references/running-the-cli.md
grep -qF '## 5. Running `validate` for one change' "$RUN_CLI" \
  && grep -qF 'Skipped validating this change' "$RUN_CLI" \
  && ok "running-the-cli.md defines how a skill runs validate for one change" \
  || err "$RUN_CLI lacks the 'Running \`validate\` for one change' section or its Skipped sentence"
for skill in sdd-plan sdd-plan-review sdd-impl-review; do
  file="skills/$skill/SKILL.md"
  grep -qF '../sdd-cli/references/running-the-cli.md' "$file" \
    && grep -qF 'Running `validate` for one change' "$file" \
    && grep -qF 'Skipped validating this change' "$file" \
    && ok "$skill runs validate through running-the-cli.md and prints Skipped when it can't" \
    || err "$file must link ../sdd-cli/references/running-the-cli.md, follow 'Running \`validate\` for one change' and print 'Skipped validating this change' (FR-016)"
done

# --- 19. /sdd-impl-review gates on missed must-haves (FR-005, FR-006) -----
# The review judges each listed requirement, blocks on an unaccepted must-have gap,
# and only a person's answer writes a ## Waivers record (requirement-tracing.md).
IMPL_REVIEW=skills/sdd-impl-review/SKILL.md
grep -qF '## Waivers' "$IMPL_REVIEW" \
  && ok "sdd-impl-review reads and writes records under ## Waivers" \
  || err "$IMPL_REVIEW does not mention ## Waivers (the person-written records of requirement-tracing.md)"
grep -qF -- '- **Requirements** — ' "$IMPL_REVIEW" \
  && grep -qF '| Requirements        | PASS/WARNING/FAIL/NOT CHECKED |' "$IMPL_REVIEW" \
  && ok "sdd-impl-review grades a Requirements dimension in its report and saved report" \
  || err "$IMPL_REVIEW lacks the '- **Requirements** — ' dimension or its row in the saved report's Verdicts table"
grep -qF 'Any Requirements FAIL makes the overall verdict REJECTED' "$IMPL_REVIEW" \
  && ok "sdd-impl-review makes a Requirements FAIL REJECTED" \
  || err "$IMPL_REVIEW must say 'Any Requirements FAIL makes the overall verdict REJECTED'"
grep -qF 'NOT CHECKED' "$IMPL_REVIEW" \
  && ok "sdd-impl-review shows NOT CHECKED for a change without a requirement list" \
  || err "$IMPL_REVIEW has no NOT CHECKED verdict for changes without a requirement list"
grep -qF "Never write a record without the person's answer in this session" "$IMPL_REVIEW" \
  && ok "sdd-impl-review writes a waiver record only from the person's answer" \
  || err "$IMPL_REVIEW must say \"Never write a record without the person's answer in this session\""
grep -qF '### When no one answers' "$IMPL_REVIEW" \
  && ok "sdd-impl-review saves the report and stops when no one answers" \
  || err "$IMPL_REVIEW lacks the '### When no one answers' section (save the report, write no record)"
grep -qF 'A BUILT verdict without both a code citation and a test citation becomes NOT VERIFIED' "$IMPL_REVIEW" \
  && ok "sdd-impl-review downgrades a BUILT verdict without code and test evidence" \
  || err "$IMPL_REVIEW must say 'A BUILT verdict without both a code citation and a test citation becomes NOT VERIFIED' (FR-005)"
grep -qF 'Waiver records were read without the CLI: only lines that match the record pattern count.' "$IMPL_REVIEW" \
  && ok "sdd-impl-review says when it read waiver records without the CLI" \
  || err "$IMPL_REVIEW must print 'Waiver records were read without the CLI: only lines that match the record pattern count.' (FR-016)"
grep -qF 'Your final message must end with the verdict lines copied exactly from the console report' "$IMPL_REVIEW" \
  && ok "sdd-impl-review ends a headless run with the exact verdict lines" \
  || err "$IMPL_REVIEW must say 'Your final message must end with the verdict lines copied exactly from the console report' (agent checks read the last message)"

# --- 20. unattended, CI and orchestrated reviews gate the same way (FR-005, FR-006, FR-017)
# The shared reviewer reference grades Requirements like /sdd-impl-review; no agent
# ever writes a ## Waivers record; a requirement-gate rejection names each ID.
REVIEW_REF=skills/sdd-impl-review-ci/references/impl-review-instructions.md
REVIEW_CI=skills/sdd-impl-review-ci/SKILL.md
grep -qF '| Requirements | PASS / WARNING / FAIL / NOT CHECKED |' "$REVIEW_REF" \
  && grep -qF 'Any Requirements FAIL makes the overall verdict REJECTED' "$REVIEW_REF" \
  && grep -qF 'Assign PASS / WARNING / FAIL to each of eight dimensions' "$REVIEW_REF" \
  && ok "reviewer reference grades eight dimensions, Requirements FAIL is REJECTED" \
  || err "$REVIEW_REF lacks the Requirements row, 'Any Requirements FAIL makes the overall verdict REJECTED' or 'each of eight dimensions'"
grep -qF 'The reviewer never writes or edits `## Waivers`' "$REVIEW_REF" \
  && ok "reviewer reference never writes a waiver" \
  || err "$REVIEW_REF must say 'The reviewer never writes or edits \`## Waivers\`'"
grep -qF '| Requirements | ${V_REQS} |' "$REVIEW_CI" \
  && grep -qF 'never writes or edits `## Waivers`' "$REVIEW_CI" \
  && grep -qF 'impl-review-override' "$REVIEW_CI" \
  && ok "sdd-impl-review-ci reports Requirements, never waives, keeps the override label" \
  || err "$REVIEW_CI lacks the Requirements summary row, 'never writes or edits \`## Waivers\`' or the impl-review-override bypass"
RQ_ACTION='build it, or have a person waive it with a reason (change.md ## Waivers)'
grep -qF 'never write or edit `## Waivers`' skills/sdd-run/SKILL.md \
  && grep -qF "$RQ_ACTION" skills/sdd-run/SKILL.md \
  && grep -qF "$RQ_ACTION" skills/sdd-run/references/run-result-contract.md \
  && grep -qF 'never write or edit a waiver' skills/sdd-run/references/worker-contract.md \
  && ok "sdd-run never waives and names each missed must-have in Human actions" \
  || err "sdd-run must say 'never write or edit \`## Waivers\`' (SKILL.md), 'never write or edit a waiver' (worker-contract.md) and the '$RQ_ACTION' line (SKILL.md, run-result-contract.md)"
grep -qF 'never writes or edits `## Waivers`' skills/sdd-project-run/SKILL.md \
  && grep -qF "$RQ_ACTION" skills/sdd-project-run/references/project-state.md \
  && ok "sdd-project-run never waives and stops on a requirement-gate CHANGE_REJECTED" \
  || err "sdd-project-run must say 'never writes or edits \`## Waivers\`' (SKILL.md) and route the '$RQ_ACTION' line (project-state.md)"

# --- 21. brownfield PRDs carry requirement IDs (FR-001) -------------------
# Scope of Change items are `- FR-NNN: [tag] …` lines (prd-schema.md), written by
# /sdd-shape, carried by /sdd-prd and read by /sdd-roadmap. Each phrase must occur
# exactly once in its file: with two copies, deleting one would pass.
brownfield_once() {  # <file> <phrase>
  [[ "$(grep -oF -- "$2" "$1" 2>/dev/null | wc -l | tr -d ' ')" == 1 ]] \
    && ok "$1 keeps \"$2\" once" \
    || err "$1 must hold \"$2\" exactly once (FR-001: brownfield Scope of Change items carry IDs, tags and priorities)"
}
BF_FORMAT='- FR-NNN: [new|modified|removed|preserved] [Actor] can [capability]. Priority: must-have | nice-to-have'
brownfield_once skills/sdd-shape/references/prd-schema.md "$BF_FORMAT"
brownfield_once skills/sdd-prd/SKILL.md "$BF_FORMAT"
brownfield_once skills/sdd-shape/references/prd-schema.md "Each Scope of Change item is a single line in this exact format:"
brownfield_once skills/sdd-shape/references/prd-schema.md 'The change tag always comes right after `FR-NNN: `, never before the ID.'
brownfield_once skills/sdd-shape/SKILL.md "$BF_FORMAT"
brownfield_once skills/sdd-shape/SKILL.md "Capture each brownfield FR with its change tag right after the ID"
brownfield_once skills/sdd-prd/SKILL.md 'Move a trailing `Change: <tag>` to `[<tag>]` right after `FR-NNN: `'
brownfield_once skills/sdd-prd/SKILL.md '5. Brownfield only: every list item in `## Scope of Change` that names a change tag'
brownfield_once skills/sdd-roadmap/SKILL.md 'signal 1 reads `## Problem Statement & Motivation` and signal 4 reads `## Business Logic Changes`'
brownfield_once skills/sdd-roadmap/SKILL.md 'for a brownfield PRD, walk `## User Stories` and `## Scope of Change`'

# --- 22. change state has one contract, and skills report it without the CLI (FR-009, FR-016)
# change-state.md owns the states; the skills that report or route on them link it,
# and the skills that run `specbound status` say so when the CLI is missing.
CHANGE_STATE=skills/sdd-run/references/change-state.md
state_once() {  # <file> <phrase>
  [[ "$(grep -oF -- "$2" "$1" 2>/dev/null | wc -l | tr -d ' ')" == 1 ]] \
    && ok "$1 keeps \"$2\" once" \
    || err "$1 must hold \"$2\" exactly once (FR-009: change states come from $CHANGE_STATE)"
}
if [[ -f "$CHANGE_STATE" ]]; then
  states_ok=1
  for state in unreadable unplanned plan-invalid ready in-progress needs-triage verified manual-pending needs-verification; do
    grep -qE "^\| \`$state\` \|" "$CHANGE_STATE" || { err "$CHANGE_STATE has no States row for \`$state\`"; states_ok=0; }
  done
  [[ $states_ok == 1 ]] && ok "$CHANGE_STATE lists every change state"
else
  err "$CHANGE_STATE is missing"
fi
STATE_FALLBACK='Change states read from the documents by hand (the specbound CLI is not available: <reason>).'
state_once skills/sdd-cli/references/running-the-cli.md '## 6. Running `status`'
state_once skills/sdd-cli/references/running-the-cli.md "$STATE_FALLBACK"
state_once skills/sdd-help/SKILL.md "$STATE_FALLBACK"
state_once skills/sdd-help/SKILL.md 'follow "Running `status`" in `../sdd-cli/references/running-the-cli.md`'
state_once skills/sdd-help/SKILL.md '`../sdd-run/references/change-state.md`'
state_once skills/sdd-run/SKILL.md '`references/change-state.md`'
state_once skills/sdd-project-run/references/project-state.md '`../../sdd-run/references/change-state.md`'

echo
if [[ $fail -eq 0 ]]; then
  echo "validate-structure: ALL CHECKS PASSED"
else
  echo "validate-structure: FAILURES ABOVE"
fi
exit $fail
