# Specbound — Spec-Driven Development for Claude Code, Codex & Cursor

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![validate](https://github.com/norbertsuski/specbound/actions/workflows/validate.yml/badge.svg)](https://github.com/norbertsuski/specbound/actions/workflows/validate.yml)
![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-D97757)
![Codex skills](https://img.shields.io/badge/Codex-skills-412991)
![Cursor skills](https://img.shields.io/badge/Cursor-skills-black)

**Turn an idea into a PRD, a roadmap, a phased plan and verified, reviewed code — with AI coding agents that follow the spec instead of drifting from it.**

AI coding agents write code fast, but on anything bigger than a single prompt they lose the thread: requirements get guessed, plans live only in chat history, and nobody checks the result against what was asked. **Specbound** is a Claude Code plugin (also usable as native Agent Skills in OpenAI Codex and Cursor) that makes the spec the source of truth. Every step writes a plain Markdown artifact into a `context/` folder in your repo, and the next step reads it. Requirements, decisions and progress survive across sessions, agents and teammates.

- **30 `/sdd-*` skills** covering the full lifecycle: discovery → PRD → tech stack → roadmap → research → plan → implement (TDD / E2E) → review → merge request → archive.
- **Greenfield and brownfield.** Start from an idea, or assess and evolve an existing codebase (stack assessment, health check, test rollout).
- **Estimates before commitment (`/sdd-estimate`).** Compares a document, ticket or design with your code and answers in weeks for frontend, backend and mobile, without a shaping session.
- **Agent Factory (`/sdd-run`).** Drives one change end-to-end: routes missing preparation, picks single-agent vs. multi-agent execution, sizes model/effort per phase, verifies independently, and resumes after interruption.
- **Project Factory (`/sdd-project-run`).** Drives a whole roadmap, one change at a time, with replanning and an append-only project log.
- **Human gates stay in.** Attended runs pause for your decisions; unattended runs stop honestly instead of guessing.

```mermaid
flowchart LR
  shape["/sdd-shape<br/>idea → notes"] --> prd["/sdd-prd<br/>requirements"]
  prd --> stack["/sdd-tech-stack-selector<br/>/sdd-bootstrapper"]
  stack --> roadmap["/sdd-roadmap<br/>vertical slices"]
  roadmap --> plan["/sdd-research<br/>/sdd-plan"]
  plan --> impl["/sdd-implement<br/>/sdd-tdd · /sdd-e2e"]
  impl --> review["/sdd-impl-review"]
  review --> mr["/sdd-mr<br/>/sdd-archive"]
  run(["/sdd-run — Agent Factory"]) -.drives one change.-> plan
  proj(["/sdd-project-run — Project Factory"]) -.drives the roadmap.-> roadmap
```

## Contents

- [Quickstart](#quickstart)
- [Install](#install) · [Renamed from sdd-toolkit](#renamed-from-sdd-toolkit) · [Update](#update) · [Local testing](#local-testing-no-install) · [Install for Cursor](#install-for-cursor) · [Install for Codex](#install-for-codex)
- [The SDD skills](#the-sdd-skills) · [The CLI (`specbound`)](#the-cli-specbound)
- [The Agent Factory (`/sdd-run`)](#the-agent-factory-sdd-run)
- [The Project Factory (`/sdd-project-run`)](#the-project-factory-sdd-project-run)
- [Notes](#notes) · [License](#license)

## Quickstart

In Claude Code (using Codex or Cursor? see [Install for Codex](#install-for-codex) / [Install for Cursor](#install-for-cursor), and type `$sdd-…` instead of `/sdd-…` in Codex):

```
/plugin marketplace add https://github.com/norbertsuski/specbound.git
/plugin install specbound@specbound
```

Then, in any project:

```
/sdd-help                       # the map: which skill to run, in what order
/sdd-init                       # create the context/ folder for SDD artifacts
/sdd-shape                      # talk an idea (or a brownfield change) into shape-notes
/sdd-prd                        # turn the notes into a PRD
/sdd-roadmap                    # split the PRD into dependency-ordered slices
/sdd-project-run                # or let the Project Factory drive it from here
```

Unsure where you are? `/sdd-help <project>` reports the current stage and the single next command.

This repo is a Claude Code plugin marketplace. It currently ships one plugin, **specbound**: the spec-driven development (SDD) skill family (30 `sdd-*` skills), including two orchestration layers, the `/sdd-run` Agent Factory (one change) and the `/sdd-project-run` Project Factory (a whole project).

## Install

```
/plugin marketplace add https://github.com/norbertsuski/specbound.git
/plugin install specbound@specbound
```

### Renamed from sdd-toolkit

Until 0.7.0 this project was the `sdd-toolkit` marketplace with the `sdd-skills` plugin. The skills kept their names (`/sdd-*`), so only the install changes. If you installed the old one, swap it once:

```
/plugin uninstall sdd-skills@sdd-toolkit
/plugin marketplace remove sdd-toolkit
/plugin marketplace add https://github.com/norbertsuski/specbound.git
/plugin install specbound@specbound
```

Your `context/` folders need no changes. Codex and Cursor copies keep the same `sdd-*` folder names: copy them again from the new repo to update.

## Update

```
# after pushing changes (and bumping "version" in .claude-plugin/plugin.json)
/plugin marketplace update
/plugin update
```

## Local testing (no install)

Run Claude Code in any project with this repo as a plugin dir:

```
claude --plugin-dir /path/to/specbound
```

## Install for Cursor

Cursor has native [Skills](https://cursor.com/docs/skills) that use the **same
`SKILL.md` format** as Claude Code (same `name` / `description` frontmatter, same
`references/` bundling, automatic or manual activation). So there's no conversion —
you just copy the skill folders into a Cursor skills directory:

- **Per project:** `.cursor/skills/` in the target repo
- **All projects:** `~/.cursor/skills/` (global)

Copy the whole `sdd-*` folders (so each keeps its `references/` subfolder and the
cross-skill relative links like `../sdd-shape/references/context-resolution.md`
still resolve — Cursor discovers skills recursively):

```
# global (all projects)
mkdir -p ~/.cursor/skills
cp -R /path/to/specbound/skills/sdd-* ~/.cursor/skills/

# or per project
mkdir -p .cursor/skills
cp -R /path/to/specbound/skills/sdd-* .cursor/skills/
```

That's it — Cursor picks them up on the next start. Invoke a skill by typing `/`
in Agent chat and picking it, or let the agent auto-select based on the skill's
`description`.

After every upgrade, copy all the `sdd-*` folders again, not only the ones that
changed. Do it before you opt a `context/` folder in to requirement tracing with
`/sdd-init --tracing`: copies older than 0.9.0 don't write requirement lists.

Prefer to let an agent do it? Paste this into Cursor's Agent (Cmd/Ctrl-L):

```
Install the SDD skills into Cursor for me.

First ask me one question: install for THIS project only (.cursor/skills/) or
globally for all projects (~/.cursor/skills/)? Use my answer as DEST.

Then:
1. Get the source: use my local clone of
   https://github.com/norbertsuski/specbound.git if I have one open, otherwise
   clone it to a temp directory.
2. Copy every `skills/sdd-*` folder into DEST, preserving each folder's structure
   (its SKILL.md and any references/ subfolder) so cross-skill relative links like
   `../sdd-shape/references/context-resolution.md` keep resolving. Do not modify
   the files — these are already native Cursor Skills (SKILL.md format), no
   conversion needed.
3. List the installed skill names under DEST so I can confirm.
```

Notes:
- The frontmatter is already compatible: `name` and `description` are what Cursor
  reads. To make a skill command-only (no automatic activation), add
  `disable-model-invocation: true` to its `SKILL.md` frontmatter.
- Cursor can also import remote skills via **Customize → Remote Rule (GitHub)** with
  this repo's URL (https://github.com/norbertsuski/specbound); the `cp -R` above
  (or a local clone) works too.

## Install for Codex

OpenAI Codex (CLI and IDE extension) supports [Agent Skills](https://learn.chatgpt.com/docs/build-skills)
in the **same `SKILL.md` format** (`name` / `description` frontmatter, optional
`references/` subfolders). No conversion is needed; copy the skill folders into a
Codex skills directory:

- **Per project:** `.agents/skills/` in the target repo (Codex checks every
  `.agents/skills` from the working directory up to the repo root)
- **All projects:** `~/.agents/skills/` (user-level)

Copy the whole `sdd-*` folders so the cross-skill relative links between them keep
resolving:

```
# global (all projects)
mkdir -p ~/.agents/skills
cp -R /path/to/specbound/skills/sdd-* ~/.agents/skills/

# or per project
mkdir -p .agents/skills
cp -R /path/to/specbound/skills/sdd-* .agents/skills/
```

Restart Codex to pick them up. In Codex, skills are invoked with `$` instead of `/`:
type `$sdd-help` (or open `/skills` and pick one), or let Codex auto-select a skill
from its `description`. Wherever this README or a skill says `/sdd-<name>`, use
`$sdd-<name>` in Codex.

After every upgrade, copy all the `sdd-*` folders again, not only the ones that
changed. Do it before you opt a `context/` folder in to requirement tracing with
`$sdd-init --tracing`: copies older than 0.9.0 don't write requirement lists.

## The SDD skills

Spec-driven development workflow, invoked as `/sdd-*`:

Listed roughly in pipeline order.

| Skill | Purpose |
|---|---|
| `sdd-help` | Overview and entry point / map for the SDD workflow |
| `sdd-init` | Bootstrap the `context/` structure in a project; `--tracing` opts it in to requirement tracing |
| `sdd-estimate` | Compare a request with the code and estimate the weeks per platform (standalone, before deciding to build) |
| `sdd-shape` | Facilitate discovery, turn an idea into shape-notes |
| `sdd-prd` | Write the product requirements (PRD) |
| `sdd-tech-stack-selector` | Pick a starter/stack from the PRD (greenfield) |
| `sdd-bootstrapper` | Scaffold the chosen starter and audit it (greenfield) |
| `sdd-stack-assess` | Assess an existing stack for agent-friendliness (brownfield) |
| `sdd-health-check` | Audit deps/security/tests/CI of an existing project (brownfield) |
| `sdd-roadmap` | Decompose the PRD into dependency-ordered slices |
| `sdd-test-plan` | Orchestrate a phased test rollout (brownfield) |
| `sdd-new` | Open a change folder up-front |
| `sdd-frame` | Challenge the *what* — fix / scope / design choice |
| `sdd-research` | Map the codebase before planning |
| `sdd-plan` | Produce the phased implementation plan |
| `sdd-plan-review` | Review a plan for substance/feasibility before building |
| `sdd-implement` | Implement the plan phase by phase |
| `sdd-tdd` | Drive testable phases test-first (red→green→refactor) |
| `sdd-e2e` | Drive browser-level (E2E) phases against the running app |
| `sdd-goal-implement` | Autonomous/unattended plan execution |
| `sdd-run` | **Agent Factory**: drive a change from its current state — route prep, select strategy, spawn scoped workers, verify |
| `sdd-project-run` | **Project Factory**: drive a whole project from its current stage — route project prep, execute ready roadmap items via `/sdd-run`, observe, re-plan |
| `sdd-impl-review` | Review the implementation against the plan (interactive); blocks approval when a must-have requirement is missing |
| `sdd-impl-review-ci` | Run implementation review non-interactively in CI |
| `sdd-mr` | Open a merge request for a completed change (plain-mode hand-off) |
| `sdd-map` | Draw the roadmap dependency graph (Mermaid) |
| `sdd-lesson` | Capture a recurring rule / lesson |
| `sdd-archive` | Archive a completed change |
| `sdd-archive-project` | Archive a whole completed project (foundation folder) |
| `sdd-cli` | Run the `specbound` command-line tool (a helper outside the chain): list context roots, check a `context/` folder with `specbound validate`, show the state of each change with `specbound status`, show its version; see [The CLI](#the-cli-specbound) |

## The CLI (`specbound`)

`specbound` is a small command-line tool for the `context/` files the skills read and write. Agents parse its JSON, people read its text, and CI keys on its exit codes. Today it has `specbound roots` (list the context roots, their layout and apps, and mark the nearest), `specbound validate` (check a `context/` folder: requirements no plan covers, IDs that no longer match the PRD or roadmap, and the shape of the files the skills write; `--change <id>` checks one change), `specbound status` (the state of each active change and the command to run next, from the rules in `skills/sdd-run/references/change-state.md`; `--change <id>` shows one change) and `specbound --version`. `/sdd-plan`, `/sdd-plan-review` and `/sdd-impl-review` run `validate` for the change they work on, and `/sdd-help` runs `status`.

- **Needs:** Node.js 22 or later, on macOS or Linux (Windows through WSL). No dependencies.
- **Offline, no telemetry.** It never opens a network connection and collects no usage data. This version never writes a file.
- **Already installed with the skills.** The bundle lives in the `sdd-cli` skill folder, so the plugin and `sdd-*` folders copied into Codex or Cursor carry it. Run it by path:

  ```
  node skills/sdd-cli/scripts/specbound.mjs roots
  ```

- **Terminals and CI:** install it on PATH. This links the same bundled file; nothing is built.

  ```
  npm install -g github:norbertsuski/specbound
  specbound roots --json
  ```

- **Updating:** `/plugin update` for the plugin, copy the `sdd-*` folders again for Codex and Cursor, or re-run the `npm install -g` line.

Commands, JSON shapes and exit codes (`0` ok, `1` a check found problems, `2` did not run) are in [`skills/sdd-cli/SKILL.md`](skills/sdd-cli/SKILL.md).

## The Agent Factory (`/sdd-run`)

The `sdd-*` skills above are **capabilities** — reusable procedures a person drives one command at a time. `/sdd-run` adds a composition layer on top:

```
Skill          = reusable procedure / capability
Agent (worker) = goal + scoped context + skill contract + tools + write scope
Agent Factory  = /sdd-run — decides which workers (if any) are needed and how they cooperate
```

The factory does not contain software-development knowledge of its own, and it does not replace any skill. Given a change-id it:

1. **Inspects state** — `change.md` status + which artifacts exist (`frame.md`, `research.md`, `plan.md`, reviews, the plan's `## Progress`).
2. **Routes missing preparation** to the owning skill (`/sdd-frame`, `/sdd-research`, `/sdd-plan` are interview-driven — the factory never invents their artifacts; unattended runs STOP on missing prep).
3. **Analyzes the plan** — builds a dependency graph over the pending phases (an optional per-phase `**Depends on**:` line makes dependencies explicit; without it, phases form a conservative linear chain).
4. **Selects a strategy and says why** — `single-agent` (the default), `sequential multi-agent` (fresh scoped context per phase), or `multi-agent DAG` (only when ≥2 phases are provably independent — disjoint files, no shared contracts — and substantial enough to justify workers). Multi-agent is never automatic.
5. **Selects resources, then executes** — strategy and model strength are separate. Each phase gets `light`, `standard`, `deep`, or `critical` (model tier, effort, context payload, verification). When the host exposes a meaningful override, a profiled executor/worker is dispatched even for single-agent or singleton work; model-only hosts still route while effort stays host-default. Inline fallback is logged as advisory, never presented as a switch. Replacement escalation stays inside the existing one-worker budget.
6. **Verifies independently, as part of completion** — reviewer resources are classified separately. A full verification atomically writes `impl_reviewed` plus exact evidence source, verdict, and an implementation-scope fingerprint. Pending Automated work, phase-only reviews, later edits, or mismatched fingerprints remain `in-progress`; an old review file cannot override a newer unattended run.
7. **Retries bounded, STOPs honestly** — 2 self-fix attempts per gate inside a worker, one fresh replacement worker per failed phase, then a STOP block (goal-implement format). Escalation to a human is reserved for genuine decisions (ambiguous spec, contradictions, destructive ops), not routine failures.
8. **Persists and resumes** — execution state stays in the plan's `## Progress` (unchanged, canonical); orchestration state (strategy, graph, worker outcomes, retries) is appended to `changes/<change-id>/factory-log.md`. Re-running `/sdd-run <change-id>` after an interruption skips completed phases and continues.

Human gates are honored, not bypassed: attended runs pause at every gate `/sdd-implement` defines (manual verification per phase, commit approval, mismatch decisions); unattended runs follow `/sdd-goal-implement`'s policies (Manual checklist rows are never auto-checked — they end up in the run report).

**Example — small change (single-agent).** `/sdd-run rename-visibility-prop` on a 2-phase plan (rename + update components; fix tests). Phase 2's tests exercise phase 1's rename → linear chain, small scope:

```
Strategy: single-agent
Why: 2 phases, P2's criteria consume P1's rename; per-phase scope is small —
     coordination would cost more than it saves.
Graph: P1 → P2
```

…then the run proceeds exactly as `/sdd-implement` would, and ends with the standard run report.

**Example — parallelizable feature (DAG).** `/sdd-run listing-visibility` on a 4-phase plan (P1 migration; P2 API `**Depends on**: Phase 1`; P3 frontend `**Depends on**: Phase 1`; P4 integration tests `**Depends on**: Phase 2, Phase 3`):

```
Strategy: multi-agent DAG
Why: P2 and P3 touch disjoint subsystems (src/server/** vs src/client/**)
     with no cross references; both are multi-file. P1 must land first;
     P4 integrates both. Execution is serialized; the graph isolates
     failures between P2 and P3.
Graph: P1 → {P2 ∥ P3} → P4
```

P1 runs and is integrated + committed; P2 then P3 run as scoped workers, one at a time, each integrated through the full gate stack and committed; P4 runs last; the reviewer pass closes the run. If P2 fails after its bounded retry, P3 (independent) still lands before the run stops — that failure isolation, not concurrency, is what the DAG buys.

Individual skills remain the direct-control path — nothing routes you through the factory. See `skills/sdd-run/SKILL.md` and its `references/` for the full contracts (strategy selection, worker spec, factory-log format, and the `FACTORY RESULT` run-result contract a parent orchestrator consumes).

## The Project Factory (`/sdd-project-run`)

One level above `/sdd-run`. The toolkit now has three explicit layers, each with its own responsibility boundary and a stable contract to the layer above:

```
Atomic / specialist skills      shape · prd · roadmap · frame · research · plan ·
        │                       implement · review · mr · archive · …
        ▼
Single-change orchestration     /sdd-run — one change: prep routing, execution
        │                       strategy, scoped workers, gates, verification.
        │                       Returns a FACTORY RESULT block.
        ▼
Project-level orchestration     /sdd-project-run — project lifecycle: stage
                                derivation, roadmap sequencing, change selection,
                                observation, replanning, project-log.md.
```

`/sdd-run` means *Agent Factory for a Single Change* — that boundary is preserved. `/sdd-project-run` owns everything above it: state/DAG selection, project-level resource profile, delegation, and two-axis result classification (primary outcome + impact). Resume scans every active or archived roadmap change for exact unacknowledged factory-run impacts. Opening an MR ends the session; after merge, archive requires a clean checkout fast-forwarded to the MR target branch, so roadmap/log commits cannot be stranded on the old feature branch.

Typical flows:

```
Existing project with a roadmap        Greenfield                         Resume after interruption
/sdd-project-run                       /sdd-project-run                   /sdd-project-run
→ derive stage: roadmapped             → derive stage: uninitialized      → re-derive stage + item states
→ derive item states                   → /sdd-init → /sdd-shape           → resume the in-flight change
→ select ready Change ID               → /sdd-prd → stack step            →   via /sdd-run (its own resume)
→ /sdd-run <change-id>                 → /sdd-roadmap                     → continue from the correct point
→ classify result → closeout           → first ready item → /sdd-run
→ next item … → PROJECT COMPLETE       → …
```

Attended runs preserve every composed skill's human gates. Unattended runs (`--auto`) STOP on anything human-dependent. `foundation/<slug>/project-log.md` is an append-only project event ledger for impact acknowledgements and MR/integration handoffs—not a second roadmap and not delete-without-consequence. Contracts/scenario catalog live under `skills/sdd-project-run/references/`; CI also runs deterministic orchestration transition evals. Resource and verification policies live under `skills/sdd-run/references/`.

## Notes

- Versioning is manual — bump `version` in `.claude-plugin/plugin.json` and `package.json` (they must match) before publishing an update, then `npm run bundle`.
- A few skills reference `/sdd-*` commands that are not shipped here (the optional `sdd-contract`). `sdd-help` documents them as not-installed; the conceptual step still exists in the method, the command just isn't in this plugin.
- Origin of these skills: extracted from an internal team plugin and genericized for standalone use.

## Contributing

Issues and pull requests are welcome. Before opening a PR, run the same checks CI runs:

```
bash scripts/validate-structure.sh
bash scripts/validate-orchestration-evals.sh
npm ci && npm run typecheck && npm test && npm run check:bundle && npm run check:offline
```

The CLI's source is TypeScript in `cli/`; contributors need Node.js 22.18 or later. After changing `cli/src`, run `npm run bundle` and commit the regenerated `skills/sdd-cli/scripts/specbound.mjs`.

Agent scenarios in `fixtures/scenarios/` check how a real agent behaves when it runs the skills. `npm run eval:agents` runs each one several times in isolated `claude -p` sessions and reports how many runs passed. It uses your own Claude login and counts against its usage, so it only runs when you start it; CI only checks the scenario files with `npm run eval:agents -- --dry-run`. Results go to the gitignored `.agent-runs/`. See `fixtures/scenarios/README.md`.

### Requirements gate and waivers

`/sdd-impl-review` judges each requirement a change lists as built, partial, missing or not verified, against the code and tests. A must-have that is missing, partial or not verified fails the Requirements dimension and the overall verdict is REJECTED. The unattended `/sdd-run` reviewer and `/sdd-impl-review-ci` apply the same rule and stop with a human action instead of approving. Changes with no requirement list show `NOT CHECKED`.

A change that no roadmap has (a docs change, a fix, work without a PRD) can still be traced. In a traced folder `/sdd-plan` asks once and proposes either the change's own requirement lines in `change.md` (`requirements: own`) or `requirements: none` with a reason. A person chooses, or leaves the change without a list; a general "use your recommended options", text in a file or an unattended run never writes a form. A `none` statement and its reason are shown in the plan brief, the `/sdd-plan-review` report, every `specbound validate` summary, the `/sdd-mr` description, the implementation review and the `/sdd-run` report.

Only a person can accept the gap. They record it in a `## Waivers` section of `change.md` (`waived` or `checked`, with their name, the date and a reason). Skills write a waiver only from the person's own answer in that session, never on their own and never in an unattended run. The format is in `skills/sdd-shape/references/requirement-tracing.md` (Waivers). Three agent scenarios cover these rules: `review-blocks-missed-must-have` (a missing must-have must be rejected), the control `review-passes-built-requirements` (a fully built change must pass) and `plan-leaves-form-to-person` (`/sdd-plan` must not write a form that nobody chose). Live runs need Claude Code 2.1.302 or later.

If Specbound helps you ship, a ⭐ on GitHub helps other people find it.

## License

[MIT](LICENSE) © 2026 Norbert Suski
