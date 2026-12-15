# specbound

Source repo of the **specbound** Claude Code plugin (Spec-Driven Development: idea -> PRD -> roadmap -> plan -> implement -> review), published through the single-plugin **specbound** marketplace (both named `sdd-toolkit` / `sdd-skills` before 0.7.0; local clones may still use the old folder name). The product is Markdown skills, a few shell helpers, and the `specbound` CLI (TypeScript in `cli/`, bundled into one committed file). Overview, skill table and install steps live in [README.md](README.md); do not duplicate them here.

## Layout

- `.claude-plugin/plugin.json` — plugin manifest (name `specbound`, `version`).
- `.claude-plugin/marketplace.json` — marketplace `specbound`; one plugin with `source: "./"` (repo root is the plugin).
- `skills/sdd-*/SKILL.md` — one folder per skill (30 today). Optional `references/` per skill; a few ship scripts (e.g. `sdd-map`: `render-roadmap-map.sh`, `roadmap-map-hook.sh`; `sdd-estimate`: `rollup-estimate.sh`).
- `fixtures/tracing/` — sample `context/` folders with expected results for requirement tracing. Their markers are named `sdd.yml`, never `.sdd.yml`; see its `README.md`. `fixtures/structure/` does the same for the structure check (`expected-structure.tsv`).
- `scripts/validate-structure.sh`, `scripts/validate-orchestration-evals.sh` — the repo's bash validators. The tracing and structure samples, and the guards that keep each contract's code table equal to the CLI's, run in `npm test` (`cli/test/tracing-samples.test.ts`, `structure-samples.test.ts`, `contracts.test.ts`).
- `.github/workflows/validate.yml` — CI on push to `main` and on PRs: `validate-sdd-contracts` runs the two bash validators; `cli` runs typecheck, tests, the bundle check, the offline guard, a dry run of the agent scenarios and an install smoke test on {ubuntu, macos} × {Node 22, newest LTS}.
- `package.json` (name `specbound`, `private`, zero runtime dependencies) and `package-lock.json` — the repo's only package. `bin.specbound` points at `skills/sdd-cli/scripts/specbound.mjs`.
- `cli/src/` — CLI source (TypeScript, erasable syntax only); `cli/test/` — `node:test` tests that run the committed bundle; `cli/build.mjs` — esbuild bundler (`--check` compares instead of writing); `cli/check-offline.mjs` — fails if the bundle can reach the network or start processes.
- `skills/sdd-cli/scripts/specbound.mjs` — the generated, committed bundle that the plugin, Codex/Cursor copies and `npm install -g github:norbertsuski/specbound` all run.
- `scripts/agent-checks/` — repo-only runner behind `npm run eval:agents`: runs each agent scenario several times in isolated `claude -p` sessions and counts passes. It starts processes, so it is never imported from `cli/src` or bundled. Tests in `scripts/agent-checks/test/` use a fake `claude`.
- `fixtures/scenarios/<id>/` — agent scenarios: `scenario.json` (prompt, run count, limits, checks) plus a `workspace/` copied to a temp folder per run. Contract in `fixtures/scenarios/README.md`. Results go to the gitignored `.agent-runs/`.
- No `tests/` dir, no Makefile. `.claude/` and `node_modules/` are gitignored.

## Validate (run before every commit)

```
bash scripts/validate-structure.sh
bash scripts/validate-orchestration-evals.sh
npm ci && npm run typecheck && npm test && npm run check:bundle && npm run check:offline
npm run eval:agents -- --dry-run
```

All must exit 0 (the validators print `FAIL:` lines otherwise). The npm line needs Node.js 22.18 or later; the validators need only bash (Python optional). Try the plugin live with `claude --plugin-dir /path/to/specbound`. Live agent checks (`npm run eval:agents`, no `--dry-run`) are on demand only: they use the maintainer's own Claude login and count against its usage.

## Writing skills

