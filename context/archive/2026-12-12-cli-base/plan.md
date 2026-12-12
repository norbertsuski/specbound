# CLI Base Implementation Plan

## Overview

Add the toolkit's first application code: a `specbound` command-line tool written in TypeScript, with no runtime dependencies, built into one bundled file. That one file is what Claude Code plugin users, Codex and Cursor copies, terminals and CI all run. This foundation ships `specbound --version` and `specbound roots`, which finds `context/` folders exactly as the skills do. It also fixes the output and exit-code contract that later commands follow, and tests the CLI on Linux and macOS on every pull request.

This is roadmap item F-02 (`context/foundation/sdd-core/roadmap.md`), PRD refs FR-010, FR-016 and Quality requirements. It unlocks S-02 (`specbound validate`) and S-07 (`specbound status`). It settles the item's two unknowns:

- **What a user's machine needs:** Node.js 22 or later, nothing else.
- **How each tool gets the CLI:** the bundle lives in a new `sdd-cli` skill folder, so the plugin and `cp -R sdd-*` copies carry it. Terminals and CI install it with `npm install -g github:norbertsuski/specbound`.

## Current State Analysis

- The repo has no application code, no `package.json` and no `cli/` folder (`CLAUDE.md`, "Layout"). The product is 29 Markdown skills plus shell helpers.
- The only test code is in `scripts/`: two bash validators and `scripts/validate-tracing-samples.py` (from F-01), a Python checker that F-01 says is test-only and is retired once the S-02 CLI passes the same samples.
- Root discovery exists only as prose and a `find` command in `skills/sdd-shape/references/context-resolution.md`. Each skill runs it through the agent's shell.
- CI (`.github/workflows/validate.yml`) runs one job on `ubuntu-latest` with three validators and no language toolchain setup.
- Skills reach Codex and Cursor only as copied folders (`README.md`, "Install for Cursor" / "Install for Codex"), so a CLI outside a skill folder never reaches them.

## Desired End State

- `node skills/sdd-cli/scripts/specbound.mjs --version` prints the plugin version, on macOS and Linux, with no network access and no `node_modules`.
- `npm install -g github:norbertsuski/specbound` puts a `specbound` command on PATH that runs that same file.
- `specbound roots` lists every context root with its layout and apps, and marks the one nearest the current folder, as `context-resolution.md` describes. `specbound roots --json` gives the same in a versioned JSON shape. Neither ever writes a file.
- A new `sdd-cli` skill documents the commands. Its `references/running-the-cli.md` tells later skills how to find and run the CLI and what to say when they can't.
- CI runs typecheck, tests, a bundle-freshness check, an install smoke test and an offline guard on {ubuntu, macos} × {Node 22, newest LTS}. `validate-structure.sh` keeps the versions, the bundle path and the CI job in sync.
- The plugin is at version 0.8.0 with 30 skills.

Verify with the Testing Strategy below. All four phases' automated checks run in CI.

### Key Discoveries:

- Claude Code puts a plugin's top-level `bin/` on the Bash tool's PATH, but claude.ai and Cowork refuse to install a plugin that has one (code.claude.com/docs/en/plugins/components.md, "Executables"). The repo root is the plugin, so adding `bin/` is ruled out.
- `${CLAUDE_PLUGIN_ROOT}` is substituted in SKILL.md bodies but is not set in the Bash tool's environment, and Codex/Cursor copies don't have it. Skills must find the CLI by a path relative to their own folder.
- The F-01 checker decides layout as "marker has `^layout:[ \t]*flat`, **or** the root has a direct `foundation/` folder" (`scripts/validate-tracing-samples.py:419`), and the `two-projects` sample depends on it. `context-resolution.md:38-42` words this as a "confirm by structure" afterthought. The CLI follows the checker, and Phase 2 makes the reference say so.
- A real `.sdd.yml` under `fixtures/` or `skills/` would be offered as a context root, and `validate-structure.sh` check 14 rejects one. Tests must build their folders in a temporary directory.
- Node runs TypeScript directly from 22.18 (type stripping on by default) if the source uses only erasable syntax, so tests can run `.ts` files with `node --test` and no extra runner.
- `validate-structure.sh` section 3 derives the skill count from the folders and requires it in `README.md` and twice in `skills/sdd-help/SKILL.md`.
- OpenSpec ships a Node CLI with 13 runtime dependencies and opt-out telemetry. The PRD forbids usage data leaving the machine, so this CLI has no telemetry at all and no dependencies.

