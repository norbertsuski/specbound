---
name: sdd-init
description: Initialize a `context/` directory for the SDD workflow. Accepts an optional target directory (`/sdd-init [dir]`) so teams can place `context/` next to their own code; with no argument it initializes at the repo root. Scaffolds `context/`, a root `README.md` documenting the flat layout, and `.sdd.yml` (`layout: flat`). Also asks the operator's audience preference and records it in a gitignored, per-operator `.sdd.local.yml` (never committed). With `--tracing` (`/sdd-init [dir] --tracing`) it also opts the root in to requirement tracing, writing `tracing: 1` and today's `tracing_since` without ever overwriting an existing value. A repo may hold several roots; the entry skills let the user pick which one to work in.
---

# /sdd-init — Initialize /context Directory

Scaffold a `context/` directory and its root `README.md`, which documents the flat artifact layout the `/sdd-*` skills follow. Idempotent: the directory, the README, `.sdd.yml`, `.sdd.local.yml`, and `.gitignore` are each independently create-if-absent; re-running on an initialized root is a no-op.

Takes an optional `[target-dir]` argument and an optional `--tracing` flag: `/sdd-init [target-dir] [--tracing]`. Without the flag the skill does exactly what it did before the flag existed. Let `ROOT = <target-dir>/context`, where `<target-dir>` defaults to `.` (so `ROOT = context`). This lets a repo hold multiple roots — one at the repo root, and/or one under any team directory (e.g. `/sdd-init frontend/posting` creates `frontend/posting/context/`). Each root is self-contained; the entry skills discover every root and ask the user which to use (see `../sdd-shape/references/context-resolution.md`).

Per-change folders (`ROOT/{foundation,changes,archive}/`) are **not** created here — they are created lazily the first time `/sdd-shape` (or `/sdd-plan`) writes an artifact into this root. `/sdd-init` only lays down the root so the conventions have a home and a place to be documented.

This skill is the explicit entry point for users who want to scaffold the workflow conventions up-front. It is NOT a precondition for the other skills — they self-bootstrap their own folders on demand.

## Process

### Step 0: Resolve `ROOT`

Read the optional `[target-dir]` argument and the optional `--tracing` flag, in either order. Set `ROOT = <target-dir>/context` (default `<target-dir>` = `.`, so `ROOT = context`).

### Step 1: Scaffold `ROOT`

If the directory exists, leave it untouched and note `present`. Otherwise create it with `mkdir -p "$ROOT"` and note `created`.

Then check whether `ROOT` is a legacy per-app root (`ROOT/<app>/foundation/…`). This skill never converts one to flat, because the other skills would then look for its artifacts in the wrong place. The root is per-app when this prints `per-app`:

```bash
if ! grep -qE '^layout:' "$ROOT/.sdd.yml" 2>/dev/null && [ ! -d "$ROOT/foundation" ] &&
  [ -n "$(find "$ROOT" -mindepth 2 -maxdepth 2 -type d \
    \( -name foundation -o -name changes -o -name archive -o -name estimates \) \
    -not -path "$ROOT/changes/*" -not -path "$ROOT/archive/*" -not -path "$ROOT/estimates/*")" ]
then echo per-app; else echo flat; fi
```

### Step 2: Scaffold `ROOT/README.md`

If `ROOT/README.md` exists, leave it untouched and note `present`. If `ROOT` is per-app, don't write one, because the content below describes the flat layout; note `skipped`. Otherwise write it with this canonical content (embedded inline — no separate template file):

```
# Context — Spec-Driven Development artifacts

Artifacts produced by the `/sdd-*` skills live here, in a flat layout:

    context/
    ├── foundation/         # cross-change living docs
    │   └── <project-slug>/ # shape-notes.md, prd.md, roadmap.md per project/feature
    ├── estimates/          # /sdd-estimate results for requests not yet approved
    ├── changes/            # in-flight changes (<change-id>/: change.md, plan.md, …)
    └── archive/            # completed changes, moved here on archive

A repo may contain several `context/` roots — one at the repo root and/or one
under any team directory (`/sdd-init frontend/posting` creates
`frontend/posting/context/`). Each root is self-contained and flat, and is
marked by its own `.sdd.yml` (`layout: flat`). The `/sdd-*` entry skills
discover every root in the repo and ask which one to use before writing
anything, so teams can keep their artifacts next to their own code instead of
sharing one root. Legacy workspace-partitioned roots created by older versions
of this skill (a per-workspace subfolder under `context/`, no `layout:` key)
remain readable — the entry skills still resolve the workspace subfolder and
operate on them as before.

## The four kinds

- **foundation/** — cross-change living documents (product requirements, roadmap,
  tech-stack, glossary, lessons). Edit-in-place; when a doc is fully superseded, move it to
  `foundation/archive/YYYY-MM-DD-<doc>.md`. Shape/PRD/roadmap outputs are grouped per
  project/feature in a `<project-slug>/` subfolder.
- **estimates/** — one file per request sized by `/sdd-estimate`, before anyone decided to build
  it, plus `calibration.md` with how long finished work really took.
- **changes/** — in-flight changes, one folder per change at `changes/<change-id>/`,
  identified by a `change.md` identity file. Holds research, frame, plan, reviews. Created
  via `/sdd-plan` (or `/sdd-new`).
- **archive/** — completed changes, moved here from `changes/` when archived. Read-only by
  convention; skills refuse to write here.
```

