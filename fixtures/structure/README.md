# Context structure samples

Small `context/` folders with the result that a structure check must give for each. Use them to test anything that checks the shape of `change.md`, `plan.md`, roadmaps, PRDs and `.sdd.yml`, in any language. The rules are in [context-format.md](../../skills/sdd-shape/references/context-format.md). From version 0.10.0, the CLI's tests (`npm test`) run every sample through `specbound validate`.

The tracing samples in [`../tracing/`](../tracing/README.md) are deliberately minimal, so they have their own expected results and are not used here.

## What each sample shows

| Sample | Shows | Result |
| --- | --- | --- |
| `clean` | A flat folder written as the skills write it: a change in progress, a reviewed change with its verification fields, a new change without a plan, `**Depends on**:` lines, and external state in `Prerequisites` | `pass` |
| `clean-per-app` | The same for a per-app folder, with `app:` in each app's files, a brownfield PRD and a `.sdd.yml` without keys | `pass` |
| `old-folder` | A folder written by older skills gets warnings at most: no requirement fields, plans without Automated and Manual, done steps without a SHA, a roadmap with `status: archived` and the reserved statuses `planning` and `in-progress`, an older PRD next to the current one, and a review without verification fields | `pass` |
| `change-errors` | Every error on `change.md` | `fail` |
| `plan-errors` | Every error on `plan.md`, and a `**Depends on**:` line after the first `###` heading that is not read | `fail` |
| `roadmap-errors` | Every error on `roadmap.md`, including a duplicate ID, a cycle through an item that names itself, and external state that is never a finding | `fail` |
| `every-warning` | Every warning, and no errors | `pass` |

## Use a sample

Samples store their marker as `context/sdd.yml`, without the dot. With the real name, every skill would offer them as context folders in this repo. Copy the sample to a temporary folder, rename the marker to `.sdd.yml` there, and run the check on the copy. Never commit a file named `.sdd.yml` here.

## Expected results

`expected-structure.tsv` holds the exact result of the structure check:

- The first line is `result`, a tab, and `pass` or `fail`.
- Every other line is one finding with four fields separated by tabs: severity, code, file and ID. The file is relative to the sample's `context/` folder and uses the real name `.sdd.yml`. The ID is `-` when there is none.
- Findings are unique and sorted by byte order, as `LC_ALL=C sort` does. The file ends with a newline.

Write expected results by hand from the rules. Never paste in the output of the tool you are testing.

## Change a sample

- Every code in `context-format.md` must appear in at least one expected result.
- Don't use a Change ID from this repo's own roadmap, because skills look changes up by ID.
- `/sdd-impl-review-ci` matches any `context/changes/**/plan.md`. If this repo ever runs it, exclude `fixtures/`, or it could review a sample plan instead of the real one.