## What We're NOT Doing

- No `validate`, `status`, `new` or `archive` commands (S-02, S-07, S-08), and no stub of them.
- No existing skill calls the CLI yet. Phase 3 writes the reference that S-02 and S-07 wire skills to.
- No publishing to the npm registry, no Homebrew formula, no install script, and no top-level `bin/`.
- No Windows support beyond WSL, and no telemetry of any kind.
- No retiring of `scripts/validate-tracing-samples.py` (that happens in S-02).
- No runtime dependencies. A later slice may add a small pure-JS one if its plan justifies it.
- No changes to the sibling `sdd-pm-toolkit` repo.
- No stopping discovery at nested `.git` boundaries. Worktrees kept inside the repo (for example `.claude/worktrees/*`) show up as extra roots for both the skills' `find` and the CLI. Changing that needs the reference and the CLI changed together, in a later change.
- No limit on how far `roots` walks. With no `.git` above cwd it walks everything under cwd, as the reference's `find` does; a guard for `$HOME` or `/` is a later change. (Added by the implementation review, F10.)
- No support for folder names that are not valid UTF-8. On Linux such a folder is skipped with an `unreadable-folder` warning; `sdd-cli/SKILL.md` documents the limit. (Added by the implementation review, F10.)

## Implementation Approach

Get the build and output contract working first with the smallest command (`--version`), so every later piece runs through the real bundle. Then add `specbound roots`, the first command with real logic, written against `context-resolution.md` and the F-01 checker's layout rule. Then make the CLI discoverable (skill, reference, docs, version bump) and lock it in with CI. Every check runs against the committed bundle, not just the source, because the bundle is what users run.

## Critical Implementation Details

- **One file, three consumers.** `package.json` `bin.specbound` must point at `skills/sdd-cli/scripts/specbound.mjs`, the same committed file that skills and Codex/Cursor copies run. `files` must include it. There must be no script that makes npm prepare a git dependency (`build`, `prepare`, `prepack`, `preinstall`, `install`, `postinstall`) and no `workspaces`, so a git install never downloads devDependencies or builds anything. (The implementation review, F1, found that npm also prepares on `build`; the script is named `bundle`.)
- **Deterministic bundle.** CI rebuilds and fails on any diff, so pin `esbuild` and `typescript` to exact versions with a committed `package-lock.json`, and bake the version from `package.json` into the bundle at build time (no timestamps or absolute paths in the output).
- **Search start for `roots`.** Skills run `find .` from the repo root. The CLI is often run from a subfolder, so it starts at the nearest ancestor containing `.git` (file or folder, so worktrees count), or at `--dir` when given, or at the current folder when there is no `.git`. Otherwise the "nearest root" default could never pick an ancestor root.

## Phase 1: CLI skeleton and build

### Overview

Create the package, the TypeScript source layout, the bundle build and the shared output/exit contract, proven by `specbound --version` and `specbound --help`.

### Changes Required:

#### 1. Package manifest and lockfile

**File**: `package.json`, `package-lock.json`, `.gitignore`

**Intent**: Make the repo root an npm package whose only installed file is the bundle, so `npm install -g github:norbertsuski/specbound` gives a `specbound` command without building anything.

**Contract**: `name` `specbound`, `version` equal to `.claude-plugin/plugin.json` (0.8.0 after Phase 3), `private: true` (blocks accidental registry publish; git installs still work), `type: module`, `bin: { "specbound": "skills/sdd-cli/scripts/specbound.mjs" }`, `files: ["skills/sdd-cli/scripts/specbound.mjs"]`, `engines: { "node": ">=22" }`, no `dependencies`, exact-pinned `devDependencies` (`typescript`, `esbuild`, `@types/node`), and scripts `bundle`, `typecheck`, `test`, `check:bundle`. No `build`, `prepare`, `prepack`, `preinstall`, `install` or `postinstall` script and no `workspaces`: npm prepares a git dependency that has any of them. `node_modules/` is already in `.gitignore`.

#### 2. TypeScript config

**File**: `tsconfig.json`

**Intent**: Type-check the source without emitting, restricted to syntax Node can strip, so tests run `.ts` files directly.

