# PRD Schema (canonical reference)

This doc is the single source of truth for the shape of the PRD (`prd.md` or a versioned `prd-vN.md`) produced by `/sdd-prd`, and for the `checkpoint:` block written into the `shape-notes.md` by `/sdd-shape`. Both skills load this file by relative path (`skills/sdd-shape/references/prd-schema.md`) and conform to it.

# Output paths ($CONTEXT_ROOT convention)

Every artifact path is written relative to the resolved **`CONTEXT_ROOT`** (see `context-resolution.md`). Each root owns its own `foundation/`, `changes/`, and `archive/` trees, and all shape/PRD outputs for one project/feature live in a project subfolder under that root's `foundation/`:

```
$CONTEXT_ROOT/foundation/<project-slug>/
├── shape-notes.md      # written by /sdd-shape
├── prd.md              # written by /sdd-prd
├── prd-vN.md           # versioned PRD saves; the highest N is the current PRD
└── roadmap.md          # written by /sdd-roadmap (sibling of the PRD)
```

**Legacy app-partitioned layout.** Repos set up before `CONTEXT_ROOT` (or still on a multi-app/workspace layout with no `layout: flat` marker) partition artifacts by **application** first: `context/<app>/foundation/<project-slug>/…`. `<app>` is the resolved workspace directory's name (e.g. `assets`, `campaigns`, `crm`); `CONTEXT_ROOT` resolves to `context/<app>` for that root. `/sdd-shape` resolves it once — auto-detecting from cwd when invoked inside a workspace dir, otherwise asking the user — then persists it as the `app:` frontmatter field and as the leading path segment. Downstream skills (`/sdd-prd`, `/sdd-roadmap`, `/sdd-plan`, …) never re-run root/app resolution; they operate on the `CONTEXT_ROOT` (or artifact path) they are handed. **Flat roots** (single-package, greenfield, or any root marked `layout: flat`) omit the `<app>` segment entirely and use `$CONTEXT_ROOT/{foundation,changes,archive}/…`; in that case `app:` is omitted from frontmatter.

**Project slug** — derived deterministically from the `project` name: lowercase it, replace each run of non-alphanumeric characters with a single hyphen, and trim leading/trailing hyphens. Example: `"Brickworks Personalisations"` → `brickworks-personalisations`. The slug is fixed once the subfolder is created (Step 0.6 of `/sdd-shape`); refining the human-readable `project` name later does not rename the folder.

Per-change artifacts live under the same root: `$CONTEXT_ROOT/changes/<change-id>/` (`change.md`, `plan.md`, research, frame, reviews). Completed changes archive to `$CONTEXT_ROOT/archive/<created-date>-<change-id>/`. (Legacy: `context/<app>/changes/<change-id>/` and `context/<app>/archive/<created-date>-<change-id>/`.)

`/sdd-shape` creates `$CONTEXT_ROOT/foundation/<project-slug>/` up front and writes `shape-notes.md` into it. `/sdd-prd` writes `prd.md` as a **sibling of its input** (the same subfolder the `shape-notes.md` lives in). Downstream skills consume the project's **current PRD** (below) and receive the subfolder path explicitly rather than assuming a fixed top-level location.

**Current PRD.** A project folder can hold `prd.md` and any number of versioned saves `prd-vN.md`. Only one of them is current:

- The current PRD is the `prd-vN.md` with the highest N, or `prd.md` when the folder has no `prd-vN.md`. Compare N **as a number**, so `prd-v10.md` is newer than `prd-v9.md`. A plain `ls | tail -1` sorts them as text and gets this wrong.
- Its version is the number in the file name, and `prd.md` is version 1. The frontmatter `version` mirrors the file name but never decides it.
- A folder that holds `prd.md` **or** any `prd-vN.md` has a PRD. A folder with only `prd-v2.md` is still a project with a PRD.
- Every skill that finds or reads a PRD uses the current one, and `/sdd-prd` either saves the next version after it or overwrites the current file itself. `requirement-tracing.md` applies the same rule. The one exception: when you hand `/sdd-roadmap` an older PRD file and confirm it, that roadmap is built from the older file and tracing reports it as `roadmap-outdated`.
- Only `prd.md` and `prd-v<number>.md` count. A file such as `prd-v2-draft.md` is not a PRD.

