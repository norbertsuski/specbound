---
name: sdd-cli
description: >
  Run the specbound command-line tool that ships with this skill family: list the
  repo's context/ roots with their layout and apps, validate context/ folders
  (every requirement with no coverage, IDs that no longer match the PRD or
  roadmap, and files whose shape the skills can't read), show the state of each
  active change with the command to run next, and print the CLI version. Read-only,
  offline, no telemetry. Use when the user asks to "run the specbound cli",
  "specbound cli", "sdd cli", "run the specbound command", "list context roots",
  "which context roots are there", "validate my context folder", "which requirements
  are not covered", "what state are my changes in", "specbound status", "uruchom
  specbound cli", "pokaż katalogi context", "sprawdź folder context", "jaki jest stan
  zmian", or when another sdd-* skill
  needs the CLI. A helper any skill may call, not a step
  in the idea -> PRD -> roadmap -> plan -> implement chain.
---

# sdd-cli — the `specbound` command-line tool

`specbound` is a small command-line tool for the files the `sdd-*` skills read and write. Agents parse its JSON, people read its text, and CI keys on its exit codes.

**What it is:**

- One JavaScript file, `scripts/specbound.mjs` in this skill's folder. It needs only Node.js 22 or later, on macOS or Linux (Windows through WSL). It has no dependencies and needs no `npm install`.
- Offline. It never opens a network connection and collects no usage data.
- Read-only in this version. No command writes, moves or deletes a file.

**Who calls it:** `/sdd-plan`, `/sdd-plan-review` and `/sdd-impl-review` run `validate --change <id>` for the change they work on, as "Running `validate` for one change" in `references/running-the-cli.md` says, and print "Skipped validating this change: …" when the CLI is missing. `/sdd-help` runs `status --json` to report where changes stand, as "Running `status`" in the same file says.

**What it is not:** it reads documents, never code. A `validate` pass means no gaps were found in the documents, not that the code is built. A `status` of `verified` means the documents record a current positive review; the CLI does not rebuild the code's fingerprint to confirm it.

The file is generated from `cli/src` in the Specbound repo. Never edit it by hand: change `cli/src` and run `npm run bundle`.

## When invoked directly

When the user asks for the CLI itself ("list context roots", "validate my context folder", "which specbound version is this"):

1. Find the CLI as `references/running-the-cli.md` says: this skill's own `scripts/specbound.mjs` first, then `specbound` on PATH.
2. Run the command they asked for with `--json`, from the user's project folder, not from this skill's folder. "List context roots" is `roots --json`; "validate my context folder" is `validate --json`; "what state are my changes in" is `status --json`.
3. Summarise the result in a few lines. For `roots`: each root with its layout and apps, which one is nearest, and any warnings. For `validate`: each root's result and tracing state, then errors, then warnings, grouped by file (infos only when asked, except `change-no-behaviour`, which is always mentioned with its message because that holds the reason), then the `note`. For `status`: each change with its state and `next`, then its stale reasons and notes, then the `note`. On exit 2, report `error.message` (or a root's `error.message`) and what would fix it.
4. When the CLI is not available, say why (step 4 of the reference) and how to enable it.

## Running it