- Frontmatter is only `name` and `description`, within the first 5 lines of `SKILL.md`. `name` must equal the folder name and be prefixed `sdd-`. Descriptions say what the skill does, give trigger phrases (English, often Polish too) and where it sits in the chain ("Use AFTER /sdd-x, BEFORE /sdd-y").
- Shared material is referenced by relative path across skills, e.g. `../sdd-shape/references/context-resolution.md`, `plain-mode.md`, `prd-schema.md`. Those links must also work after users `cp -R` the `sdd-*` folders into Codex/Cursor skill dirs, so keep links relative, never absolute or plugin-root-based.
- Skills read/write artifacts under the user's `$CONTEXT_ROOT` (the `context/` folder: `changes/`, `foundation/<slug>/`, `estimates/`, `archive/`). Path resolution is defined once in `sdd-shape/references/context-resolution.md`; reuse it instead of hardcoding paths.
- Orchestration contracts live in `skills/sdd-run/references/` (execution profiles, run-result contract, verification freshness, worker contract, log format) and `skills/sdd-project-run/references/` (project state, project-log format, `eval-cases.md`). Layer boundary: `/sdd-run` = one change; `/sdd-project-run` = whole roadmap and the only caller of `/sdd-run`.
- Never hand-edit `skills/sdd-cli/scripts/specbound.mjs`: change `cli/src`, run `npm run bundle`, and commit both. CI fails when the bundle and the source differ. Skills call the CLI only as `skills/sdd-cli/references/running-the-cli.md` says.
- Requirement tracing: the format is `sdd-shape/references/requirement-tracing.md`; how skills write the fields (`project_slug`, `requirements`, `**Covers**:` lines, the coverage table) is `sdd-shape/references/tracing-in-skills.md`. Link the second from any skill that creates a change or writes a plan. Waivers (`## Waivers` in `change.md`) are defined in the same contract and are written only by a person or from a person's own answer, never by an unattended run; the `review-blocks-missed-must-have` and `review-passes-built-requirements` scenarios guard the review gate, and `plan-leaves-form-to-person` guards that `/sdd-plan` never writes a form unasked. This repo's own `context/` is opted in (`tracing: 1` in `context/.sdd.yml`), so a new change here needs a valid `requirements` form. A change on the `sdd-core` roadmap gets its list from `/sdd-new` or `/sdd-plan`; do not write it by hand. A change on no roadmap (docs, ci, a fix) gets its form from `/sdd-plan`, which asks once; never write `none` for the person.
- Bootstrapper config (`sdd-bootstrapper/references/bootstrapper-config.yaml`) must only name starters present in `sdd-tech-stack-selector/references/starter-registry.yaml`.

## Adding or changing a skill: keep these in sync

`validate-structure.sh` enforces most of this; extend it when you add a new cross-skill contract.

1. New skill folder -> bump the skill count (currently 30) in `README.md` (`(N \`sdd-*\` skills)` plus a table row `| \`sdd-name\` |`) and in `skills/sdd-help/SKILL.md` (`Installed in this repo (N)`, `All N commands`, and a mention of the skill).
2. Changing orchestration wording: the validator greps for exact phrases (e.g. "Agent Factory for a Single Change", "sole writer", "ends the session awaiting merge", "FACTORY RESULT"). Rewording them breaks CI; update the script in the same change.
3. New roadmap-state/eval behaviour -> add a case row to `skills/sdd-project-run/references/eval-cases.md` (IDs like `PS-01`, `MR-02`) and, if the transition is deterministic, to `validate-orchestration-evals.sh`.
4. Starter changes: registry `cmd_template` must match its `cwd_strategy` and have a row in `sdd-bootstrapper/references/scaffold-merge.md`.
5. Tracing and structure rule changes: update the contract (`skills/sdd-shape/references/requirement-tracing.md` or `skills/sdd-shape/references/context-format.md`), its samples (`fixtures/tracing/` or `fixtures/structure/`) and the CLI code that checks them (`cli/src/checks/tracing.ts` or `cli/src/checks/structure.ts`, with its code→severity map) together; `cli/test/contracts.test.ts` fails when the contract's code table and the map differ, or a code is in no expected result. Write expected results by hand from the contract, never from a tool's output.

## Versioning and release

Versioning is manual: bump `version` in `.claude-plugin/plugin.json` and `package.json` (semver, kept equal) and run `npm run bundle` in the same commit as a user-visible skill change, otherwise `/plugin update` will not pick it up. There is no CHANGELOG; history is in `git log`. Release = merge to `main`, then users run `/plugin marketplace update` and `/plugin update`.

## Commit style

Conventional Commits, lowercase, imperative: `feat(skills): add sdd-bootstrapper greenfield scaffolder (v0.5.0)`, `fix(skills): ... (v0.3.2)`, `docs: ...`, `ci: ...`, `chore: ...`. Skill-behaviour commits use scope `skills` and append the new plugin version in parentheses when `plugin.json` is bumped. Do not add per-skill scopes.

## Gotchas

- Repo was extracted from an internal plugin and genericized: some skills mention `/sdd-contract` (not shipped); `sdd-help` documents it as not installed. Do not "fix" those references by adding the skill.
- Sibling repo `../sdd-pm-toolkit` (plugin `sdd-pm-skills`, pm-* skills) shares the `context/` file formats but is a separate plugin; changes here don't ship there.
- Product name vs skill prefix: the product is Specbound, but skills keep the `sdd-` prefix (it names the method, and the roadmap's ``Ready for `/sdd-plan` `` column is a format shared with `sdd-pm-toolkit`). Do not rename skills to `specbound-*`.
- Skills are prompts, not code: a passing validator proves structure only. Re-read the affected SKILL.md end to end after edits, including cross-skill links.