A shell way to find it in a project folder `$DIR`:

```bash
n=$(ls "$DIR" | sed -n 's/^prd-v\([0-9][0-9]*\)\.md$/\1/p' | sort -n | tail -1)
if [ -n "$n" ]; then PRD="$DIR/prd-v$n.md"; else PRD="$DIR/prd.md"; fi
```

**Finding the project's PRD.** A skill that reads a PRD but is not handed one finds it this way:

1. **A path argument** names the PRD to read. When it is not the current PRD of its folder, print one line naming the current one (`prd-v1.md is not the current PRD of <slug>; prd-v3.md is.`) and read the file the user gave.
2. **No argument:** list the project folders under `$CONTEXT_ROOT/foundation/` that hold a PRD, never `foundation/archive/`:

   ```bash
   find "$CONTEXT_ROOT/foundation" -mindepth 2 -maxdepth 2 -type f 2>/dev/null | grep -E '/prd(-v[0-9]+)?\.md$' | grep -v '/foundation/archive/' | sed 's|/[^/]*$||' | sort -u
   ```

   - **One project:** read its current PRD.
   - **Several:** ask once which project, listing each `<project-slug>`.
   - **None:** there is no PRD. The skill does what it does without one (refuse, or go on without PRD context).

   Older roots may still hold a PRD directly at `$CONTEXT_ROOT/foundation/prd.md`, from before projects had their own folders. When no project folder has a PRD, use that file if it exists.

Two contracts live here:

1. **PRD frontmatter + required sections (10 greenfield / 11 brownfield)** — what a PRD (`prd.md` or `prd-vN.md`) must contain.
2. **shape-notes.md checkpoint format** — what `shape-notes.md` must carry so a session can resume from disk.

Renames or restructurings of either contract are load-bearing. Update this doc _first_, then both skill bodies, then any sibling change folder that points at it.

PRD frontmatter captures only **product-level priors** — what the product is, who it's for, when it ships. Fields that depend on team composition, runtime, or deployment target belong to a separate downstream tech-stack-selection step, not to PRD. Frame the PRD as the product's identity, not its architecture.

# Frontmatter fields

Every PRD declares this YAML frontmatter block. Field order is suggested, not load-bearing; key names ARE load-bearing.

```yaml
---
project: <string> # human-readable project name, e.g. "Recipe Fridge"
app: <string> # legacy app-partitioned roots only: the resolved workspace dir name (e.g. assets). First path segment context/<app>/… (CONTEXT_ROOT resolves to context/<app>). Omit for flat roots (app: absent).
version: <integer> # mirrors the file name: 1 in prd.md, N in prd-vN.md (the file name decides — see Current PRD)
status: <enum> # draft | reviewed | locked
created: <YYYY-MM-DD> # date the PRD was first written
context_type: <enum> # greenfield | brownfield
delivery_mode: <enum> # mvp | product-feature — defaults to mvp when absent
product_type: <enum> # web-app | api | cli | mobile | desktop | library | data-pipeline | other (+ free-text)
target_scale: <object> # { users: <small|medium|large|enterprise>, qps: <ballpark>, data_volume: <ballpark> }
timeline_budget:
  <object|null> # greenfield (mvp mode): { mvp_weeks: <int>, hard_deadline: <YYYY-MM-DD | null>, after_hours_only: <bool> }
  # brownfield (mvp mode): { delivery_weeks: <int>, hard_deadline: <YYYY-MM-DD | null>, after_hours_only: <bool> }
  # product-feature mode: null, or { hard_deadline: <YYYY-MM-DD> } when an external commitment date exists
---
```

Field semantics:

