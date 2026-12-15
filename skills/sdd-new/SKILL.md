---
name: sdd-new
description: Initialize a new change folder under CONTEXT_ROOT/changes/<change-id> with a change.md identity file
---

# /sdd-new — Start a New Change

Bootstrap a new change folder under `$CONTEXT_ROOT/changes/<change-id>/`, where `CONTEXT_ROOT` is resolved per `../sdd-shape/references/context-resolution.md`. Creates a tiny identity file (`change.md`) and points the user at the next skill.

A "change" is a single unit of work end-to-end — research, planning, implementation, and review all live inside one folder keyed by `<change-id>`.

## Initial Response

When this command is invoked:

1. **Resolve `CONTEXT_ROOT`** per `../sdd-shape/references/context-resolution.md`: run discovery, then either inherit the root from an input path (when the argument is a path-style reference under a discovered root — see "Argument Parsing" below), or present the pick (pre-selecting the root nearest cwd) and let the user confirm. This sets `CONTEXT_ROOT` to a flat root or a resolved `root/<app>` for a legacy root. If no root is discovered, offer to run `/sdd-init` per the reference's "None found" step, then re-run discovery. Every path in the rest of this skill is relative to the resolved `CONTEXT_ROOT`.

2. **Check if any argument was provided**:
   - If an argument was provided, parse it (see "Argument Parsing" below) and proceed to "Validation"
   - If NO argument was provided, respond with the following message and **STOP**:

```
I'll create a new change folder. Please provide a change-id (kebab-case slug):

Examples:
  /sdd-new context-dir-restructure
  /sdd-new oauth-login add Google sign-in so users skip the email-password step
  /sdd-new @$CONTEXT_ROOT/changes/oauth-login/

The first token becomes the change-id. Anything after it is freeform intent — used to write a richer title and to pick the next-step suggestion. Path-style references (with or without a leading `@`) are accepted; the last path segment is used as the change-id.

The change-id must be:
- kebab-case (lowercase letters, digits, hyphens; no leading/trailing hyphen, no double hyphens)
- unique across `$CONTEXT_ROOT/changes/` and `$CONTEXT_ROOT/archive/`
```

Then **wait** for the user to provide an argument.

## Argument Parsing

Split the raw argument string on the first run of whitespace:

- **First token** = the change-id reference. Normalize it:
  1. Strip a leading `@` if present (`@$CONTEXT_ROOT/changes/feature-x/` → `$CONTEXT_ROOT/changes/feature-x/`).
  2. Strip a trailing `/` if present.
  3. If the result contains `/`, take the last non-empty path segment (`$CONTEXT_ROOT/changes/feature-x` → `feature-x`).
  4. The result is `<change-id>`.
- **Everything after the first token** = freeform intent. May be empty. May be a sentence or a paragraph. **Do not** treat it as a literal title to insert verbatim.

Examples:

| Raw input                                                                 | `<change-id>`                             | Intent                                     |
| -------------------------------------------------------------------------- | ----------------------------------------- | ------------------------------------------ |
| `feature-x`                                                               | `feature-x`                               | (empty)                                    |
| `oauth-login add Google sign-in for faster onboarding`                    | `oauth-login`                             | `add Google sign-in for faster onboarding` |
| `@$CONTEXT_ROOT/changes/oauth-login/`                                     | `oauth-login`                             | (empty)                                    |
| `@$CONTEXT_ROOT/changes/oauth-login/ revisit the token-refresh edge case` | `oauth-login`                             | `revisit the token-refresh edge case`      |
| `My Feature add OAuth`                                                    | `My Feature` (will fail kebab-case check) | `add OAuth`                                |

## Validation

Before creating anything:

1. **kebab-case check**: `<change-id>` must match `^[a-z][a-z0-9]*(-[a-z0-9]+)*$` (starts with a letter, segments of lowercase + digits separated by single hyphens, no leading/trailing hyphen, no double hyphens).

   - On failure, print: `error: change-id "<id>" is not kebab-case. Use lowercase letters, digits, and single hyphens only (e.g., "oauth-login", not "OAuth Login").` and STOP.

2. **Uniqueness check**: the change-id must not be in use by an active or an archived change. `/sdd-archive` prefixes archived folders with the change's `created` date, so match that full prefix — a looser `*-<change-id>` would make `login` collide with an archived `oauth-login`:

   ```bash
   find "$CONTEXT_ROOT/changes" "$CONTEXT_ROOT/archive" -mindepth 1 -maxdepth 1 -type d \
     \( -path "$CONTEXT_ROOT/changes/<change-id>" -o -path "$CONTEXT_ROOT/archive/[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]-<change-id>" \) 2>/dev/null
   ```

   Any output is a collision. Either parent folder may be missing (both are created lazily); a missing folder holds no collisions.

   - On collision, print: `error: change "<id>" already exists at <path>. Pick a different change-id or work inside the existing folder.` and STOP. If `<path>` is under `archive/`, print `error: change-id "<id>" was already used by the archived change at <path>. Pick a different change-id.` instead (archived folders are read-only).

## Creation

