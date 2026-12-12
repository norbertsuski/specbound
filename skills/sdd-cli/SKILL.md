---
name: sdd-cli
description: >
  Run the specbound command-line tool that ships with this skill family: list the
  repo's context/ roots with their layout and apps, and print the CLI version (later
  versions also validate context/ folders and report change state). Read-only,
  offline, no telemetry. Use when the user asks to "run the specbound cli",
  "specbound cli", "sdd cli", "run the specbound command", "list context roots",
  "which context roots are there", "uruchom specbound cli", "pokaż katalogi context",
  or when another sdd-* skill needs the CLI. A helper any skill may call, not a step
  in the idea -> PRD -> roadmap -> plan -> implement chain.
---

# sdd-cli — the `specbound` command-line tool

`specbound` is a small command-line tool for the files the `sdd-*` skills read and write. Agents parse its JSON, people read its text, and CI keys on its exit codes.

**What it is:**

- One JavaScript file, `scripts/specbound.mjs` in this skill's folder. It needs only Node.js 22 or later, on macOS or Linux (Windows through WSL). It has no dependencies and needs no `npm install`.
- Offline. It never opens a network connection and collects no usage data.
- Read-only in this version. No command writes, moves or deletes a file.

**What it is not (yet):** it does not validate `context/` folders or report the state of changes. Those commands come in later releases. Until then the skills do that work themselves, as they always have.

The file is generated from `cli/src` in the Specbound repo. Never edit it by hand: change `cli/src` and run `npm run bundle`.

## When invoked directly

When the user asks for the CLI itself ("list context roots", "which specbound version is this"):

1. Find the CLI as `references/running-the-cli.md` says: this skill's own `scripts/specbound.mjs` first, then `specbound` on PATH.
2. Run the command they asked for with `--json`, from the user's project folder, not from this skill's folder. "List context roots" is `roots --json`.
3. Summarise the result in a few lines: each root with its layout and apps, which one is nearest, and any warnings. On exit 2, report `error.message` and what would fix it.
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
- run: specbound roots --json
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

## Output and exit codes

| Exit | Meaning |
|---|---|
| `0` | Success. |
| `1` | A check found problems. No command returns it yet; `validate` will. |
| `2` | The command did not run: an unknown command or option, a bad `--dir`, Node older than 22, an unreadable search folder, or an internal error. Never read it as a pass. |

In text mode, results go to stdout, and errors and warnings to stderr. With `--json`, stdout holds exactly one JSON document, errors included. Every document carries `schema_version` (1 today). An error document looks like this:

```json
{ "schema_version": 1, "command": "roots", "error": { "code": "bad-dir", "message": "--dir 'x' is not a folder" } }
```

`command` is `null` when no valid command was named. Error codes: `unknown-command`, `unknown-option`, `unexpected-argument`, `invalid-option-value`, `usage` (any other argument error), `bad-dir`, `unreadable-start` (the search folder or the current folder cannot be read), `node-too-old`, `internal-error`. Warning codes (`roots`): `unreadable-folder` (skipped), `unreadable-marker` (the marker cannot be read or is not a regular file; layout decided by folder structure, and the message says when that structure is hidden too, so the layout may be wrong). A symlink loop or a folder that cannot be searched is treated as absent, never as an error.