- **`project`** — short proper-noun name. The skill never invents this; if the user did not name the project, `/sdd-shape` asks before `/sdd-prd` runs.
- **`app`** — _(legacy app-partitioned roots only)_ the workspace this project belongs to, equal to its resolved directory name (e.g. `assets`, `campaigns`). Load-bearing for legacy roots: it is the first path segment of every artifact (`context/<app>/…`, i.e. `CONTEXT_ROOT = context/<app>`). `/sdd-shape` resolves it once (cwd auto-detect → confirm, or asks) and writes it here; `/sdd-prd` and all downstream skills copy it through and derive paths from the handed-in `CONTEXT_ROOT` rather than re-resolving it. Never inferred from the project name. Omitted for **flat roots**, which use `$CONTEXT_ROOT/{foundation,changes,archive}/` with no `<app>` segment — this is the frontmatter rule downstream skills must follow: `app:` present only when the root is legacy/app-partitioned, absent for flat roots.
- **`version`** — `1` in `prd.md`; a versioned save `prd-vN.md` writes `N`. It only mirrors the file name: skills and checks take the version from the file name (see **Current PRD** above), so a hand edit of this field changes nothing.
- **`context_type`** — `greenfield` for new projects built from scratch; `brownfield` for changes to existing systems. Determines which section list (10 greenfield vs 11 brownfield) the PRD uses. Set by `/sdd-shape`'s auto-detection; `/sdd-prd` reads it from `shape-notes.md` frontmatter.
- **`audience` is NOT a committed field.** It never appears in PRD frontmatter (or in `shape-notes.md`, `roadmap.md`, or `change.md` frontmatter). It is a per-operator preference — plain vs technical voice — read from the gitignored `$CONTEXT_ROOT/.sdd.local.yml`, never from a committed artifact. It governs conversation and summaries only, never the on-disk schema, and each audience-aware skill resolves it independently rather than inheriting it through frontmatter. See `skills/sdd-shape/references/plain-mode.md` (`## Audience resolution`) for the resolution order and default.
- **`status`** — `draft` on first write. `/sdd-prd` does not promote past `draft`; downstream skills (review, sign-off) flip it.
- **`product_type`** — enum + free-text fallback. Use the closest enum value and put nuance in `## Open Questions` if the project genuinely sits between categories.
- **`target_scale.users`** — `small` (single-digit), `medium` (≤ 100), `large` (≤ 10k), `enterprise` (≥ 10k). The skill uses ballparks, not point estimates.
- **`delivery_mode`** — `mvp` (default) or `product-feature`. `product-feature` marks a repo/org where features are specified by product/design and shipped **end to end** — not scoped down to an MVP slice — typically a product company's main codebase. In this mode `timeline_budget` is `null` (or carries only `hard_deadline` when an external commitment date exists), the MVP/timeline-discipline questions are skipped, and Success Criteria describe the full feature. Set by `/sdd-shape` (repo profile or explicit user statement); `/sdd-prd` copies it through. A user explicitly asking for an MVP overrides the repo default back to `mvp` for that session.
- **`timeline_budget.mvp_weeks`** (greenfield) / **`timeline_budget.delivery_weeks`** (brownfield) — integer week count for the first shippable version / change. Applies in `mvp` mode only. Three weeks of after-hours work is a good default target — short enough to maintain momentum, long enough to build something real. Longer timelines are valid when the team has acknowledged the sustained-effort cost up front. In `product-feature` mode these keys are absent (`timeline_budget: null`).

Stack-shaped concerns — team composition, language preferences, technology avoid-lists, deployment mode, region, budget tier, CI/CD shape — are intentionally absent from this frontmatter. They belong to the tech-stack-selection step that runs after `/sdd-prd` and are gathered there. If `/sdd-shape` captures forward-looking notes about them, those notes live in `shape-notes.md` body, not in PRD frontmatter or sections.

Example (minimal but valid):

