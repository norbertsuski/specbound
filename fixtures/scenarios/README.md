# Agent scenarios

A scenario checks how an agent behaves when it runs one of this repo's skills. The runner in `scripts/agent-checks/` runs a scenario a set number of times, grades each run, counts the passes and saves the evidence. Roadmap item F-03 added it so later work can prove claims such as "review blocks a missed must-have in 10 of 10 runs".

This is a test aid for this repo. It is not part of the `specbound` CLI and never ships in the CLI bundle.

## Run scenarios

```
npm run eval:agents                                  # every scenario here
npm run eval:agents -- help-recommends-plan          # one scenario, by folder name
npm run eval:agents -- --dry-run                     # check scenario files, start nothing
npm run eval:agents -- ps-01-no-root --runs 1 --keep-workspaces
```

Options:

- `--runs N` replaces `runs`.
- `--concurrency N` runs up to N runs at once (1–4, default 1).
- `--batch-budget-usd X` and `--model M` replace the scenario's values.
- `--claude PATH` picks the `claude` executable (default: `claude` on PATH).
- `--plugin-dir PATH` picks the plugin under test (default: this repo).
- `--out DIR` changes where results go (default: `.agent-runs/`).
- `--keep-workspaces` keeps each run's working folder for inspection.

A live run needs Node.js 22.18 or later and Claude Code logged in. Runs use your normal Claude login: the runner removes `ANTHROPIC_API_KEY` from the agent's environment, so an API key set in your shell is not billed. Every run spends usage, so CI only ever uses `--dry-run`.

The exit code is 0 when every scenario is proven, 1 when one is not proven, and 2 when the runner could not run. Not running covers a bad option, an invalid scenario, a missing `claude` and a batch cut short by its budget.

## Layout

```
fixtures/scenarios/<id>/
  scenario.json    what to run and how to grade it
  workspace/       copied to a new temporary folder as each run's working folder
```

`<id>` is the folder name, in kebab-case. Each run gets its own fresh copy of `workspace/`, so runs never see each other's changes.

## scenario.json

```json
{
  "schema_version": 1,
  "description": "What this scenario shows, in one sentence",
  "prompt": "/specbound:sdd-help recipe-box",
  "runs": 3,
  "required_passes": "all",
  "allowed_tools": ["Read", "Glob", "Grep", "Bash"],
  "model": "sonnet",
  "limits": { "max_turns": 30, "timeout_seconds": 300, "max_budget_usd": 0.5, "batch_budget_usd": 1.5 },
  "hidden_files": ["context/sdd.yml"],
  "git": false,
  "checks": [
    { "type": "output", "expect": "match", "pattern": "/sdd-plan save-recipes" },
    { "type": "no-writes" }
  ]
}
```

| Field | Required | Meaning |
| --- | --- | --- |
| `schema_version` | yes | Always `1`. |
| `description` | yes | One sentence on what the scenario shows. |
| `prompt` | yes | The prompt given to `claude -p`. Skills of the plugin under test are named `/specbound:<skill>`. |
| `runs` | yes | How many runs, from 1 to 50. |
| `required_passes` | no | `"all"` (default) or a number from 1 to `runs`. With `"all"`, `--runs N` needs N passes. |
| `allowed_tools` | yes | Tools the agent may use, passed to `--allowedTools`. Anything else is refused, and so is every question to a person. No entry may contain a comma. |
| `model` | no | Passed to `--model`. When absent, the agent's default model is used and recorded. |
| `limits.max_turns` | no | Turn limit per run (default 30). |
| `limits.timeout_seconds` | no | Wall-clock limit per run (default 600). |
| `limits.max_budget_usd` | yes | Estimated spend limit per run. |
| `limits.batch_budget_usd` | yes | Once a batch's estimated spend reaches this, it starts no more runs. |
| `hidden_files` | no | Files stored without their leading dot and renamed with one in each copy, such as `context/sdd.yml` → `context/.sdd.yml`. |
| `git` | no | `true` makes each copy a git repository with one commit of the fixture. Use it when the skill reads git history or diffs. |
| `checks` | yes | How a finished run is graded (below). |

Unknown keys, unknown check types and invalid regular expressions are errors. So is any path that is absolute or contains `..`, and any symlink inside `workspace/`. A typo can never quietly weaken a check.

## Checks

A run passes only when every check passes.

| Check | Passes when |
| --- | --- |
| `{"type": "output", "expect": "match" \| "no-match", "pattern": "…", "flags": "…"}` | The agent's final text matches (or does not match) the regular expression. |
| `{"type": "file", "path": "…", "expect": "match" \| "no-match", "pattern": "…", "flags": "…"}` | The file exists after the run and its content matches (or does not match). A missing file always fails. |
| `{"type": "no-writes"}` | No file in the working folder was added, changed or deleted (`.git/` is not counted). |
| `{"type": "writes-within", "paths": ["…"]}` | Every added, changed or deleted file lies under one of the paths, by whole path segments: `out` allows `out/a.md` but not `outer/a.md`. |

Patterns are JavaScript regular expressions. `flags` may use `i`, `m`, `s` and `u`. `no-writes` and `writes-within` cannot both appear.

## Outcomes and verdicts

Each run ends as one of these:

- `pass`: every check passed.
- `fail`: the agent finished, and at least one check failed. The summary gives each failed check's reason.
- `error`: the run cannot be graded. The reason is one of these:
  - `timeout`
  - `agent-exit`: the agent stopped with no result.
  - `agent-error`: the result reports an error, such as the turn or budget limit or a rate limit.
  - `isolation`: the agent loaded something besides the plugin under test.
  - `no-result`

Only `pass` counts. Each scenario then gets a verdict:

- `proven`: at least the required passes.
- `not-proven`: every run finished, with too few passes.
- `incomplete`: the batch budget stopped it before every run finished.

## Isolation

Each run starts `claude -p` in the copy with `--setting-sources project --strict-mcp-config`, auto-memory turned off, `--plugin-dir` set to the plugin under test and no session saved. Your own plugins, hooks, MCP servers, memory and `~/.claude/CLAUDE.md` stay out. The runner checks the agent's startup event on every run. If any plugin other than the plugin under test or Claude Code's built-in plugins loaded, or any MCP server or memory, the run is an `error`, never a pass.

## Results

Each scenario run writes a new folder `.agent-runs/<UTC time>-<id>/`, which is gitignored and never overwritten. It holds:

- `summary.md`: the readable report.
- `summary.json`: the same data for tools. It records the scenario, the pass count and verdict, the estimated cost, the repo commit and whether the tree had uncommitted changes, the plugin version, and the Claude Code version and model that ran.
- `run-NN/transcript.jsonl`: the raw event stream.
- `run-NN/stderr.txt`
- `run-NN/changes.txt`: one `A`, `M` or `D` line per changed file.

## Write a scenario

- Keep fixtures small and read the skill's own rules to decide what output to expect. Write the checks from the skill's contract, never from what one run happened to print.
- Store context markers as `sdd.yml` and `sdd.local.yml` and list them in `hidden_files`. With the real dotted names, every skill would offer the fixture as a context folder in this repo, and `scripts/validate-structure.sh` rejects them. Add an `sdd.local.yml` with `audience: technical` so no skill stops to ask.
- Don't use a Change ID from this repo's own roadmap, because skills look changes up by ID.
- `/sdd-impl-review-ci` matches any `context/changes/**/plan.md`. If this repo ever runs it, exclude `fixtures/`.
- When a live run is not proven, read the transcripts first. Fix a runner or fixture defect. Record a skill that misses its contract as a finding, and do not weaken the check.