**From a skill (the agent's shell):** run the bundle by its path relative to this skill's folder, as `node <this-skill-folder>/scripts/specbound.mjs …`. A skill other than this one finds it as `../sdd-cli/scripts/specbound.mjs` next to its own folder. That works for the Claude Code plugin and for `sdd-*` folders copied into Codex or Cursor, because the bundle travels inside the skill folder. Skills follow `references/running-the-cli.md` for the lookup order, the Node check and the message to print when the CLI is missing.

**From a terminal or CI:** install it once and run `specbound`:

```bash
npm install -g github:norbertsuski/specbound
specbound --version
```

The install downloads the repo and links the same bundled file as the `specbound` command. Nothing is built and no dependencies are installed. To pin a version, add `#<tag-or-commit>` to the URL.

In GitHub Actions, pin a commit (or a release tag) so a later change cannot alter your CI:

```yaml
- uses: actions/setup-node@v4
  with:
    node-version: 22
- run: npm install -g "github:norbertsuski/specbound#<commit-sha>"
- run: specbound validate --json
```

**Updating:** the plugin's copy updates with `/plugin update`. Codex and Cursor copies update when you copy the `sdd-*` folders again. A terminal install updates when you re-run the `npm install -g` line.

## Commands

### `specbound --version [--json]`

Prints the version, for example `0.8.0`. With `--json`: `{ "schema_version": 1, "version": "0.8.0" }`.

### `specbound --help`, `specbound <command> --help`

Prints usage to stdout and exits 0. Running `specbound` with no arguments does the same. Options may go before or after the command name.

### `specbound roots [--dir <path>] [--json]`

Lists every context root (a folder holding a `.sdd.yml` marker) exactly as `../sdd-shape/references/context-resolution.md` defines discovery and layout detection:

- **Search start:** `--dir` when given (exit 2 if it is not a readable folder). Otherwise the nearest folder at or above the current one that contains `.git` (a folder, or a file in a git worktree), else the current folder.
- **Walk:** every `.sdd.yml` under the search start. It never enters `node_modules`, `.git`, `dist`, `build`, `.next` or `coverage`, and never follows symlinked folders. A folder it cannot read is skipped with a warning.
- **Layout:** `flat` when a line of the marker starts with `layout:`, optional blanks and `flat`, or the root has a direct `foundation/` folder. `legacy` otherwise.
- **Apps:** a legacy root's non-hidden subfolders, sorted. Flat roots have none.
- **Nearest:** the deepest root whose parent folder is the current folder or one of its ancestors. When the current folder is inside a root, that root wins. Two roots with the same parent and the current folder in neither: none is marked.

Text output, one line per root, sorted by path:

```
context          flat    (nearest)
posting/context  legacy  apps: assets, listing
```

With no roots it prints `No context roots found under <folder>. Run /sdd-init to create one.` and exits 0. Warnings go to stderr. In text output, control characters in folder names are shown as `\xNN` and a backslash as `\\`, so a name cannot forge a line; JSON output carries the names unchanged.

JSON output:

```json
{
  "schema_version": 1,
  "command": "roots",
  "search_root": "/abs/real/path/of/the/search/start",
  "roots": [
    { "path": "context", "layout": "flat", "apps": [], "nearest": true },
    { "path": "posting/context", "layout": "legacy", "apps": ["assets", "listing"], "nearest": false }
  ],
  "warnings": [{ "code": "unreadable-folder", "path": "locked", "message": "skipped (EACCES)" }]
}
```

`path` is relative to `search_root`, with `/` separators (`.` is the search start itself). `search_root` is a real path, with symlinks resolved and the letter case the file system stores.

**Limits:**

- With no `.git` above the current folder, the search starts at the current folder and walks everything below it, as the reference's `find` does. Run it from a project folder, or pass `--dir`, rather than from your home folder.
- Folder names that are not valid UTF-8 are not supported. On Linux such a folder is skipped with an `unreadable-folder` warning, and roots below it are not listed.

### `specbound validate [--root <path>] [--change <id>] [--dir <path>] [--json]`

Checks context roots against the format contracts and reports what it finds. Read-only. It runs two families of checks:

- **tracing**: the rules of `../sdd-shape/references/requirement-tracing.md`. It reports every requirement with no coverage in the roadmap, a change or a plan, and every ID that no longer matches the PRD or the roadmap. A folder that has not opted in to tracing gets `tracing: not-checked`. It also checks the person-written records under `## Waivers` in a change's `change.md` ("Waivers" in the contract): `waiver-malformed`, `waiver-unknown` and `waiver-duplicate` are errors, each valid record is an info (`requirement-waived` or `requirement-checked`, with its ID), and the `plan-gap` of an ID with a valid `waived` record is a warning. It checks only the records' format, never the code they are about.
- **structure**: the rules of `../sdd-shape/references/context-format.md`, on every root, traced or not. It reports a file whose shape a skill stops on or misreads as an error (a bad `change_id` or `status`, a plan whose `**Depends on**:` names a missing phase, a Progress section that doesn't match the phases), and any other difference from what the skills write as a warning. It reads `change.md`, `plan.md`, each project's `roadmap.md` and current PRD, and `.sdd.yml`; `archive/` is never read.

- **Which roots:** every root that `roots` finds (same search start, same `--dir`), or only the one `--root` names. `--root` must be a folder holding a `.sdd.yml` marker (exit 2, `bad-root`, otherwise); its marker is used whatever the folder is called.
- **Nested checkouts:** without `--root`, a root that lies inside a folder below the search start that holds its own `.git` (a git worktree such as `.claude/worktrees/<name>/`, a nested clone or a submodule) is skipped and listed as a `nested-checkout` warning. It is never checked or counted. `--root` checks it on purpose.
- **One change:** `--change <id>` shows only the findings on that change's files (`changes/<id>/…`, or `<app>/changes/<id>/…` in a per-app root), plus the findings on `.sdd.yml`, which apply to every change, and sets each root's result and the exit code from them. The checks still read the whole root. Only roots that have `changes/<id>/change.md` are reported; when none has it, exit 2 with `change-not-found`.
- **Per-app roots:** the rules run once for each app, and the root gets one result. File names in findings start with the app folder.

Text output, one block per root:

```
context  flat  tracing: fail (v1 since 2026-12-13)  structure: pass
  read: 1 traced project, 0 untraced, 1 roadmap, 2 changes checked, 0 skipped, 0 exempt, 2 plans
  changes/log-out/plan.md
    error  plan-gap  FR-002  No phase of the plan covers FR-002.

A pass means no gaps were found in the documents. It never means that the code is built.
```

The tracing state is `pass`, `fail` or `not-checked`, with `(not opted in)`, `(v1 since <date>)` or `(format vN is newer than this specbound)`. The structure result is `pass` or `fail`. A root that could not be checked shows `tracing: not run  structure: not run` and `could not check: <reason>`. Warnings go to stderr. Names are escaped as in `roots`.

JSON output:

```json
{
  "schema_version": 1,
  "command": "validate",
  "search_root": "/abs/real/path/of/the/search/start",
  "checks": ["tracing", "structure"],
  "change": null,
  "result": "fail",
  "roots": [
    {
      "path": "context",
      "layout": "flat",
      "apps": [],
      "result": "fail",
      "tracing": { "result": "fail", "version": 1, "since": "2026-12-13" },
      "structure": { "result": "pass" },
      "checked": { "projects_traced": 1, "projects_untraced": 0, "roadmaps": 1, "changes_checked": 2, "changes_skipped": 0, "changes_exempt": 0, "plans": 2 },
      "findings": [
        { "check": "tracing", "severity": "error", "code": "plan-gap", "file": "changes/log-out/plan.md", "id": "FR-002", "message": "No phase of the plan covers FR-002." }
      ]
    }
  ],
  "warnings": [{ "code": "nested-checkout", "path": ".claude/worktrees/x/context", "message": "skipped: …" }],
  "note": "A pass means no gaps were found in the documents. It never means that the code is built."
}
```

- `path` is shown as in `roots`; a `--root` outside the search start is shown as an absolute path. `file` is relative to the root (the folder with `.sdd.yml`), with `/` separators. `id` is the FR, US or roadmap item ID, or for a structure finding the phase (`Phase 2`), step number (`2.1`), frontmatter key or section it is about, or `null`. A finding may also carry `line` (1-based), for example where a code block that is never closed starts.
- `check` is `tracing` or `structure`. `severity` is `error`, `warning` or `info`. Codes and their severities are the Results table of `requirement-tracing.md` and the tables of `context-format.md`; a finding is listed once.
- `checked` counts what tracing read: projects with and without FR lines, roadmaps of traced projects, changes checked, skipped (they belong to an untraced project) and exempt (created before the opt-in), and plans.
- `structure.result` is `fail` when the structure check found an error, else `pass`; it is never `not-checked`, so a root that was checked always has a result.
- A root's `result`: `fail` when it has an error, `pass` when something was checked, `not-checked` otherwise, and `error` when it could not be checked. Then the root also has `error: { code, message }` and no findings: `unreadable-file` names the file that can't be read or isn't UTF-8; `unreadable-folder` or `unreadable-marker` means the root's own folder can't be listed or its marker can't be read (the same problem is also in `warnings`).
- The overall `result` is `error` if any root is, else `fail` if any root is, else `pass` if any root is, else `not-checked` (also when no root was found).
- `note` is always the same sentence. Repeat it when you summarise a result: a pass is about the documents, never about the code.

With no roots it prints `No context roots found under <folder>. Run /sdd-init to create one.` and exits 0.

### `specbound status [--root <path>] [--change <id>] [--dir <path>] [--json]`

Shows the state of every active change (a folder under `changes/` that holds `change.md`) and the command to run next. Read-only. The rules are `../sdd-run/references/change-state.md`: the states, the reasons a verification snapshot is stale, and the notes are defined there, not here.

- **Which roots, nested checkouts, `--change`, per-app roots:** exactly as `validate`. `--change <id>` shows only that change; when no root has it, exit 2 with `change-not-found`.
- **States**, in the order the contract evaluates them: `unreadable`, `unplanned`, `plan-invalid`, `ready`, `in-progress`, `needs-triage`, `verified`, `manual-pending`, `needs-verification`.
- **Not checked:** the verification fingerprint (it needs the code and git), merge requests and the project log. `archive/` is never read.

Text output, one block per root, one line per change (name, state, Automated steps done/total, next command), with the next step, stale reasons and notes indented below it:

```
context  flat
  export      in-progress         1/2  /sdd-implement export phase 2
    next step: 2.1 Export works
  log-out     needs-verification  3/3  /sdd-impl-review log-out
    verification: stale (status-not-reviewed: status is not impl_reviewed)
    note: status-behind: the files show more than status says

States are read from the documents. The code's fingerprint is not checked: /sdd-impl-review or /sdd-run rebuild it before they rely on a verified change.
```

A per-app change is shown as `<app>/<id>`. Warnings go to stderr. Names are escaped as in `roots`.

JSON output:

```json
{
  "schema_version": 1,
  "command": "status",
  "search_root": "/abs/real/path/of/the/search/start",
  "change": null,
  "roots": [
    {
      "path": "context",
      "layout": "flat",
      "apps": [],
      "changes": [
        {
          "id": "export",
          "path": "changes/export",
          "state": "in-progress",
          "reason": null,
          "status": "implementing",
          "progress": { "automated": { "done": 1, "total": 2 }, "manual": { "done": 0, "total": 1 } },
          "next_step": "2.1 Export works",
          "roadmap_items": [{ "project": "shop", "id": "S-01" }],
          "verification": { "result": "absent", "verdict": null, "source": null, "fingerprint": "not-checked", "reasons": [] },
          "notes": [],
          "next": "/sdd-implement export phase 2"
        }
      ]
    }
  ],
  "warnings": [],
  "note": "States are read from the documents. The code's fingerprint is not checked: /sdd-impl-review or /sdd-run rebuild it before they rely on a verified change."
}
```

- `path` is the change folder relative to the root (the folder with `.sdd.yml`). `status` is `change.md`'s value, or `null`. `progress` is `null` when there is no plan or no usable Progress. `next_step` is the first pending Automated step, else the first pending Manual one, as `N.M title`.
- `roadmap_items` lists every roadmap row whose `Change ID` is this change, with its project folder and item ID.
- `verification.result` is `current`, `stale` or `absent`; `reasons` lists why it is stale, in the contract's order. `fingerprint` is always `not-checked`.
- An `unreadable` change has a `reason` naming the file and nothing else derived (`progress` and `verification` are `null`). The other changes are still reported.
- A root whose folder or marker, or whose `changes/` folder, can't be read has `error: { code, message }` and no changes, and the command exits 2. A roadmap that can't be read is only a warning (`unreadable-file`): its items are not linked, and every change keeps its state.
- A `review:` path in `verified_source` resolves against the repository you run from (or `--dir`), also when `--root` names a root in another repository: run `status` from inside that repository to read its reviews. A record outside the repository or the change folder (an absolute path, `..`, or a symlink pointing out) counts as missing (`source-missing`).

## Output and exit codes

| Exit | Meaning |
|---|---|
| `0` | Success. |
| `1` | A check found problems: `validate` found at least one error. |
| `2` | The command did not run: an unknown command or option, a bad `--dir` or `--root`, an unknown `--change`, a file `validate` can't read or that isn't UTF-8 (even when another root failed), a root `status` can't read, Node older than 22, an unreadable search folder, or an internal error. Never read it as a pass. |

In text mode, results go to stdout, and errors and warnings to stderr. With `--json`, stdout holds exactly one JSON document, errors included. Every document carries `schema_version` (1 today). An error document looks like this:

```json
{ "schema_version": 1, "command": "roots", "error": { "code": "bad-dir", "message": "--dir 'x' is not a folder" } }
```

`command` is `null` when no valid command was named. Error codes: `unknown-command`, `unknown-option`, `unexpected-argument`, `invalid-option-value`, `usage` (any other argument error), `bad-dir`, `bad-root` (`--root` is not a folder with a marker), `change-not-found` (no checked root has the `--change` ID), `unreadable-start` (the search folder or the current folder cannot be read), `node-too-old`, `internal-error`. A root that `validate` or `status` could not read carries its own `error` with the code `unreadable-file`, `unreadable-folder` or `unreadable-marker`. Warning codes (`roots`, `validate` and `status`): `unreadable-folder` (skipped), `unreadable-marker` (the marker cannot be read or is not a regular file; layout decided by folder structure, and the message says when that structure is hidden too, so the layout may be wrong). `validate` and `status` only: `nested-checkout` (a root inside another git checkout, skipped). `status` only: `unreadable-file` (a roadmap that can't be read or isn't UTF-8; its items are not linked). A symlink loop or a folder that cannot be searched is treated as absent, never as an error.
