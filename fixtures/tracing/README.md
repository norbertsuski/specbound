# Requirement tracing samples

Small `context/` folders with the result that a tracing check must give for each. Use them to test anything that reads the format, in any language. The rules are in [requirement-tracing.md](../../skills/sdd-shape/references/requirement-tracing.md). From version 0.10.0, the CLI's tests (`npm test`) run every sample through `specbound validate`.

## What each sample shows

| Sample | Shows | Result |
| --- | --- | --- |
| `old-flat` | A flat folder that has not opted in is left alone, even with a gap in it | `not-checked` |
| `old-per-app` | The same for a per-app folder | `not-checked` |
| `upgraded-complete` | Older changes, changes not planned yet, finished work, quoted examples, archived files and an untraced project don't fail a folder that opted in | `pass` |
| `upgraded-per-app` | One marker covers two apps, whose projects share a name but not requirements | `pass` |
| `two-projects` | `FR-001` in one project is not `FR-001` in another, a change whose ID is in two roadmaps belongs to the project it names and starts only that project's item, PRD version 10 is newer than version 9, and a folder without a `layout` key can be flat | `fail` |
| `no-prd` | Changes with their own requirements, or with none and a reason | `pass` |
| `incomplete` | Every error except an invalid opt-in and a malformed ID, and an FR without a priority treated as a must-have | `fail` |
| `malformed-ids` | Requirements in almost the right format are errors, also in a PRD that is otherwise untraced. Lines that only refer to a requirement are not | `fail` |
| `drifted` | Every warning, and no errors | `pass` |
| `brownfield-traced` | A PRD for an existing system whose scope items have IDs and change tags is traced: every tag parses, a preserved must-have missing from the roadmap is a gap, a tagged nice-to-have missing from it is not, and an item without an ID is not read | `fail` |
| `prd-without-ids` | A PRD without FR IDs, and a PRD outside a project folder, are reported but never fail | `not-checked` |
| `newer-version` | A newer format version is not checked with version 1 rules | `not-checked` |
| `bad-opt-in` | An opt-in without a date is the only finding, even with a gap in the folder | `fail` |
| `bad-version` | The same for a `tracing` value that is not a number | `fail` |
| `bad-date` | The same for a date in the wrong format | `fail` |
| `unusual-files` | Unusual Markdown and YAML, such as a comment that is never closed, formatting around a Change ID or a repeated key, can't hide a gap | `fail` |
| `unclosed-code-blocks` | A code block that is never closed hides the rest of its file, and every file the check reads says so: a hidden FR leaves no gap, a hidden `**Covers**:` line does, and a PRD whose only FR is hidden is untraced. A change the check skips is not read | `fail` |
| `easy-to-miss` | `Nice-to-have` with a capital is a nice-to-have, `\|` inside a table cell is text, and a change in no roadmap that names an untraced project is skipped | `pass` |
| `covers-typo` | Only a line that starts with exactly `**Covers**:` covers a requirement. `**Covers:**` and `Covers:` cover nothing | `fail` |
| `skill-written` | Files written exactly as `/sdd-new` and `/sdd-plan` say pass: a list from the roadmap, `**Covers**:` lines (one after `**Depends on**:`), and `requirements: none` for an item with only NFR refs. Also files written as `/sdd-plan` says for a change on no roadmap, with its own requirements (one left uncovered) or with none and a reason, are checked the same way | `pass` |
| `waivers` | Every kind of bad record under `## Waivers` is an error: a wrong kind, a missing name, an impossible date, an empty reason, a missing ID, an ID the change doesn't list, a record in a change with `requirements: none`, and two records for one ID. A record in a code block doesn't count | `fail` |
| `waived-complete` | Valid `waived` and `checked` records are reported as infos, a commented-out record doesn't count, and a must-have that the plan leaves out but a person waived is only a `plan-gap` warning, so the folder passes | `pass` |

## Use a sample

Samples store their marker as `context/sdd.yml`, without the dot. With the real name, every skill would offer them as context folders in this repo. Copy the sample to a temporary folder, rename the marker to `.sdd.yml` there, and run the check on the copy. Never commit a file named `.sdd.yml` here.

## Expected results

`expected-tracing.tsv` holds the exact result of the tracing check:

- The first line is `result`, a tab, and `pass`, `fail` or `not-checked`.
- Every other line is one finding with four fields separated by tabs: severity, code, file and ID. The file is relative to the sample's `context/` folder and uses the real name `.sdd.yml`. The ID is `-` when there is none.
- Findings are unique and sorted by byte order, as `LC_ALL=C sort` does. The file ends with a newline.

Write expected results by hand from the rules. Never paste in the output of the tool you are testing.

These folders are deliberately minimal, so they are not used for other kinds of checks. The structure check has its own samples in [`../structure/`](../structure/README.md).

## Change a sample

- Don't use a Change ID from this repo's own roadmap, because skills look changes up by ID.
- `/sdd-impl-review-ci` matches any `context/changes/**/plan.md`. If this repo ever runs it, exclude `fixtures/`, or it could review a sample plan instead of the real one.