```yaml
---
project: 'Recipe Fridge'
version: 1
status: draft
created: 2026-05-03
context_type: greenfield
product_type: web-app
target_scale:
  users: small
  qps: low
  data_volume: small
timeline_budget:
  mvp_weeks: 3
  hard_deadline: null
  after_hours_only: true
---
```

# Required PRD sections (in order)

A conforming PRD contains a set of `##`-level headings determined by `context_type`. Greenfield uses 10 sections; brownfield uses 11 sections. Section names are the contract — downstream parsers split on them. Subsection (`###`) structure is documented per section below.

Entities, fields, and their lifecycles are intentionally NOT a PRD concern. They emerge from Functional Requirements and User Stories (which name the nouns the product manipulates) and are pinned down later — during stack selection and implementation planning. A PRD that ships with a column-level data model has already over-committed.

# Greenfield PRD Sections (10 sections)

## Vision & Problem Statement

Two paragraphs max. First paragraph: the **specific** pain (named user, named situation, named cost). Second paragraph: the insight that makes this PRD worth writing — what does the team understand that competitors / status-quo solutions don't.

No marketing language. No "we believe" / "we envision" framing. State the pain and the insight as facts.

## User & Persona

One primary persona. Name, role, context, the moment they reach for this product. If a secondary persona exists, mark it `### Secondary persona` and keep it short — the MVP serves the primary.

## Success Criteria

Exactly three subsections, in this order:

```markdown
### Primary

- One or two outcomes that prove the product worked. Measurable.

### Secondary

- Outcomes that would be nice but aren't sufficient on their own.

### Guardrails

- Things that must NOT break (privacy, performance floor, UX cost). Failure here is a regression even if Primary holds.
```

## User Stories

Each story is `### US-NN: <Title>` (NN is a zero-padded two-digit index starting at 01) with a Given/When/Then acceptance-criteria block:

```markdown
### US-01: User adds a recipe from fridge contents

- **Given** a logged-in user with at least one fridge item
- **When** they tap "What can I cook?"
- **Then** they see a ranked list of recipes whose ingredients match their fridge

#### Acceptance Criteria

- Top recipe match must use ≥ 80% of selected fridge items
- Empty fridge shows an explanatory empty-state, not a 0-result list
- ...
```

## Functional Requirements

Each FR is a single line in this exact format:

```
- FR-NNN: [Actor] can [capability]. Priority: must-have | nice-to-have
```

`NNN` is a zero-padded three-digit index. Group thematically with `###` subheadings (e.g., `### Authentication`, `### Recipe matching`) when there are more than ~6 FRs.

`must-have` is binding for the MVP; `nice-to-have` is explicitly out of MVP scope and noted as such in `## Non-Goals` if it would otherwise be assumed.

A note about a requirement that is not its definition (dropped, deferred, out of the MVP) must not start with the ID. A line that starts with the ID and a colon defines that ID, and a list item that starts with the ID in any other way is reported as malformed when the PRD has no definition for it. Put the ID later in the line: `- Not in the MVP: FR-003.` or `- Dropped: FR-009.`

If `/sdd-shape` ran a Socratic round, each FR may carry a `> Socratic:` blockquote underneath capturing the strongest counter-argument and the user's resolution.

## Non-Functional Requirements

Bulleted. Each NFR is a property an outside observer — a user, an operator, a regulator — can measure without inspecting the implementation. Pair the property with a _measurable_ target where one exists (prefer `< NUMBER UNIT` / `≥ NUMBER UNIT` over qualitative words); binary properties ("no X leaves Y") are also valid.

Do not name mechanism, enforcement strategy, runtime location, or UI affordance. "Per IP", "client-side", "via streaming", "with a spinner", "in the cache" all describe _how_ the property is achieved and belong to downstream design. The NFR says **what must be true at the product's outer boundary**; downstream picks the means.

Examples:

