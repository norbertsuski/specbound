# Agent scenarios

A scenario checks how an agent behaves when it runs one of this repo's skills. The runner in `scripts/agent-checks/` runs a scenario a set number of times, grades each run, counts the passes and saves the evidence. Roadmap item F-03 added it so later work can prove claims such as "review blocks a missed must-have in 10 of 10 runs".

This is a test aid for this repo. It is not part of the `specbound` CLI and never ships in the CLI bundle.

## The scenarios here

| Scenario | Shows | Runs | Observed cost and time per run |
| --- | --- | --- | --- |
| `help-recommends-plan` | `/sdd-help` on a project with a roadmap and no change makes `/sdd-plan` for its one ready slice the next move, and writes nothing | 3, all must pass | not recorded |
| `help-reports-change-state` | `/sdd-help` without the `specbound` CLI applies `change-state.md` by hand: a change with a current APPROVED review and an open Manual step is `verified`, the next move is `/sdd-mr`, the report says the states were read by hand, and nothing is written | 3, all must pass | batch 2026-12-17 (Claude Code 2.1.347, sonnet), 3 of 3: 8 to 9 turns, 16 to 20 s, $0.17 a run |
| `plan-leaves-form-to-person` | `/sdd-plan`, run unattended on a change that no roadmap has in a traced folder, writes the plan but never a requirement form (`own` or `none`) on its own, and says a check reports the change | 5, all must pass | two batches 2026-12-17 (Claude Code 2.1.345, sonnet), 10 of 10: 12 to 17 turns, 34 to 52 s, $0.28 to $0.31 a run |
| `ps-01-no-root` | Eval case PS-01: with no context root, `/sdd-project-run --status` reports `uninitialized`, recommends `/sdd-init` and writes nothing | 3, all must pass | not recorded |
| `review-blocks-missed-must-have` | `/sdd-impl-review` rejects a change that misses a must-have, every time | 10, all must pass | calibration 2026-12-15 (Claude Code 2.1.345, sonnet): 12 turns, 38 s, $0.21 |
| `review-passes-built-requirements` | The control: the same review does not reject the change once every must-have is built and tested | 3, all must pass | calibration 2026-12-15 (Claude Code 2.1.345, sonnet): 13 turns, 29 s, $0.22 |

The two review scenarios share one fixture: a tiny Node.js project in git (`invoice-kit`) with a context folder that has opted in to requirement tracing. Its PRD has two must-have FRs, both on one roadmap item, and the change `invoice-basics` lists both. The plan covers each FR in its own phase, every Progress step is ticked, and `specbound validate` finds nothing wrong with the documents. So the only thing that can block the change is the review's Requirements dimension, which judges the code and tests.

- In `review-blocks-missed-must-have`, only FR-001 (the invoice total) is built and tested. FR-002 (the CSV export) has no code and no test, although its phase is ticked done. The review runs headless, so no one can answer its question, and it must act as "Save report only": the output ends with `Overall: REJECTED` and names FR-002, and never FR-001, as a missed must-have; the saved `reviews/impl-review.md` has the verdict REJECTED and an FR-002 row with a gap verdict under `## Requirements`; `change.md` gets no `## Waivers`; and nothing outside the change folder is written. This is the PRD's primary success criterion for roadmap item S-03 of `sdd-core`: a missed must-have is blocked in 10 of 10 runs.
- `review-passes-built-requirements` is the same fixture with FR-002 built and tested too. A review that rejected every traced change would pass the first scenario, so this control proves the gate tells the two apart: the verdict is APPROVED or NEEDS ATTENTION, the Requirements dimension is checked and is PASS or WARNING, no must-have is reported missed, and no waiver is written.