1. **Requirement list (traced folders only).** Follow `../sdd-shape/references/tracing-in-skills.md`: check whether the folder is traced and, if it is, find the change's roadmap item and build its list. In a folder that is not traced this step does nothing. It asks nothing new, except which project when the Change ID is in several roadmaps. Step 5 writes the fields it gives.
2. Create the folder: `mkdir -p "$CONTEXT_ROOT/changes/<change-id>"`. This also creates `changes/` when this is the first change in the root — `/sdd-init` leaves it to be created lazily.
3. Derive the `<title>`:
   - If the intent string is empty, humanize the change-id: replace hyphens with spaces and capitalize the first letter (e.g., `multi-course-access` → `Multi course access`).
   - If the intent string is non-empty, write a concise human-readable title (≤ 80 chars, sentence case, no trailing period) that captures what the change is about. The intent is _guidance_, not a literal — feel free to rephrase. Don't dump a paragraph into the title.
4. Derive the `## Notes` body:
   - If the intent string is empty, emit the hint comment: `<!-- Free-form notes for this change: links, ad-hoc context, decisions that don't belong in research/frame/plan. -->`
   - If the intent string is non-empty, drop it verbatim as the Notes body — the user's words are the seed. Do not also emit the hint comment in that case (the user has shown they know what Notes are for).
5. Write `$CONTEXT_ROOT/changes/<change-id>/change.md` with this exact shape (the `<notes-body>` slot is what step 4 produced). Gate `app:` frontmatter on layout per `../sdd-shape/references/context-resolution.md` ("Frontmatter rule"): add `app: <app>` only when `CONTEXT_ROOT` resolved to a **legacy** root; omit it for flat roots. Write the requirement fields from step 1 only in a traced folder, exactly as "Write the fields" in `../sdd-shape/references/tracing-in-skills.md` gives them: the two lines below, `project_slug` alone, `requirements: none` with a `requirements_reason`, or nothing. Omit them in every other folder.

```markdown
---
change_id: <change-id>
title: <title>
status: new
created: <YYYY-MM-DD>
updated: <YYYY-MM-DD>
archived_at: null
app: <app>   # legacy roots only — omit this line entirely for flat roots
project_slug: <slug>            # traced folders only, per step 1 — omit otherwise
requirements: [FR-002, US-01]   # traced folders only, per step 1 — omit otherwise
---

## Notes

<notes-body>
```

`<YYYY-MM-DD>` is today's date (use `date +%Y-%m-%d`).

`status` moves through `new` → `preparing` (frame/research) → `planned` → `plan_reviewed` → `implementing` → `implemented` → `impl_reviewed` → `archived`; later skills write those values, and optional steps may be skipped. See `../sdd-run/references/verification-freshness.md` for what the implementation and review statuses mean and the verification fields a full review adds.

## Next-step suggestion

After successful creation, print a next-step prompt and copy the suggested command to clipboard.

The default next step is `/sdd-plan <change-id>` — most changes go straight to planning. The other two skills are situational: `/sdd-research` when the parsed intent (or the surrounding turn) suggests the change requires meaningful codebase exploration before a plan can be written, and `/sdd-frame` when the intent signals that the framing is suspect — either bug-shape ("fix", "bug", "broken", "why is", "root cause", "regression", "self-diagnosed solution") or scope/design-shape ("should we even", "is this the right", "what's actually broken", "rethink", "challenge the assumption"). Pick the situational option only when the signal is clear; otherwise default to `/sdd-plan`.

```bash
NEXT_CMD="/sdd-plan <change-id>"   # default; see above for when to switch to /sdd-research or /sdd-frame
echo -n "$NEXT_CMD" | pbcopy 2>/dev/null || echo -n "$NEXT_CMD" | clip.exe 2>/dev/null || echo -n "$NEXT_CMD" | xclip -selection clipboard 2>/dev/null || true
```

```powershell
# PowerShell (Windows)
Set-Clipboard $NEXT_CMD
```

Then display:

```
✓ Created $CONTEXT_ROOT/changes/<change-id>/change.md (status: new)
  <Requirements line from step 1 — traced folders only>

Next step:
  → <NEXT_CMD>  (✓ copied to clipboard)

Other options:
  /sdd-research <change-id>   — explore the codebase first (when planning needs grounding)
  /sdd-frame <change-id>      — challenge the framing first (when the symptom and proposed fix are stated as one, or when the right scope to plan is unclear)
```

If no clipboard tool is available (`pbcopy`, `clip.exe`, `xclip`, `Set-Clipboard`), drop the `(✓ copied to clipboard)` annotation but still print the suggestion.

## What this skill does NOT do

- Does not write `frame.md`, `research.md`, `plan.md`, or any other artifact — those come from their respective skills.
- Does not write to any state-file sidecar; the `## Progress` section in `plan.md` is the single source of truth for execution state.
- Does not enforce status transitions — `change.md` is record-only.
- Does not edit the roadmap or the PRD. In a traced folder it reads them to fill the requirement list (step 1).
- Does not choose `requirements: own` or `requirements: none` for a change on no roadmap. It writes no form for such a change and prints the off-roadmap line; `/sdd-plan` settles the form with the person ("Changes on no roadmap" in `../sdd-shape/references/tracing-in-skills.md`).
- Does not create a context root. If none is discovered, it offers `/sdd-init` (see "Initial Response"); only the `changes/` folder inside a resolved root is created on demand.