- A learner sees acknowledgement of any input within 200 ms, and continuous visible progress during any operation that takes longer than two seconds.
- A failed login does not lock out a legitimate user who mistypes their password three times in a row, but credential-stuffing at scale is rejected before reaching the auth check.
- Source text submitted for processing leaves no trace in operator-accessible storage after the request that consumed it completes.
- The product remains usable on the latest two major versions of the four mainstream desktop browsers.

## Business Logic

**One sentence first.** A single declarative sentence that captures the domain rule that makes this product non-trivial. If you cannot write this sentence, the product is empty CRUD and the PRD is hollow.

After the one-sentence rule, supporting paragraphs (≤ 3) explain: what inputs the rule consumes (as user-facing inputs, not system components), what its output is, and how the user encounters it in the product flow. Do NOT name the components or actors that _perform_ the computation ("the LLM does X", "the SRS library decides Y") — those are downstream architecture choices, not domain rule. State the rule as if the implementation were unknown.

If `/sdd-shape` flagged the empty-CRUD anti-pattern and the user accepted the warning, this section still exists with the user's chosen domain rule. If they overrode without choosing one, the section reads `# TODO: domain rule — see Open Questions` and `## Open Questions` carries an entry naming the gap.

## Access Control

Who is allowed to do what. Even single-user local apps need this section — write `Single user; no auth; data lives on-device only.` and move on. The section existing matters.

If multi-user: roles, role → capability matrix, sign-up vs sign-in behavior, what happens when an unauthenticated user hits a gated route.

## Non-Goals

Explicit list of things this MVP does NOT do, with one-line rationale each. Strong non-goals prevent scope creep. Weak ("not building a mobile app yet") is fine for nice-to-haves; load-bearing ("never sync to cloud — this is a local-first product") is critical.

This section covers _both_:

- **Functional non-goals** — capabilities the MVP explicitly will not provide (e.g., "no manual flashcard creation", "no team workspaces", "no PDF import").
- **Non-functional non-goals** — quality dimensions the MVP explicitly will not aim for (e.g., "no offline-first guarantee", "no multi-region SLA", "no compliance certification beyond baseline GDPR").

Technology avoids ("avoid: PHP", "avoid: monorepo") are NOT non-goals — they describe _how_ the product is built, not what it does. They belong with the tech-stack-selection step downstream, alongside the rest of the runtime concerns. Scope decisions framed as avoids ("avoid: building our own recommendation algorithm", "avoid: running a local LLM") DO belong here as functional non-goals — they shape the product surface, not the implementation stack.

## Open Questions

Numbered list. Each entry names what's unknown, who needs to resolve it, and the latest acceptable resolution date if any. The `/sdd-prd` skill ALWAYS routes captured uncertainty here verbatim — it never invents domain decisions to fill gaps.

```markdown
1. **What is the one-sentence business rule?** — TBD by user. Block: yes (PRD is hollow until resolved).
2. **What's the canonical recipe data source?** — Owner: user. By: 2026-05-10.
```

# Brownfield PRD Sections (11 sections)

When `context_type: brownfield`, the PRD uses delta-framing: sections describe what changes, not the full system. The brownfield template replaces the 10 greenfield sections with 11 sections optimized for describing changes to an existing system.

## Current System Overview

What exists now: key architecture, tech stack, user base, core functionality. This section has no greenfield equivalent — it establishes the baseline that all subsequent sections describe changes against. Unlike the greenfield "stack openness" rule, this section MAY name specific technologies because it describes reality, not a choice.

Required content:

- System purpose (one sentence)
- Key architecture (monolith, microservices, serverless, etc.)
- Tech stack (languages, frameworks, databases, infrastructure)
- Current user base (who uses it, rough scale)
- Core functionality (what it does today)

## Problem Statement & Motivation

What's wrong or missing, and why now. Delta-framed: focuses on the gap between current state and desired state. This replaces the greenfield `## Vision & Problem Statement`.

Required content:

- The specific pain or gap (named user, named situation)
- Why this change is needed now (trigger event, business pressure, user feedback)
- What the current workaround is (if any) and its cost