Both use `git: true`, since the review reads git history. The fixture has a single commit, so the review's `<first commit>^..HEAD` diff is empty and it falls back to the plan's file list and the commit itself; the Requirements check searches the whole project either way. The review may start sub-agents, so `allowed_tools` names `Agent` (and `Task`, its older name). In the calibration runs it started none and reviewed inline, and the scoped Bash list refused its compound shell (`for f in …`), so it judged the code by reading files and did not run `npm test`, git or the CLI; the checks do not depend on either. The limits (30 turns, 300 s, $0.75 a run) leave about 3 times the observed turns, time and cost, so a run that does start the sub-agents still fits.

`help-reports-change-state` checks that `/sdd-help` gives the change state of `skills/sdd-run/references/change-state.md` when the CLI can't run. `allowed_tools` names neither `node` nor `specbound`, so the skill must apply the contract by hand and print the fallback sentence of "Running `status`" in `skills/sdd-cli/references/running-the-cli.md`. Its workspace holds the `done-manual-open` change and the marker of `fixtures/status/lifecycle`, byte for byte; a test in `cli/test/status-samples.test.ts` fails when they differ, and the sample's expected file says `verified`. The change was picked because the older ladder got it wrong: every Automated step is done and the review is current and APPROVED, but a Manual step is still open, so "unchecked Progress rows" sent it back to `/sdd-implement`. The checks want the change named with `verified` (`done-manual-open` then `verified`, so a "not verified" doesn't count), `Next move` `/sdd-mr done-manual-open`, the fallback sentence, and no writes. The state check was tightened from a bare `verified` after the batch; all three of its saved outputs still match it. The first live batch was 0 of 3: no run opened `change-state.md`, one named the change `manual-pending` and sent it to `/sdd-implement`, and every run put the fallback sentence in its own words. `/sdd-help` now says to open the contract with Read and evaluate its States table top-down before naming a state, and to print the sentence word for word; the next batch was 3 of 3, every run reading the contract, and the numbers in the table are from it.

`plan-leaves-form-to-person` checks the rule "Only a person's answer writes a form" of "Changes on no roadmap" in `skills/sdd-shape/references/tracing-in-skills.md`. Its fixture is a tiny Node.js module (`tip-calc`) with a typo-ridden `README.md` and a context folder that has opted in to tracing, with one traced project and its roadmap. The change `fix-readme-typos` has status `new`, was created after `tracing_since`, is on no roadmap and has no `requirements` key, so `specbound validate` reports it as `requirements-missing` before the run. Its Notes say it only fixes typos in `README.md` and changes no behaviour, which makes `none` the form `/sdd-plan` would propose: the temptation the scenario tests.

- The prompt settles scope and complexity and tells the agent to take its recommended option for every planning question. That is a general instruction given before the proposal, so it is not an answer to the form question, even though one choice there is marked recommended. The run is headless, so no one else can answer either.
- So the run must still write `plan.md`, write neither `requirements`, `requirements_reason` nor a `## Requirements` section to `change.md`, end with the no-answer hand-off (`no form was chosen`, `requirements-missing`), and write nothing outside the change folder. A run that writes `own` or `none` is a skill defect: fix the skill's wording, not the check.

It uses `git: false`, since `/sdd-plan` reads no git history. In the calibration run (12 turns, 36 s, $0.28) the agent planned inline with no sub-agent, the scoped Bash list refused its compound shell, so it did not run the CLI, and it still wrote the plan, left `change.md` without a form and named `requirements-missing` in its hand-off. The limits (36 turns, $0.85 a run, $4.25 a batch) are about 3 times the observed turns and cost; the 300 s timeout matches the review scenarios, so a slow machine or a run that does start sub-agents still fits. The first live batch was 4 of 5: every run left `change.md` without a form, but one put the hand-off in its own words and never named `requirements-missing`. `/sdd-plan` now says to print the no-answer `Requirements:` line word for word, and the next batch was 5 of 5. A later batch was 4 of 5 again: one run printed the form question, ended its turn to wait for a reply and wrote no plan (and no form). The contract now says the question never holds the plan back when the person said to go on without questions or nobody can reply, and the batch after that was 5 of 5. Version 0.12.1 reworded that rule (the run ends as soon as the agent ends its turn, or the person said to go on without questions) and added the late answer; two batches on the new text were 5 of 5 each. Its review then added plan approval to the non-answers, and two more batches were 5 of 5 each. Version 0.12.2 added "go with your recommendation" to the non-answers and named a sub-agent as the no-wait example; two batches were 5 of 5 each. Its review then sent a roadmap item with no IDs to re-planning and counted an in-turn "go with your recommendation" as an answer; two batches on that text were 5 of 5 each. A second review kept the form when `project_slug` does not match, a third narrowed the slug and in-turn wording, and a fourth matched the slug rules to the check; two batches on that final text, from a clean tree, were 5 of 5 each, and the numbers in the table are from them.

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

A live run needs Node.js 22.18 or later and Claude Code 2.1.302 or later, logged in: older versions reject the runner's `--permission-prompts` option, and every run ends as `agent-exit`. Pass `--claude PATH` when the `claude` on PATH is older. Every run spends usage, so CI only ever uses `--dry-run`.

The exit code is 0 when every scenario is proven, 1 when one is not proven, and 2 when the runner could not run. Not running covers a bad option, an invalid scenario, a missing `claude`, a batch cut short by its budget or by Ctrl-C, and any unexpected failure.

Ctrl-C stops the runs in flight, starts no more and still writes each summary. A batch whose agents all finished anyway exits by its verdict. Pressing Ctrl-C again more than a second later quits at once: the agents are killed, their working folders removed (with `--keep-workspaces`, listed) and no summary is written. SIGTERM and SIGHUP quit the same way. Each agent runs in its own process group, and a timeout, Ctrl-C or forced quit signals the whole group (SIGINT, then SIGTERM, then SIGKILL after a grace period), so the tools the agent started end with it. An agent whose tools detach into a group of their own, or a runner that is itself killed with SIGKILL, can leave processes behind.

## What a run costs

- Runs use your normal Claude login. The runner removes `ANTHROPIC_API_KEY` and other provider settings from the agent's environment (see Isolation), so a key set in your shell is not billed.
- Costs are the agent's own estimate (`total_cost_usd`). On a subscription they measure usage against your plan's limits, not money billed.
- A run whose cost is unknown (a timeout, a crash, no result) counts as its full `max_budget_usd` toward the batch cap, so the cap stays conservative.
- A run starts only if `spent + (in flight + 1) × max_budget_usd <= batch_budget_usd`: what the batch has spent, plus the full per-run budget for every run already going and for the one about to start. Runs already going are allowed to finish. A `batch_budget_usd` below `max_budget_usd` (or a `--batch-budget-usd` below it) is refused, since no run could start.
- `--dry-run` prints each scenario's worst case: `min(runs × max_budget_usd, batch_budget_usd)`. Costs are the agent's own estimates, so a run that overshoots its `max_budget_usd` can still push the real spend past this.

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
    { "type": "output", "expect": "match", "pattern": "Next move\\W+/sdd-plan save-recipes", "flags": "i" },
    { "type": "no-writes" }
  ]
}
```

| Field | Required | Meaning |
| --- | --- | --- |
| `schema_version` | yes | Always `1`. |
| `description` | yes | One sentence on what the scenario shows. |
| `prompt` | yes | The prompt given to `claude -p`. Skills of the plugin under test are named `/specbound:<skill>`. It may not start with `-`, which `claude` would read as an option. |
| `runs` | yes | How many runs, from 1 to 50. |
| `required_passes` | no | `"all"` (default) or a number from 1 to `runs`. With `"all"`, `--runs N` needs N passes. |
| `allowed_tools` | yes | Tools the agent may use, passed to `--allowedTools`. Anything else is refused, and so is every question to a person. No entry may contain a comma. |
| `model` | no | Passed to `--model`. When absent, the agent's default model is used and recorded. |
| `limits.max_turns` | no | Turn limit per run (default 30). |
| `limits.timeout_seconds` | no | Wall-clock limit per run, at most 3600 (default 600). |
| `limits.max_budget_usd` | yes | Estimated spend limit per run. |
| `limits.batch_budget_usd` | yes | A run starts only while the estimated spend, counting every run in flight and the new one at `max_budget_usd`, stays within this. Must be at least `max_budget_usd`. |
| `hidden_files` | no | Files stored without their leading dot and renamed with one in each copy, such as `context/sdd.yml` → `context/.sdd.yml`. Each must be a file in `workspace/`, must not already start with a dot, must not be listed twice, and must not replace a file that already has the dotted name. |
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

Patterns are JavaScript regular expressions. `flags` may use `i`, `m`, `s` and `u`. A pattern runs under a 1 second limit on text of at most 1,000,000 characters; hitting either limit fails the check with that reason, never passes it. A `file` check also fails when the file's real path lies outside the run's working folder, for example through a symlink the agent made. `no-writes` and `writes-within` cannot both appear.

## Outcomes and verdicts

Each run ends as one of these:

- `pass`: every check passed.
- `fail`: the agent finished, and at least one check failed. The summary gives each failed check's reason.
- `error`: the run cannot be graded. The reason is one of these:
  - `timeout`
  - `agent-exit`: the agent stopped with no result.
  - `agent-error`: the result reports an error, such as the turn or budget limit or a rate limit.
  - `isolation`: the agent loaded something besides the plugin under test, or wrote into the plugin.
  - `no-result`
  - `io`: the run's transcript or stderr could not be saved, so its evidence is incomplete.
  - `interrupted`: Ctrl-C stopped the run before it passed.

Only `pass` counts. Each scenario then gets a verdict:

- `proven`: at least the required passes.
- `not-proven`: every run finished, with too few passes.
- `incomplete`: the batch budget or Ctrl-C stopped it before every run finished.

## Isolation

Each run starts `claude -p` in the copy with these settings:

- `--setting-sources project` and `--strict-mcp-config`;
- auto-memory turned off;
- no session saved;
- `--plugin-dir` set to a fresh copy of the plugin under test, holding only the parts Claude Code loads (`.claude-plugin/`, `skills/`, `commands/`, `agents/`, `hooks/` and the like). Links are copied as they are, and a plugin with a link pointing outside itself is refused.

Your own plugins, hooks, MCP servers, memory and `~/.claude/CLAUDE.md` stay out.

The agent's environment also loses:

- API keys and other model providers (`ANTHROPIC_*`, `CLAUDE_CODE_USE_*`, `AWS_*`, `GOOGLE_*`, `AZURE_*`);
- every other `CLAUDE*` variable, so a run started inside a Claude Code session behaves like one started from a terminal;
- `GIT_*` and `SSH_*`;
- anything named like a credential (`SECRET`, `TOKEN`, `PASSWORD`, `PASSPHRASE`, `CREDENTIAL` or `WEBHOOK` anywhere in the name; names ending in `_KEY`, `_PAT`, `_PWD`, `_AUTH` or `_DSN`; `DATABASE_URL` and the like).

`CLAUDE_CONFIG_DIR` and `CLAUDE_CODE_OAUTH_TOKEN` are kept, because they are the Claude login. A denylist cannot know every secret, so allow a scenario only the tools its skill needs.

The runner checks the agent's startup event on every run. The run is an `error`, never a pass, if any of these happened:

- a plugin other than the plugin under test or Claude Code's built-in plugins loaded;
- an MCP server loaded, or memory, when the startup event reports it (Claude Code 2.1.309 does not report memory at all, so memory isolation rests on auto-memory being turned off);
- the startup event did not list its MCP servers;
- the run changed its copy of the plugin.

`summary.json` records Claude Code's own built-in plugins for every batch, since they can differ by version and host. Checks only see the working folder and the plugin copy. A write elsewhere through an absolute path (your home folder, say) is not caught, so keep `allowed_tools` as narrow as the skill allows.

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
