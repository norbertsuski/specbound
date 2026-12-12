# CLI Base — Plan Brief

> Full plan: `context/changes/cli-base/plan.md`

## What & Why

The toolkit gets its first application code: a `specbound` command-line tool that later slices use to validate `context/` folders (S-02) and report the state of changes (S-07). This is roadmap item F-02. It ships an installable, offline CLI that finds `context/` folders the way the skills do and is tested on every pull request, and it settles how a user's machine gets the CLI.

## Starting Point

The repo is Markdown skills plus shell and Python validators. There is no `package.json` and no CLI. Root discovery exists only as prose and a `find` command in `context-resolution.md`, and Codex/Cursor users get skills only by copying folders.

## Desired End State

One bundled file, `skills/sdd-cli/scripts/specbound.mjs`, runs on Node 22+ on macOS and Linux with nothing else installed. Claude Code plugin users and Codex/Cursor copies already have it, and `npm install -g github:norbertsuski/specbound` puts it on PATH for terminals and CI. `specbound roots` lists context roots exactly as the skills find them. A shared reference tells later skills how to call the CLI and what to say when it is missing.

## Key Decisions Made

| Decision | Choice | Why | Source |
| --- | --- | --- | --- |
| Language | TypeScript on Node, like OpenSpec | Familiar ecosystem, chosen after comparing with OpenSpec | Plan |
| Node versions | `>=22`; CI on 22 and newest LTS | Widest reach today; floor moves to 24 around April 2027 | Plan |
| Where it lives | Committed bundle in a new `sdd-cli` skill folder | Plugin updates and `cp -R sdd-*` both carry it (answers the CLI part of Open Question 2) | Plan |
| Terminal and CI install | `npm install -g github:…`; `package.json` `bin` points at the same bundle | One artifact everywhere; no npm account or publish step | Plan |
| No top-level `bin/` | Ruled out | claude.ai and Cowork refuse plugins that have one | Plan (Claude Code docs) |
| Dependencies | Zero runtime dependencies for now | Small, auditable, keeps the offline promise | Plan |
| Telemetry | None, enforced by an offline guard in CI | PRD guardrail; OpenSpec's opt-out model is not allowed | PRD |
| Command name | `specbound` | Matches the product and package name; `sdd` is the obvious command for any of the 30+ SDD tools and could clash on PATH | Plan (product renamed to Specbound, 2026-12-12) |
| First commands | `--version` and `roots` only | Proves install, discovery and output conventions without implying checks exist | Plan |
| Output contract | Text by default, `--json` versioned; exit 0 ok, 1 check failed, 2 did not run | Agents parse JSON, people read text, CI keys on exit codes | Plan |
| Layout rule | Flat if `layout: flat` **or** a direct `foundation/` folder | What the F-01 checker and its samples already use | Plan (F-01 checker) |
| Skill integration | Shared `running-the-cli.md` reference now; no skill edits | FR-016 message and lookup order written once; S-02 and S-07 wire it | Plan |
| CI | {ubuntu, macos} × {Node 22, newest LTS} | Proves both promised platforms and the version floor | Plan |

## Scope

**In scope:**

- `package.json`, TypeScript source in `cli/`, esbuild bundle, `node:test` tests
- `specbound --version`, `specbound --help`, `specbound roots [--dir] [--json]`
- `sdd-cli` skill and `references/running-the-cli.md`
- `context-resolution.md` layout wording, README/`sdd-help`/`CLAUDE.md` updates, version 0.8.0
- CI matrix job, bundle-freshness check, install smoke test, offline guard, new validator checks

**Out of scope:**

- `validate`, `status`, `new`, `archive` commands (S-02, S-07, S-08)
- Existing skills calling the CLI
- npm registry, Homebrew or install scripts; native Windows
- Retiring the F-01 Python checker (S-02)

## Architecture / Approach

TypeScript source in `cli/src` is type-checked with `tsc --noEmit` and bundled by esbuild into one ESM file with a Node shebang, committed at `skills/sdd-cli/scripts/specbound.mjs`. Skills run it as `node <path>`, and npm links the same file as `specbound`. Tests run that committed bundle as a child process, and CI rebuilds it to prove it matches the source. `specbound roots` walks from the nearest `.git` ancestor (or `--dir`), skipping the folders the reference's `find` skips, and reports each root's layout, apps and whether it is nearest.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. CLI skeleton and build | Package, bundle, `--version`, output/exit contract, tests, minimal `sdd-cli` skill and 30-skill counts | A bundle that isn't reproducible makes the freshness check flaky |
| 2. `specbound roots` | Discovery and layout matching skills and the F-01 checker; one "nearest" rule in CLI and reference | Small differences from the shell `find` lead skills and CLI to disagree |
| 3. Skill, reference and docs | Full `sdd-cli` skill, `running-the-cli.md`, README CLI section, v0.8.0 | Version collision if another change bumps `main` first |
| 4. CI and guards | 4-job matrix, install smoke test, offline guard, validator checks | macOS runner differences (case-insensitive disk, symlinks) |

**Prerequisites:** F-01 (requirement tracing format, merged in PR #4); Node 22.18+ and npm for contributors.
**Estimated effort:** about 2–3 sessions across 4 phases.

## Open Risks & Assumptions

- A git install of a `private` package is assumed to work with no `prepare` step. The Phase 4 smoke test installs a packed tarball, so it proves `files`/`bin` but not the GitHub URL itself. That is checked by hand after merge.
- Users without Node 22+ (common on Codex/Cursor setups without a JS toolchain) get "check skipped" messages once S-02 lands. This is the cost of choosing Node over Python.
- Node 22 leaves maintenance around April 2027. Raising the floor then is a small follow-up.
- `specbound` is unlikely to clash with another command on a user's PATH; npm warns if it does.
- The offline guard bans `child_process`. A later slice that needs `git` must lift that in its own plan.

## Success Criteria (Summary)

- From a fresh clone or a copied skill folder, `node …/specbound.mjs roots` lists the same roots a skill would offer, offline, on macOS and Linux.
- `npm install -g github:norbertsuski/specbound` gives a working `specbound` command.
- Every pull request proves the bundle matches the source and works on both platforms with Node 22 and the newest LTS.
