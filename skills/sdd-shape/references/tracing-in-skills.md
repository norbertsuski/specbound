# Tracing in skills: how the skills write requirement IDs

This is the procedure that the `sdd-*` skills follow to write the requirement-tracing
fields. The format, and every rule for reading it, is in `requirement-tracing.md`.
This file links to those rules and never restates them.

- `/sdd-new`, `/sdd-plan`, `/sdd-research` and `/sdd-frame` follow it when they create
  `change.md`.
- `/sdd-plan` also follows "Backfill and drift" before it plans an existing change.

Everything here runs only in a folder that has opted in. In any other folder, skip
this file: write nothing new, ask nothing new and print nothing new.

It asks a question in only three cases: a Change ID is in several roadmaps, an
existing list differs from the roadmap, or an existing value is invalid. Ask in the
calling skill's voice, in plain words when its audience is `plain` (`plain-mode.md`).

## Is the folder traced

1. Find the marker. For a flat root it is `$CONTEXT_ROOT/.sdd.yml`. For a per-app
   root, where `CONTEXT_ROOT` is `R/<app>`, it is `R/.sdd.yml`, one level up
   (`context-resolution.md`).
2. Read its `tracing` and `tracing_since` keys as `requirement-tracing.md` says
   ("Opt-in" and "Reading files"). The first occurrence counts, and a value may be in
   quotes and followed by a `# comment`.
3. Decide:
   - **No `tracing` key:** the folder is not traced. Stop here.
   - **`tracing: 1` and a valid `YYYY-MM-DD` date in `tracing_since`:** traced. Go on.
   - **Anything else** (a newer version, a missing or bad date, any other value): write
     no field, and print one line with the value and what a check makes of it, such as
     `Requirement tracing: .sdd.yml has tracing: 2 (version-unsupported), so this change gets no requirement list.`

## Find the roadmap item

The Change ID is the name of the change's folder.

1. List the projects in `$CONTEXT_ROOT/foundation/`: every `<slug>/` folder that holds
   a PRD. Never read `foundation/archive/`. Read each project's current PRD as
   `prd-schema.md` defines it ("Current PRD"). A project is traced when that PRD
   defines at least one FR ("Projects, PRDs and roadmaps" in `requirement-tracing.md`).
2. Read the `roadmap.md` of every project that has one, traced or not. Its items are
   the rows of the first table under `## At a glance`, read with the column, cell and
   link rules of "Roadmap" in `requirement-tracing.md`. Skip code blocks and HTML
   comments.
3. Keep the rows whose `Change ID` cell equals the Change ID exactly. When one
   project's roadmap has several such rows, the change gets all of them.
4. Decide the project:
   - **No project has the Change ID:** the change is off-roadmap.
   - **One project has it:** that project.
   - **Several have it:** when `change.md` already has a `project_slug` that names one
     of them, that project. Otherwise ask once which project the change belongs to,
     and list each project's slug and its matching item IDs.

## Build the list

This applies only when the project is traced.

1. Take the FR and US IDs written in the `PRD refs` cells of the matching rows, in the
   order they first appear, each one once. The ID rules of `requirement-tracing.md`
   apply: `NFR-001` is not `FR-001`, and `FR-001 to FR-003` names two IDs, not three.
   NFRs and section names are left out.
2. Keep only the IDs that the current PRD defines. For every ID it leaves out, print
   one line that names it as a roadmap problem, such as
   `Roadmap item S-04 refers to FR-099, which prd-v2.md does not define. Fix the roadmap or the PRD. The list leaves it out.`

## Write the fields

Put the keys in the frontmatter of `change.md`, right after `archived_at:` (and after
`app:` when there is one), one key per line. Print the case's line in the skill's
summary.

| Case | Keys | Line to print |
| --- | --- | --- |
| Traced project, at least one ID left | `project_slug: <slug>` and `requirements: [FR-002, US-01]`, the list on one line | `Requirements: FR-002, US-01 (roadmap item S-02 of <slug>)` |
| Traced project, no ID left | `project_slug: <slug>`, `requirements: none` and a reason in double quotes: `requirements_reason: "roadmap item S-02 lists no FR or US"`. When the item lists only IDs that the PRD doesn't define, the reason names them: `"roadmap item S-02 lists only FR-099, which the PRD does not define"` | `Requirements: none (roadmap item S-02 lists no FR or US)` |
| Untraced project | `project_slug: <slug>` only. A check skips a change whose project is untraced | `Requirements: none, because the PRD of <slug> has no FR IDs` |
| Off-roadmap | None | `Requirements: no list, because no roadmap has <change-id>. A tracing check will report this change.` |

When the change gets several items, the reason and the line name all of them, as in
`roadmap items S-02 and S-05`.

## Backfill and drift

`/sdd-plan` runs this on an existing change in a traced folder before it asks its
first question. Read the `requirements` key of `change.md`, of which the first one
counts, and act on what it holds:

- **No key:** run "Find the roadmap item" and "Build the list", write the result as
  "Write the fields" says, and print the case's line. When keys were written, start
  the line with `Added`, as in
  `Added requirements: FR-002 (roadmap item S-02 of notes-app)`. This also gives a
  list to a change created before the opt-in date, because planning it again is the
  time to add one.
- **A list of IDs, or `none` with a reason:** work out what "Find the roadmap item" and
  "Build the list" give now.
  - The same project and the same IDs, in any order: say nothing.
  - The roadmap no longer has the change: keep the fields, and print one line that
    says so.
  - Anything else: show what differs, that is the IDs the roadmap adds, the IDs it no
    longer has, and a different project. Then ask once: update `change.md` to match
    the roadmap (recommended), or keep it as it is. Updating rewrites `project_slug`,
    `requirements` and `requirements_reason` as "Write the fields" says and touches no
    other key. Keeping it is allowed, and a check will report the difference as
    `change-gap` or `change-extra`.
- **`own`:** never change it, and say nothing.
- **Anything else** (an empty list, an entry that is not an FR or US ID, `none` without
  a reason, any other value): say that a check reports it as `requirements-missing`,
  and offer to rewrite it from the roadmap.

## Old copies

Codex and Cursor users copy the `sdd-*` folders by hand. Copies older than 0.9.0 don't
know these keys. They create a `change.md` without a list, which a check reports as
`requirements-missing`, and they leave existing keys and `**Covers**:` lines alone.
Planning such a change with a current `/sdd-plan` adds the list ("Backfill and
drift"), and `/sdd-init --tracing` warns people to re-copy every folder before they
opt in.