## User & Persona

Who is affected by this change. For brownfield, emphasize existing users whose experience changes, plus any new users this change enables. Same structure as greenfield but delta-framed.

## Success Criteria

Same structure as greenfield: `### Primary` / `### Secondary` / `### Guardrails`. For brownfield, guardrails should explicitly include existing behavior that must not regress.

## User Stories

What changes for the user. Delta-framed: Given/When/Then describes the new behavior, with explicit notes on what was different before. Same `### US-NN:` format as greenfield.

## Scope of Change

What's being added, modified, removed, or kept. Explicit delta: each item is a functional requirement with an ID, a change tag and a priority, so the roadmap can reference it and requirement tracing can check it. Each Scope of Change item is a single line in this exact format:

```
- FR-NNN: [new|modified|removed|preserved] [Actor] can [capability]. Priority: must-have | nice-to-have
```

`NNN` is numbered and grouped with `###` subheadings exactly as greenfield FRs are (see `## Functional Requirements` above). The four tags:

- `[new]` — a capability the system does not have yet. Example: `- FR-001: [new] Customer can save a basket for later. Priority: must-have`
- `[modified]` — an existing capability whose behaviour changes; say what it was and what it becomes. Example: `- FR-002: [modified] Customer can pay by card in one step (was: two steps). Priority: must-have`
- `[removed]` — an existing capability this change takes away; describe the removed capability, so review can check it is gone. Example: `- FR-003: [removed] Customer can no longer pay by cheque. Priority: must-have`
- `[preserved]` — existing behaviour that must not break. It is the brownfield equivalent of a defensive FR and is must-have by default, because a guardrail is not optional. Example: `- FR-004: [preserved] Customer can see their order history. Priority: must-have`

The change tag always comes right after `FR-NNN: `, never before the ID. A line such as `- [new] FR-001: …` does not define the requirement and is reported as `id-malformed` (see `requirement-tracing.md`). The rule for notes in `## Functional Requirements` applies here too: a note about a requirement must not start with its ID. A `> Socratic:` blockquote may follow an item as it may follow a greenfield FR.

This replaces the greenfield `## Functional Requirements`.

**PRDs written before this format.** A brownfield PRD whose Scope of Change items have no IDs (`- [new] Staff discount`) stays valid but untraced: the roadmap can't reference its items and requirement tracing reports the project as untraced. To trace it, run `/sdd-prd` again from the project's shape-notes and choose the versioned save (`prd-vN.md`); the new version adds the IDs.

## Constraints & Compatibility

Backward compatibility, data migration, existing integrations, preserved behavior. The brownfield-specific section that makes preservation explicit.

Required content:

- Backward compatibility requirements (API contracts, data formats, URLs)
- Data migration needs (schema changes, data backfill, rollback plan)
- Existing integrations that must continue working
- Preserved behavior (explicitly named — what must NOT change)

## Business Logic Changes

Domain rule additions or modifications. NOT the full domain model — only the delta. If the change is infrastructure-only (no domain logic change), state that explicitly: "No domain logic change. This is an infrastructure/technical change."

For modifications: state the current rule first, then the change.

## Access Control Changes

Permission changes, if any. If no changes: "No access control changes — current model preserved." If changes: describe what's changing and what's preserved.

## Non-Goals

What this change is explicitly NOT doing. Critical for brownfield: explicitly names existing system aspects that are out of scope for this change. Same structure as greenfield (functional and non-functional non-goals).

## Open Questions

Same structure and rules as greenfield. Numbered list with owner and resolution date.

# shape-notes.md checkpoint format

`/sdd-shape` writes `$CONTEXT_ROOT/foundation/<project-slug>/shape-notes.md` (legacy: `context/<app>/foundation/<project-slug>/shape-notes.md`; see "Output paths" above) with a frontmatter `checkpoint:` block that drives resume behavior. The block's shape is fixed; the body of `shape-notes.md` (the captured discussion, draft FRs, draft user stories) is freeform and may evolve.