**Contract**: `noEmit`, `strict`, `module`/`moduleResolution` `nodenext`, `target` ES2022 or later, `erasableSyntaxOnly`, `verbatimModuleSyntax`, `allowImportingTsExtensions`; includes `cli/src` and `cli/test`.

#### 3. Entry point, command routing and output contract

**File**: `cli/src/main.ts`, `cli/src/output.ts`, `cli/src/version.ts`

**Intent**: Parse arguments with `node:util` `parseArgs` and route to commands. Put the output and exit rules in one module so every command follows them.

**Contract**:
- `specbound --version` prints the version. `specbound --help` and bare `specbound` print usage to stdout and exit 0.
- Exit codes: `0` success, `1` a check found problems (reserved for S-02 onward; `roots` never returns it), `2` usage or environment error (unknown command or flag, bad `--dir`, Node too old, unreadable start folder).
- Text mode: results go to stdout, errors and warnings to stderr.
- `--json` mode: exactly one JSON document on stdout, also on errors: `{ "schema_version": 1, "command": "<name>", ... }`, or with an `"error": { "code", "message" }` member on exit 2. `--json` with `--version` prints `{ "schema_version": 1, "version": "<v>" }`.
- Before anything else, the entry checks `process.versions.node` and exits 2 with "specbound needs Node.js 22 or later (found <v>)" when it is older.
- The version comes from a constant the build injects from `package.json`.
- `cli/src` imports `node:` builtins as namespaces (`import * as fs from "node:fs"`), never as named imports, so an older Node never fails to link the bundle before the version check runs (a link error would exit 1, which means "check found problems").

#### 4. Build script and committed bundle

**File**: `cli/build.mjs`, `skills/sdd-cli/scripts/specbound.mjs` (generated, committed)

**Intent**: Produce the single file every consumer runs.

**Contract**: esbuild with `bundle`, `platform: node`, `format: esm`, `target: node22`, a `#!/usr/bin/env node` banner and a one-line "generated from cli/src, do not edit" comment, the version injected through `define`, and no minification (so reviewers can read the diff). The output is committed with its executable bit set. `npm run check:bundle` rebuilds in memory and fails if the result differs from the committed file or its executable bit is missing.

#### 5. Unit tests for the contract

**File**: `cli/test/main.test.ts`, `cli/test/helpers.ts`

**Intent**: Prove the exit codes, both output modes and the version, by running the committed bundle as a child process.

**Contract**: `node --test 'cli/test/*.test.ts'` is the `test` script (quoted so Node expands the glob the same way on every OS; a bare directory argument is run as one file and finds no tests). A helper runs the bundle with arguments and a working folder and returns stdout, stderr and the exit code. Cases: `--version` text and JSON, `--help`, bare `specbound`, unknown command (exit 2, both modes), unknown flag (exit 2).

#### 6. Minimal `sdd-cli` skill and skill counts

**File**: `skills/sdd-cli/SKILL.md`, `README.md`, `skills/sdd-help/SKILL.md`, `CLAUDE.md`

**Intent**: The bundle creates `skills/sdd-cli/`, and `validate-structure.sh` treats every `skills/sdd-*/` folder as a skill (§2 SKILL.md, §3 counts, §4 README row and `sdd-help` mention). Make it a valid skill in this phase so every phase's validators stay green. Phase 3 completes it.