### Step 2.5: Record the layout marker, and resolve the operator's audience preference

Two separate files, two separate concerns:

- `ROOT/.sdd.yml` — **committed**, shared by the whole team. Marks this root as flat
  (`layout: flat`). It may also hold the optional tracing keys defined in
  `../sdd-shape/references/requirement-tracing.md`. This step never touches them; only Step 2.6
  writes them, and only with `--tracing`. No `audience:` key belongs here.
- `ROOT/.sdd.local.yml` — **gitignored**, per-operator. Records which voice (`plain` or
  `technical`) this individual operator wants, per the audience resolution contract in
  `../sdd-shape/references/plain-mode.md`. Each teammate answers this once, in their own clone;
  it is never shared or committed.

**`ROOT/.sdd.yml` (layout marker).** Idempotent:

- If absent, create it fresh (see template below). On a per-app root (Step 1), write only the
  comment `# Set by /sdd-init. No layout key: this is a legacy per-app context root.`, so the
  root can be discovered and still resolves as per-app.
- If it already exists and has `layout:`, leave it untouched and note `present`. If it also
  still carries a stale `audience:` key from an older version of this skill, drop that key
  (audience now lives only in `.sdd.local.yml`) while leaving `layout:` and any other content
  alone.
- If it exists but is missing `layout:` (a root written by an even older version of this
  skill), backfill just that key. On a per-app root, never add `layout:`; note `present`.

```yaml
# Set by /sdd-init. layout: flat marks this as a flat context root (see
# ../sdd-shape/references/context-resolution.md). Audience preference lives in
# the gitignored .sdd.local.yml next to this file, not here — see
# skills/sdd-shape/references/plain-mode.md.
layout: flat
```

**`ROOT/.sdd.local.yml` (per-operator audience).** Idempotent, independent of the step above:

- If `ROOT/.sdd.local.yml` already exists with an `audience:` value, leave it untouched and
  note `present` — don't re-ask.
