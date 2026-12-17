# Change state samples

Small `context/` folders with the state that every reader must give each active change in them. The rules are in [change-state.md](../../skills/sdd-run/references/change-state.md). `specbound status`, `/sdd-help` when the CLI is missing, and the change-state model in `scripts/validate-orchestration-evals.sh` must all agree with these results (FR-009).

The tracing and structure samples in [`../tracing/`](../tracing/README.md) and [`../structure/`](../structure/README.md) have their own expected results and are not used here.

## What each sample shows

| Sample | Shows |
| --- | --- |
| `lifecycle` | A flat folder with one change for every state, every stale reason and every note: changes with no plan, a plan with no `## Progress`, a plan that isn't UTF-8, work not started and under way, Manual checks left, verification due (including a reviewed change from before the `verified_*` fields), each kind of stale snapshot, triage after REJECTED and after an untriaged NEEDS ATTENTION, and verified changes from a review file, a factory-log run, a triaged NEEDS ATTENTION, `SKIPPED (trivial)` and both `review:` path forms. Also a `changes/` folder with no `change.md`, which is not a change, and a roadmap that links two changes |
| `old-flat` | A flat folder that never opted in to tracing, with changes from before tracing: a plan whose Progress has no `#### Automated` or `#### Manual` headings (its steps count as Automated) and a reviewed change without `verified_*` fields (FR-015) |
| `old-per-app` | A per-app folder (`.sdd.yml` without `layout: flat`) with a change in each of two apps, one of them verified through a repository-relative `review:` path |
| `no-changes` | A folder with no `changes/` folder: no lines |

## Use a sample

Samples store their marker as `context/sdd.yml`, without the dot, so that no skill offers them as context folders in this repo. Copy the sample to a temporary folder, rename the marker to `.sdd.yml` there, and run the reader from the folder that holds the copied `context/`, so that repository-relative `review:` paths resolve.

## Expected results

`expected-status.tsv` holds one line per active change, in the format of "Samples" in `change-state.md`: the change folder, the state, the verification result, the stale reasons and the notes, separated by tabs, with `-` for none. Lines are sorted by byte order, as `LC_ALL=C sort` does, and the file ends with a newline; `no-changes` has an empty file.

Write expected results by hand from the rules. Never paste in the output of the tool you are testing.

## Change a sample

- Every state, stale reason and note in `change-state.md` must appear in at least one expected result.
- Don't use a Change ID from this repo's own roadmap, because skills look changes up by ID.
- `/sdd-impl-review-ci` matches any `context/changes/**/plan.md`. If this repo ever runs it, exclude `fixtures/`, or it could review a sample plan instead of the real one.