**Contract**:
- `skills/sdd-cli/SKILL.md` with the final frontmatter (Phase 3 #1) and a short body: what the CLI is, how to run the bundle by path, and the two commands that exist so far.
- Counts go from 29 to 30: `README.md` (`(30 \`sdd-*\` skills)`, "30 `/sdd-*` skills", a table row `| \`sdd-cli\` |`), `skills/sdd-help/SKILL.md` (`Installed in this repo (30)`, `All 30 commands`, `sdd-cli` in both lists, described as a helper outside the chain), and `CLAUDE.md` ("30 today", "currently 30").

### Success Criteria:

#### Automated Verification:

- Typecheck passes: `npm run typecheck`
- Tests pass: `npm test`
- Committed bundle matches the source: `npm run check:bundle`
- Bundle runs with no `node_modules`: `node skills/sdd-cli/scripts/specbound.mjs --version` from a fresh clone prints the `package.json` version
- `package.json` has no `dependencies` and no `prepare`/`install`/`postinstall` scripts
- Repo validators still pass: `bash scripts/validate-structure.sh` and `bash scripts/validate-orchestration-evals.sh`

#### Manual Verification:

- `npm pack --dry-run` lists only `package.json`, `README.md`, `LICENSE` and the bundle
- The bundle reads as plain JavaScript with the generated-file comment at the top

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 2: `specbound roots`

### Overview

Find context roots the way the skills do, report each one's layout and apps, and mark the nearest, read-only.

### Changes Required:

#### 1. Discovery

**File**: `cli/src/roots.ts`

**Intent**: Implement Discovery and Layout detection from `context-resolution.md` so the CLI and skills agree on which roots exist (groundwork for FR-009).

**Contract**:
- **Search start:** `--dir <path>` if given (exit 2 if it isn't a readable folder). Otherwise the nearest ancestor of the current folder that contains `.git`, or the current folder when none does.
- **Walk:** every entry named `.sdd.yml` under the start folder, the same set the reference's `find` command returns. Never enter a folder named `node_modules`, `.git`, `dist`, `build`, `.next` or `coverage` at any depth. Never follow symlinked folders. Skip unreadable folders with a warning instead of failing.
- **Root:** the folder holding the marker, reported relative to the start folder with `/` separators (`.` for the start folder itself).
- **Layout:** `flat` when any line of the marker matches `^layout:[ \t]*flat` or the root has a direct `foundation/` folder, otherwise `legacy`. This is the F-01 checker's rule.
- **Apps:** for a legacy root, its non-hidden subfolders sorted by name (what the shell glob `R/*/` lists). Flat roots have none.
- **Nearest:** the deepest root whose parent folder (the folder that contains `context/`) is the current folder or one of its ancestors. This also covers a current folder inside the root. From a repo's top folder, its `context` is nearest. In a monorepo, `posting/src` picks `posting/context` over the top `context`. None qualifies → no root is marked.
- **Canonical paths:** resolve the start folder and the current folder with `fs.realpathSync` before comparing them or making paths relative. On macOS `os.tmpdir()` gives `/var/…` while `process.cwd()` gives `/private/var/…`. `search_root` is reported as that real path.
- Roots are sorted by byte order of their relative path, so output is identical on every run and platform.

#### 2. Command and rendering

**File**: `cli/src/commands/roots.ts`, `cli/src/main.ts`

**Intent**: Expose discovery as `specbound roots [--dir <path>] [--json]`.

**Contract**:
- Text: one line per root (`<path>  <layout>`, apps listed after a legacy root, `(nearest)` on the marked one), then any warnings on stderr. With no roots it prints "No context roots found under <start>. Run /sdd-init to create one." and exits 0.
- JSON: `{ "schema_version": 1, "command": "roots", "search_root": "<absolute path>", "roots": [ { "path", "layout": "flat"|"legacy", "apps": [...], "nearest": true|false } ], "warnings": [ { "code", "path", "message" } ] }`. Exit 0 whenever the walk completes, even with no roots.

#### 3. Tests

**File**: `cli/test/roots.test.ts`, `cli/test/helpers.ts`

**Intent**: Cover every rule above against folders built in a temporary directory (never a committed `.sdd.yml`).

**Contract**: Cases: single flat root; flat by `foundation/` with no `layout` key; legacy root with two apps and a hidden folder (excluded); several roots at different depths with nearest selection from a subfolder; the top-level `context` is nearest when run from the repo's top folder; cwd outside every root's parent (none marked); `--dir` given through a symlinked path (for example macOS `/var` vs `/private/var`) still marks nearest correctly; `.git` as a file (worktree) sets the start; `--dir` overrides it; markers inside each excluded folder name are ignored; a symlinked folder is not entered; an unreadable folder gives a warning and exit 0 (skipped when running as root); `layout:flat` without a space and `  layout: flat` with a leading space behave as the regex says; no roots found; `--dir` on a file gives exit 2. A test snapshots every file's path, size and mtime before and after `roots` and asserts nothing changed.

#### 4. Reference wording

**File**: `skills/sdd-shape/references/context-resolution.md`

**Intent**: State the layout rule the checker and CLI use, so skills, checker and CLI read one rule.

**Contract**: "Layout detection" says a root is flat when its marker has `layout: flat` **or** it has a direct `foundation/` child, and legacy otherwise. It adds that `specbound roots` (see `../../sdd-cli/SKILL.md`) implements discovery and layout detection. Resolution step 3's nearest definition is reworded to the CLI's rule: the deepest root whose parent folder is cwd or an ancestor of cwd (the old wording, "a root that is an ancestor of cwd", almost never matched from a repo's top folder). The `find` command and the rest of the algorithm stay unchanged.

### Success Criteria:

#### Automated Verification:

- Typecheck, tests and bundle check pass: `npm run typecheck && npm test && npm run check:bundle`
- `node skills/sdd-cli/scripts/specbound.mjs roots --json` run in this repo lists `context` as a flat root marked nearest, and no folder under `fixtures/`
- Repo validators pass: `bash scripts/validate-structure.sh`, `bash scripts/validate-orchestration-evals.sh`, `python3 scripts/validate-tracing-samples.py`

#### Manual Verification:

- In a real multi-root repo (or a hand-made one with a legacy and a flat root), `specbound roots` agrees with the list a skill's discovery step shows
- Text output is readable at a glance; `--json` output parses with `jq`

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 3: Skill, shared reference and docs

### Overview

Make the CLI findable by people and agents, write the rule later skills use to call it, and release it as plugin version 0.8.0.

### Changes Required:

#### 1. The `sdd-cli` skill

**File**: `skills/sdd-cli/SKILL.md`

**Intent**: Document the CLI for agents and people, and give the bundle a home that every install path carries. Phase 1 created the skill with its frontmatter and a short body. This phase completes the body.

**Contract**: Frontmatter `name: sdd-cli` and a `description` that says what it does (run the `specbound` command-line tool: list context roots, show its version; later validate and report state), trigger phrases in English and Polish ("specbound cli", "sdd cli", "run the specbound command", "list context roots", "uruchom specbound cli"), and its place in the chain (a helper any skill may call; not a step in the chain). Body: what the CLI is and isn't (offline, no telemetry, never writes in this version), how to run it (by path, or `specbound` after npm install), each command with its flags and exit codes, the JSON shape, and how to install for terminals and CI.

#### 2. Running-the-CLI reference

**File**: `skills/sdd-cli/references/running-the-cli.md`

**Intent**: Give S-02, S-07 and later skills one rule for finding and running the CLI and for the FR-016 "skipped" message, written while the install decision is fresh.

**Contract**:
- **Lookup order:** `../sdd-cli/scripts/specbound.mjs` relative to the calling skill's folder, run as `node <path>`; else `specbound` on PATH; else not available.
- **Node check:** `node --version` must report 22 or later; otherwise not available.
- **Version match:** compare `specbound --version --json` with the version the skill expects, and warn without failing when it is older. A newer CLI gets no warning (the plugin's own bundle always moves ahead of the release a skill names); instead every result's `schema_version` must be `1`, and any other value counts as "did not run". (Reworded by the implementation review, F5: warning on every difference would warn on the plugin's own bundle after each release.)
- **When not available:** the exact sentence skills print, naming the check that was skipped and how to install the CLI. Today's steps continue (FR-016).
- **Output:** always call with `--json`, and treat exit 2 as "the check did not run", never as a pass.

#### 3. Docs and counts

**File**: `README.md`, `skills/sdd-help/SKILL.md`, `CLAUDE.md`

**Intent**: Keep the docs in step with the new skill and the repo's first package. The skill counts were bumped to 30 in Phase 1 (#6).

**Contract**:
- `README.md`: a "CLI" section covering Node 22+, running the bundle, `npm install -g github:norbertsuski/specbound`, updating (plugin update, re-copy, or re-run the npm install), and "offline, no telemetry". The `sdd-cli` table row from Phase 1 links to it.
- `skills/sdd-help/SKILL.md`: the `sdd-cli` mentions from Phase 1 point at the commands it now documents.
- `CLAUDE.md`: "Layout" mentions `cli/`, `package.json` and the committed bundle; "Validate" adds `npm ci && npm run typecheck && npm test && npm run check:bundle`; "Writing skills" says never to hand-edit `specbound.mjs`. Remove the "No package.json" line.

#### 4. Version bump

**File**: `.claude-plugin/plugin.json`, `package.json`

**Intent**: Let `/plugin update` pick up the new skill.

**Contract**: Both `version` fields are `0.8.0` (or the next minor version above whatever `main` holds when this merges). Rebuild the bundle so `--version` matches.

### Success Criteria:

#### Automated Verification:

- Structure validator passes with 30 skills: `bash scripts/validate-structure.sh`
- Orchestration evals pass: `bash scripts/validate-orchestration-evals.sh`
- `node skills/sdd-cli/scripts/specbound.mjs --version` prints the same version as `.claude-plugin/plugin.json`
- Bundle check passes after the version bump: `npm run check:bundle`

#### Manual Verification:

- In Claude Code with `claude --plugin-dir <repo>`, asking to "list the context roots with the specbound cli" loads `sdd-cli` and runs the bundle by path
- After `cp -R skills/sdd-* <tmp>/skills/`, `node <tmp>/skills/sdd-cli/scripts/specbound.mjs roots` works from a project folder (the Codex/Cursor path)
- Re-read `SKILL.md` and `running-the-cli.md` end to end; every relative link resolves from inside a copied skill folder

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 4: CI and guards

### Overview

Test the CLI on both promised platforms on every pull request, and make the repo validator guard the contracts this change introduced.

### Changes Required:

#### 1. CI job

**File**: `.github/workflows/validate.yml`

**Intent**: Run the CLI's checks on Linux and macOS with the oldest and newest supported Node.

**Contract**: A new `cli` job beside `validate-sdd-contracts`, with matrix `os: [ubuntu-latest, macos-latest]` × `node: ['22', 'lts/*']` and `fail-fast: false`. Steps: checkout, `actions/setup-node` with npm cache, `npm ci`, `npm run typecheck`, `npm test`, `npm run check:bundle`, `npm run check:offline`, then an install smoke test: `npm install -g` from the checked-out commit as a git dependency (`git+file://`, `--offline` with an empty cache, so it fetches nothing; a prepared install ends as a link into a deleted temp clone while npm still exits 0, so the step fails when the installed package is not a real folder), `specbound --version` matches `package.json`, and `specbound roots --json` run in the repo exits 0. (The implementation review, F1, replaced the `npm pack` tarball, which skipped the git path users take.)

#### 2. Offline guard

**File**: `cli/check-offline.mjs`, `package.json` (`check:offline` script)

**Intent**: Enforce the PRD's "works offline, no usage data leaves the machine" on the shipped file.

**Contract**: Fails if the bundle imports or requires `http`, `https`, `http2`, `net`, `tls`, `dgram`, `dns` or `child_process` (with or without the `node:` prefix), or calls `fetch(` or `WebSocket`. Prints the offending line. A later slice that genuinely needs `child_process` (for example to call `git`) edits this list in its own plan.

#### 3. Repo validator checks

**File**: `scripts/validate-structure.sh`

**Intent**: Catch drift between the plugin, the package and the bundle, and keep CI wired, using the same `ok`/`err` style as the existing sections.

**Contract**: A new section, placed before "CI runs every validator", checks that `package.json` `version` equals `.claude-plugin/plugin.json` `version`, that `bin.specbound` is `skills/sdd-cli/scripts/specbound.mjs`, that the file exists, starts with `#!/usr/bin/env node` and contains the version string, that `package.json` has no `dependencies` key, and that there is no top-level `bin/` folder (claude.ai/Cowork would refuse the plugin). The "CI runs every validator" section also requires the `cli` job's `npm test`, `npm run check:bundle` and `npm run check:offline` lines. The script still needs only bash, grep and sed, with no Node.

### Success Criteria:

#### Automated Verification:

- All validators pass locally: `bash scripts/validate-structure.sh && bash scripts/validate-orchestration-evals.sh && python3 scripts/validate-tracing-samples.py`
- Offline guard passes on the bundle: `npm run check:offline`
- The guard fails when a test line `import "node:https"` is added to a copy of the bundle (mutation check, done once by hand or in a test)
- The pull request's CI shows all four `cli` matrix jobs and `validate-sdd-contracts` green

#### Manual Verification:

- After merge to `main`, `npm install -g github:norbertsuski/specbound` on a clean macOS or Linux machine gives a working `specbound --version`
- Breaking the version match on purpose (edit `package.json` only) makes `validate-structure.sh` fail with a clear message

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Testing Strategy

### Unit Tests:

- Output contract: exit codes 0 and 2, text vs `--json`, errors as JSON in `--json` mode, version output.
- Discovery: start folder rules, excluded folders, symlinks, unreadable folders, layout regex edge cases, flat-by-structure, legacy apps, nearest selection, sorting.
- Read-only: file tree unchanged after every command.

### Integration Tests:

- Tests run the committed bundle as a child process, not the source, so they test what users run.
- CI installs the packed tarball globally and runs `specbound` from PATH on both operating systems.

### Manual Testing Steps:

1. In this repo, run `node skills/sdd-cli/scripts/specbound.mjs roots` from the root and from `skills/`. `context` is listed and marked nearest both times.
2. Copy `skills/sdd-*` into a temporary Codex-style folder and run the copied bundle against a project with a legacy root.
3. Run the bundle with Node 20 (if available) and confirm the "needs Node.js 22 or later" message and exit 2.
4. Turn off networking and run every command. Output is identical.

## Performance Considerations

`roots` walks the whole repo once. Skipping the excluded folders keeps that fast in large repos. Nothing else is expected to be slow. No caching.

## Migration Notes

None for users: no existing skill or `context/` file changes behaviour. The one wording change in `context-resolution.md` describes what the F-01 checker already does. Contributors now need Node 22.18 or later to run the tests (`npm ci` first). The validators themselves still need only bash and Python.

## References

- Roadmap item: `context/foundation/sdd-core/roadmap.md` (F-02)
- PRD: `context/foundation/sdd-core/prd.md` (FR-010, FR-016, FR-018, Quality requirements, Open Question 2)
- Root discovery contract: `skills/sdd-shape/references/context-resolution.md`
- Layout rule in practice: `scripts/validate-tracing-samples.py:418-419`
- Prior foundation plan: `context/archive/2026-12-08-requirement-tracing-format/plan.md`
- Claude Code plugin executables and path variables: code.claude.com/docs/en/plugins/components.md, code.claude.com/docs/en/plugins/manifest-reference.md

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: CLI skeleton and build

#### Automated

- [x] 1.1 Typecheck passes: `npm run typecheck` — bc29e60
- [x] 1.2 Tests pass: `npm test` — bc29e60
- [x] 1.3 Committed bundle matches the source: `npm run check:bundle` — bc29e60
- [x] 1.4 Bundle runs with no `node_modules` and prints the `package.json` version — bc29e60
- [x] 1.5 `package.json` has no `dependencies` and no `prepare`/`install`/`postinstall` scripts — bc29e60
- [x] 1.6 Repo validators still pass — bc29e60

#### Manual

- [x] 1.7 `npm pack --dry-run` lists only `package.json`, `README.md`, `LICENSE` and the bundle — bc29e60
- [x] 1.8 The bundle reads as plain JavaScript with the generated-file comment at the top — bc29e60

### Phase 2: `specbound roots`

#### Automated

- [x] 2.1 Typecheck, tests and bundle check pass — 9326204
- [x] 2.2 `specbound roots --json` in this repo lists `context` as flat and nearest, and nothing under `fixtures/` — 9326204
- [x] 2.3 Repo validators pass, including the tracing samples — 9326204

#### Manual

- [x] 2.4 `specbound roots` agrees with a skill's discovery step on a multi-root repo — 9326204
- [x] 2.5 Text output is readable; `--json` parses with `jq` — 9326204

### Phase 3: Skill, shared reference and docs

#### Automated

- [x] 3.1 Structure validator passes with 30 skills — 8741bae
- [x] 3.2 Orchestration evals pass — 8741bae
- [x] 3.3 `--version` matches `.claude-plugin/plugin.json` — 8741bae
- [x] 3.4 Bundle check passes after the version bump — 8741bae

#### Manual

- [x] 3.5 Claude Code loads `sdd-cli` and runs the bundle by path — 8741bae
- [x] 3.6 A `cp -R` copy of the skills runs the bundle (Codex/Cursor path) — 8741bae
- [x] 3.7 `SKILL.md` and `running-the-cli.md` re-read end to end; relative links resolve — 8741bae

### Phase 4: CI and guards

#### Automated

- [x] 4.1 All validators pass locally — c8a00e7
- [x] 4.2 Offline guard passes on the bundle — c8a00e7
- [x] 4.3 Offline guard catches an added `node:https` import — c8a00e7
- [x] 4.4 All four `cli` matrix jobs and `validate-sdd-contracts` green on the pull request — 41ab7be

#### Manual

- [x] 4.5 `npm install -g github:norbertsuski/specbound` works on a clean machine after merge — f88f111
- [x] 4.6 A deliberate version mismatch makes `validate-structure.sh` fail clearly — c8a00e7