```yaml
---
project: <string> # mirrors PRD frontmatter; set in Step 0.6 (names the subfolder), refinable later
context_type: <enum> # greenfield | brownfield — set during Step 0.7, load-bearing for /sdd-prd routing
delivery_mode: <enum> # mvp | product-feature — mirrors PRD frontmatter; set from repo profile or user statement
created: <YYYY-MM-DD>
updated: <YYYY-MM-DD> # bumped at every phase-end write
checkpoint:
  current_phase: <integer> # 1..6 during a session, 7 during cross-check, 8 when finalized
  phases_completed: [<integer>, ...] # e.g. [1, 2, 3]
  gray_areas_resolved: # list of decisions surfaced and resolved
    - topic: <string> # e.g. "auth strategy"
      decision: <string> # e.g. "passwordless email; no social"
  frs_drafted: <integer> # count of FR-NNN entries currently in shape-notes.md
  quality_check_status: <enum> # pending | warned | accepted
---
```

`current_phase` semantics:

- `1..6` — discovery phases (Vision, Persona & Access, MVP, FRs, Business logic & Data, Stack openness).
- `7` — closing cross-check in progress.
- `8` — finalized; ready for `/sdd-prd`.

`quality_check_status` semantics:

- `pending` — cross-check not yet run.
- `warned` — cross-check ran, gaps surfaced, user accepted override. The body lists gaps under `## Quality cross-check` so `/sdd-prd` can mirror them into `## Open Questions`.
- `accepted` — cross-check ran, no gaps.

On re-entry, `/sdd-shape` reads `current_phase` and `phases_completed` and resumes at the next unfinished phase. The skill MUST NOT replay completed phases on resume — only summarize them.

# How `/sdd-shape` and `/sdd-prd` use this doc

- `/sdd-shape` creates the project subfolder `$CONTEXT_ROOT/foundation/<project-slug>/` (legacy: `context/<app>/foundation/<project-slug>/`) (Step 0.6) and writes `shape-notes.md` into it. It auto-detects context type (greenfield vs brownfield) and writes `context_type` into shape-notes.md frontmatter. It produces `shape-notes.md` whose body anticipates the PRD sections (10 for greenfield, 11 for brownfield); it captures decisions in the order PRD will need them. For brownfield, the body includes `## Current System` and `## Constraints & Preserved Behavior` sections, and writes each brownfield FR in the Scope of Change format above, with its ID, change tag and priority. It writes the `checkpoint:` block per the format above and validates `quality_check_status` is set before signaling done. Forward-looking notes for downstream chain steps (tech-stack-selection / stack-assessment, longer-term technical roadmap) may live in `shape-notes.md` body under explicitly-named blocks — but they are NOT part of the PRD schema and do not flow into PRD frontmatter or sections.
- `/sdd-prd` reads `shape-notes.md` from a project subfolder (or a user-supplied notes file), writes `prd.md` as a sibling in that same subfolder, determines `context_type` from frontmatter (or auto-detects from cwd if absent), maps captured content into the correct section list (10 greenfield / 11 brownfield) in order, carries every brownfield FR into `## Scope of Change` with its ID, change tag and priority, and routes any captured gaps verbatim into `## Open Questions`. Frontmatter fields it cannot fill from input become `# TODO: <field-name> — see Open Questions` placeholders, and a matching numbered entry lands in `## Open Questions`. Content that sits outside the PRD schema (forward-looking notes for downstream chain steps) is summarized into the hand-off message — it is NOT copied into PRD.

# Drift detection

If a maintainer renames a PRD section or restructures frontmatter, the failure mode is silent drift between this doc and the skills. The mitigation:

1. Edit this doc first.
2. Grep both skill bodies (`skills/sdd-shape/SKILL.md`, `skills/sdd-prd/SKILL.md`) for the old name; update.
3. Re-run any local skill validators the project provides to confirm the skills still parse.