- Otherwise ask the operator one plain question (use the host's interactive-question tool):

  Ask the user: "Who will mostly be using this workflow?" with options:

  - "Developers (Recommended)" (description: "Full technical workflow — schemas, requirements, stack choices, and git are all shown.")
  - "Non-technical people, e.g. product owner / project manager" (description: "Plain-language workflow. Technical decisions are handled for you and flagged for a developer to review. You'll go from an idea to a merge request a developer reviews.")

  Map "Developers" → `technical`; the other option → `plain`. Before writing, ensure
  `ROOT/.gitignore` exists and contains a line `.sdd.local.yml` — create the file if absent, or
  append the line if the file exists but lacks it (skip if already present, so re-runs don't
  duplicate the line). Then write `ROOT/.sdd.local.yml`:

  ```yaml
  # Set by /sdd-init. Per-operator preference — gitignored, never committed.
  # Each teammate answers this once in their own clone. See
  # skills/sdd-shape/references/plain-mode.md.
  audience: <plain|technical>
  ```

`audience` in `.sdd.local.yml` is this operator's voice preference for this root. Every
audience-aware skill reads it the same way (and asks once, saving the answer here, if it is
missing) — it is never overridden by, or copied into, a committed artifact. See the audience
resolution order in `../sdd-shape/references/plain-mode.md`.

### Step 2.6: Opt in to requirement tracing (only with `--tracing`)

Without `--tracing`, skip this step: write no tracing key and print nothing about tracing.

With it, the marker is `ROOT/.sdd.yml`, which Step 2.5 has just made sure exists. The keys and
their meaning are defined in `../sdd-shape/references/requirement-tracing.md` ("Opt-in"). A
per-app root takes the same two keys in the same file, one level above each app's
`CONTEXT_ROOT`, and never gets a `layout` key (that would make it flat).

Read the top-level `tracing` and `tracing_since` keys. Read them as the contract's "Reading
files" says: the first occurrence counts, a value may be quoted and may be followed by a space
and a `# comment`, and an empty value or `null` for `tracing` is an invalid value.

```bash
grep -m1 -E '^tracing:' "$ROOT/.sdd.yml"; grep -m1 -E '^tracing_since:' "$ROOT/.sdd.yml"
```

- **Neither key:** add both, with today's date. Make sure the file ends with a newline first,
  then append:

  ```bash
  [ -n "$(tail -c1 "$ROOT/.sdd.yml")" ] && echo >> "$ROOT/.sdd.yml"
  printf 'tracing: 1\ntracing_since: %s\n' "$(date +%Y-%m-%d)" >> "$ROOT/.sdd.yml"
  ```

  Note `added`.
- **`tracing: 1` and a valid `YYYY-MM-DD` date in `tracing_since`:** the root is already opted
  in. Change nothing and note `present`.
- **Anything else:** never change an existing `tracing` or `tracing_since` key, and never add
  the missing one of the pair, because the date decides which changes are exempt. Leave the file
  as it is, note `left unchanged`, and say what a tracing check makes of it:
  - `tracing: 1` with `tracing_since` missing or not a valid date: `opt-in-invalid`, and nothing
    else is checked. Fix the date by hand.
  - `tracing` a whole number above 1: `version-unsupported`, a newer format than these skills
    know. Nothing is checked with version 1 rules.
  - Any other `tracing` value (`yes`, `true`, `0`, empty, `null`): `opt-in-invalid`.
  - `tracing_since` without `tracing`: the root is not traced (`folder-untraced`). Add
    `tracing: 1` by hand only if that date is the day the root really opted in.

### Step 3: Print summary

Print a status block using the resolved `ROOT`, e.g.:

```
frontend/posting/context/                [created|present]
frontend/posting/context/README.md       [created|present]
frontend/posting/context/.sdd.yml        [created|present]  (layout: flat)
frontend/posting/context/.sdd.local.yml  [created|present]  (audience: <plain|technical>, gitignored)
frontend/posting/context/.gitignore      [created|present]  (contains .sdd.local.yml)
```

(With no target-dir argument, `ROOT` is simply `context/`. On a per-app root, print `(per-app, no layout key)` on the `.sdd.yml` line.)

With `--tracing`, add one line for the opt-in, e.g.:

```
frontend/posting/context/.sdd.yml        [added|present|left unchanged]  (tracing: 1, since 2026-12-13)
```

For `left unchanged`, print the values found and the meaning from Step 2.6 instead of a date.
When the root is opted in (`added` or `present`), follow the status block with:

- "Requirement tracing is on since `<tracing_since>`. Changes created on or before that date
  are exempt. Changes created after it get a requirement list, which the `sdd-*` skills write
  for you."
- One warning: "If anyone runs these skills from Codex or Cursor, re-copy every `sdd-*` folder
  there before creating changes in this root. Copies older than 0.9.0 don't write requirement
  lists, so a tracing check reports their changes."

Then a one-paragraph guide on the layout and where to look next:

- This root is flat: `ROOT/{foundation,changes,archive}/`. For a per-app root, say instead that it keeps its `ROOT/<app>/{foundation,changes,archive}/` layout, that the entry skills ask which app to use, and read `ROOT` in the next two points as `ROOT/<app>`. A repo may have several roots; run `/sdd-init [dir]` again under another team directory to add one.
- Run `/sdd-shape` to start a new project/feature — it discovers the available roots (asking which to use if there's more than one), then creates `ROOT/foundation/<project-slug>/` lazily and shapes into it.
- `/sdd-plan` creates `ROOT/changes/<change-id>/` for a single change; archiving moves a completed change to `ROOT/archive/`.

Stop. Do not chain into `/sdd-shape` or any other skill; the user runs those when they have something to do.

## Notes

- **Idempotent.** Re-running `/sdd-init` on an initialized root is a no-op (with a status print). It must never overwrite existing content. With `--tracing`, the first run adds the two tracing keys and every later run changes nothing.
- **Folders are lazy.** `/sdd-init` does not pre-create `ROOT/foundation/`, `ROOT/changes/`, or `ROOT/archive/`. The entry skills create them (and any per-project subfolder) the first time they write into this root.
- **`lessons.md` and other foundation docs are not scaffolded here.** Those files are owned end-to-end by the skills that read and write them (e.g. `/sdd-lesson`, `/sdd-impl-review`'s triage branches), which self-bootstrap them under `ROOT/foundation/` on first use.
- **`/sdd-init` writes `layout: flat` to `ROOT/.sdd.yml`**, marking this directory as a discoverable flat context root. It writes the tracing keys (`../sdd-shape/references/requirement-tracing.md`) only when asked with `--tracing`, only when neither key is there yet, and never changes an existing one. The file is committed and shared by the whole team. Written once (idempotent; `layout:` is backfilled onto older flat roots that predate it, never onto per-app roots; a stale `audience:` key from an older version of this skill is dropped on the next run). Read by the entry skills to resolve `CONTEXT_ROOT`. See `../sdd-shape/references/context-resolution.md`.
- **`ROOT/.sdd.local.yml` carries the per-operator `audience:` preference** (`plain` | `technical`). It is gitignored and never committed — each teammate answers the audience question once, in their own clone, and the answer stays local to them. `/sdd-init` creates `ROOT/.gitignore` (containing `.sdd.local.yml`) alongside it so the file can never accidentally land in version control. `audience:` here is the sole source of the operator's voice preference — there is no committed override; every audience-aware skill reads it (or asks once if absent). See `../sdd-shape/references/plain-mode.md` for the full audience resolution order.
