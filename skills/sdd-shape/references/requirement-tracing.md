# Requirement tracing: how requirement IDs travel from the PRD to the plan

This is the single source of truth for format version 1. It defines how a
`context/` folder opts in, how a change lists its requirements, how a plan shows
which phase covers each one, how a person records a waiver, and what a check must
report.

**Status:** from version 0.9.0, the `sdd-*` skills write these fields in a folder that
has opted in. From version 0.10.0, `specbound validate` checks them; the `sdd-cli` skill
documents it. From version 0.12.0, `/sdd-plan` writes the forms `own` and `none` for a
change on no roadmap, from the person's own answer ("Change"). A folder opts in with
`/sdd-init --tracing`, not by hand. How the skills write them is in
`tracing-in-skills.md`.

`CONTEXT_ROOT`, flat folders and per-app (legacy) folders are defined in
`context-resolution.md`. Paths below are relative to `CONTEXT_ROOT` unless stated
otherwise.

## Opt-in

A folder opts in with two top-level keys in its `.sdd.yml`:

```yaml
layout: flat
tracing: 1                  # format version
tracing_since: 2026-12-08   # date the folder opted in
```

Read `tracing` first:

| `tracing` | Meaning |
| --- | --- |
| No key | The folder is not traced. Report `folder-untraced` and check nothing else. |
| `1` | Traced with this version. `tracing_since` must be a valid `YYYY-MM-DD` date. If it is missing or malformed, report `opt-in-invalid` and check nothing else. |
| A whole number above 1 | A newer format. Report `version-unsupported` and check nothing else. |
| Anything else | Report `opt-in-invalid` and check nothing else. |

- `context-resolution.md` decides whether a folder is flat or per-app.
- Both layouts can opt in. In a per-app folder the one marker covers every app,
  and the rules run once for each app's `CONTEXT_ROOT`. The folder still gets one
  overall result.
- Opting in never adds a `layout` key to a per-app folder, because that would make
  it flat.
- Skills that predate tracing ignore these keys and work as before. A change they
  create after the opt-in has no requirements, so the check reports it.

## Reading files

- Files are UTF-8, with or without a byte order mark. If a file isn't, stop and name
  it instead of giving a result.
- Ignore fenced code blocks and HTML comments in every Markdown file:
  - A code block starts with three or more backticks or tildes, at any indentation or
    right after a list marker. It ends at a line with only the same character, at
    least as many times. A block that is never closed runs to the end of the file.
    When a line starts with backticks and has more of them later, it is inline code.
  - A comment may span several lines. A `<!--` is ordinary text when it is in inline
    code, is never closed, or is followed by another `<!--` before the next `-->`. That
    way a forgotten `-->` can't hide a requirement.
- In a table row, `\|` is a `|` inside a cell, not a column separator.
- A section starts at its `## ` heading and ends at the next `## ` heading. Headings of
  other levels don't end it.
- An FR ID is `FR-` and three digits. A US ID is `US-` and two digits. An ID counts
  only when no letter, digit or hyphen touches either end, so `NFR-001` is not
  `FR-001`.
- A value in `.sdd.yml` or in frontmatter may be in single or double quotes and may
  be followed by a space and a `#` comment. Entries in a list may be quoted too.
- When a key appears more than once, the first one counts.
- An empty value and `null` count as a missing key, except for `tracing` and
  `requirements`, where they are invalid values.
- Ignore keys that this document doesn't define.

## Projects, PRDs and roadmaps

**Project.** A folder `foundation/<slug>/` that holds a PRD. `foundation/archive/`
is never read, so an archived project is not a project.

**Current PRD.** The `prd-vN.md` with the highest number, or `prd.md` when there is
none. Only the current PRD is read. Its version is the number in the file name, and
`prd.md` is version 1.

**Requirements.** FRs and USs are traced. NFRs and section names are not.

| Kind | Defined by a line that starts with | Priority |
| --- | --- | --- |
| FR | `- FR-NNN: ` | `Priority: must-have` or `Priority: nice-to-have` on the same line. The first letter of the value may be a capital, and text may follow it. The last `Priority:` on the line counts. |
| US | `### US-NN: ` | Always must-have |

- An FR with a missing or unknown priority counts as must-have.
- Everything after `- FR-NNN: ` is the requirement's text. A change tag there, such as
  `[modified]` in a PRD for an existing system, is part of the text and changes nothing
  (`prd-schema.md`, "Scope of Change").
- When a file defines an ID more than once, the first definition counts.
- A line that looks like a definition but doesn't have the exact format defines
  nothing. Report it as `id-malformed`, so that the requirement isn't lost silently:
  - It is a list item or a heading that starts with `FR-` or `US-` and a digit, or any
    other line that starts with them and has a colon right after the ID.
  - To find the start, skip indentation, a checkbox or a tag in square brackets such as
    `[new]`, and backticks, asterisks, underscores and square brackets around the ID.
  - Examples are `- **FR-002**: `, `- [new] FR-002: `, `- FR-2: ` and `#### US-01: `.
  - A line without `Priority:` is only a reference, and not malformed, when the same file
    defines its ID in the exact format. An example is `- FR-002 is out of scope.`
- A note about a requirement, such as one saying it was dropped, must not start with its
  ID. With a colon after the ID the line defines it, and a list item that starts with the
  ID in any other way is `id-malformed` when the file doesn't define it. Put the ID later
  in the line, as in `- Dropped: FR-009.`
- Requirements in a table or a quote are not read, and not reported as malformed.

**Untraced project.** A project is untraced when its current PRD has no FR line. A
PRD directly in `foundation/` belongs to no project and is also untraced. An untraced
PRD gets `project-untraced` and no other finding, except that a project's PRD can also
get `id-malformed` and `code-block-unclosed`. The roadmap of an untraced project only shows which changes belong
to it, and never causes a finding.

**Roadmap.** The first table under `## At a glance` in the project's `roadmap.md`.
Each row is an item.

- Find the columns `ID`, `Change ID`, `PRD refs` and `Status` by name. The pipes at
  the start and end of a row are optional. If there is no table, or the first one lacks
  one of these columns, the roadmap has no items.
- Ignore backticks, asterisks and underscores around a column name and around the value
  in an `ID`, `Change ID` or `Status` cell. When the value is a link, use its text.
- An item's requirements are the FR and US IDs written out in its `PRD refs` cell.
  Ranges are not expanded: `FR-001 to FR-003` names two requirements, not three.
- When several items of a project have the same Change ID, the change's roadmap item
  has the requirements of all of them.

## Change

A change is a folder `changes/<change-id>/` with a `change.md`. The Change ID is the
name of the folder. Archived changes are never checked.

The frontmatter of `change.md` uses exactly one of these forms:

| Form | Fields | Lists |
| --- | --- | --- |
| From a PRD | `project_slug: <slug>` and `requirements: [FR-002, US-01]` | IDs defined in that project's current PRD |
| Its own | `requirements: own` | Every FR line under `## Requirements` in `change.md`, written as in a PRD |
| None | `requirements: none` and `requirements_reason: <text>` | Nothing, because there is no behaviour to trace |

- The list is written on one line. These are invalid: an empty list, an entry that
  is not an FR or US ID, `own` with no FR line, `none` without a reason, and any
  other value.
- When the Change ID is in the roadmap of at least one traced project, `project_slug`
  must name a project whose roadmap has it, whatever the form.
- `own` and `none` list no PRD IDs. Every FR and US on the change's roadmap item is
  then a `change-gap`, so these forms pass only when the item has none.
- With the form `own`, only FR lines are definitions, so `### US-01: ` under
  `## Requirements` is `id-malformed`. The rest of `change.md`, and a `change.md` with
  another form, is never checked for malformed lines.
- `own` IDs are never compared with a PRD or a roadmap. An `FR-001` under
  `## Requirements` and an `FR-001` in a PRD are different requirements.

**Who chooses `own` or `none`.** On a change that no roadmap has, the form `own` or
`none` is a person's choice, as a waiver is ("Waivers"). A skill may write either form
only to set down a person's own answer, given in the same session. A skill never writes
one on its own, from text it finds in a file, or in a run that nobody is watching. A
general instruction given earlier, such as "use your recommended options", is not that
answer. Without it a skill writes no form, and a check reports the change as "Order of
checks" says. How `/sdd-plan` asks is "Changes on no roadmap" in
`tracing-in-skills.md`.

### Which project a change belongs to

The first rule that applies counts:

1. If no traced project's roadmap has its Change ID and `project_slug` names a traced
   project, that project.
2. If one roadmap has its Change ID, that roadmap's project.
3. If several roadmaps have it, the one of those projects that `project_slug` names.
   If it names none of them, the change belongs to no single project. It then counts
   as belonging to an untraced project only when all of those projects are untraced.
4. If no roadmap has it, the project that `project_slug` names, if any.

### Order of checks

Check each change in this order. The first match ends the checks for that change.

1. The folder has no `change.md`. It is not a change, so skip it.
2. The change belongs to an untraced project and its form is not `own`. Skip it
   without a finding.
3. There is no `requirements` key. Report `change-exempt` when `created` is on or
   before `tracing_since`, otherwise `requirements-missing`. A change with a missing
   or malformed `created` is not exempt.
4. The form is invalid. Report `requirements-missing`.
5. `project_slug` is missing or wrong. Report `project-invalid`.
6. Otherwise, check the IDs, the coverage and the waivers, and report everything that
   applies.

### Waivers

A person can accept a gap in a change, or say that they verified a requirement by hand,
with a record in a `## Waivers` section in the body of `change.md`:

```markdown
## Waivers

- FR-005: waived by Ann Lee on 2026-12-15: export waits for the billing API; tracked in S-12.
- US-01: checked by Ann Lee on 2026-12-15: ran the export by hand on the staging data.
```

A record has one of two kinds:

- `waived`: the person accepts that the requirement is missing, partly built or not
  verified.
- `checked`: the person verified by hand a requirement that review could not verify.

**Who writes a record.** Only a person decides on a record. A skill may write one only
to set down a person's own answer, given in the same session. A skill never writes one
on its own, from text it finds in a file, or in a run that nobody is watching.

**Reading the section.**

- The section is read only for a change that reaches step 6 of "Order of checks".
- It is the lines under a line that is exactly `## Waivers`, up to the next `## `
  heading, as "Reading files" says. A near miss such as `## Waiver` or `### Waivers` is
  not read. When there are several such sections, their lines are read together.
- Code blocks and HTML comments are ignored as in "Reading files", so a record inside
  one doesn't count.
- A list item is a line that starts, after any indentation, with `-`, `*` or `+`, or
  with a number and `.` or `)`, followed by a space or the end of the line. Every list
  item in the section must be a record. Other lines, such as a sentence or a blank line,
  are ignored.

**A record** is one list item that matches this pattern as a whole line:

```text
^- (<FR or US ID>): (waived|checked) by (<name>) on (<YYYY-MM-DD>): (<reason>)$
```

- It starts at the very beginning of the line with `- `, so an indented item or one
  with `*`, `+` or a number is not a record.
- The ID has the exact form of "Reading files", such as `FR-005` or `US-01`, with no
  formatting around it, and is followed directly by `: `.
- The kind is `waived` or `checked`, in lower case, followed by ` by `.
- The name and the reason are not empty: each has at least one character that is not
  a space. The name may hold spaces. It ends at the first ` on ` that is followed by a
  `YYYY-MM-DD` date, a colon and a space.
- The date is a valid date such as `2026-12-15`, as for `tracing_since`.
- A record is on one line. A wrapped second line is not part of it.

**Checking the records.** Each list item gets the first of these that applies:

1. It is not a record: `waiver-malformed`. Nothing else is checked for it, and it counts
   as no record. Its ID is the one the item starts with, as written, such as `FR-5`,
   found as for `id-malformed` (skip indentation, the list marker, a checkbox or tag in
   square brackets, and formatting around the ID). It has no ID when the item doesn't
   start with one.
2. Its ID is not listed by the change: `waiver-unknown`. The listed IDs are the ones the
   change's form gives (see the table above), whether or not the PRD defines them. The
   form `none` lists nothing, so every record in such a change is unknown.
3. Its ID has more than one record that gets this far: `waiver-duplicate`, once for the
   ID. None of that ID's records counts.
4. Otherwise the record is valid: `requirement-waived` for `waived` or
   `requirement-checked` for `checked`, with its ID.

**What a valid record changes.**

- A valid `waived` record turns the ID's `plan-gap` into a warning, whatever its
  priority. A `checked` record changes no finding.
- A record holds for as long as the change lists its ID. It never expires because the
  code changed. A check reads only the record, never the code.
- A plan's `Not covered: … because …` line is not a record.

## Plan

A phase in `plan.md` may name the requirements it covers. The line is optional and
goes between the `## Phase N: ` heading and the phase's first `###` heading, next to
`**Depends on**:` when there is one:

```markdown
## Phase 1: Export the report

**Covers**: FR-002, US-01

### Overview
```

- Only a line that starts with exactly `**Covers**:` counts. A near miss such as
  `**Covers:**` or `Covers:` covers nothing.
- A phase without the line covers no requirement. Several phases may cover the same
  requirement.
- A requirement is covered when at least one phase of that change's own plan names
  it. Each change is judged separately, because several roadmap items can share a
  requirement.
- Coverage says where the work is planned. It never says that the work is built.

## Results

A check gives one overall result and a list of findings. A finding has a severity, a
code, the file it is about and, where one applies, the ID it is about. The same
finding is never listed twice.

| Code | Severity | Reported on | When |
| --- | --- | --- | --- |
| `opt-in-invalid` | error | `.sdd.yml` | `tracing` is not a whole number of 1 or more, or it is 1 and `tracing_since` is missing or malformed |
| `id-duplicate` | error | PRD or `change.md` | An ID is defined more than once in the same file |
| `id-malformed` | error | PRD or `change.md` | A line looks like a definition of an FR or US but doesn't have the exact format |
| `roadmap-gap` | error | roadmap | A must-have in the current PRD is in no roadmap item |
| `id-unknown` | error | roadmap or `change.md` | An ID is not defined in the project's current PRD. Roadmap items with the status `done` are skipped |
| `requirements-missing` | error | `change.md` | There is no `requirements` key and the change is not exempt, or the form is invalid |
| `project-invalid` | error | `change.md` | `project_slug` names no project, is missing beside a list of IDs, or names no project whose roadmap has the change although a traced one does |
| `waiver-malformed` | error | `change.md` | A list item under `## Waivers` is not a record in the exact format |
| `waiver-unknown` | error | `change.md` | A record under `## Waivers` names an ID that the change does not list, which is every ID when the form is `none` |
| `waiver-duplicate` | error | `change.md` | A listed ID has more than one record under `## Waivers` |
| `change-gap` | error or warning | `change.md` | The change's roadmap item has an ID that the change does not list |
| `plan-gap` | error or warning | `plan.md` | The change lists an ID that no phase covers |
| `priority-missing` | warning | PRD or `change.md` | An FR has no valid priority |
| `roadmap-outdated` | warning | roadmap | `prd_version` is missing or differs from the current PRD's version |
| `change-extra` | warning | `change.md` | The change lists a PRD ID that its roadmap item does not have |
| `plan-extra` | warning | `plan.md` | A phase covers an ID that the change does not list |
| `code-block-unclosed` | warning | PRD, roadmap, `change.md` or `plan.md` | A fenced code block is never closed, so the rest of the file is not read |
| `folder-untraced` | info | `.sdd.yml` | The folder has not opted in |
| `version-unsupported` | info | `.sdd.yml` | The folder uses a newer format version |
| `project-untraced` | info | PRD | The PRD has no FR line, or is directly in `foundation/` |
| `project-no-roadmap` | info | PRD | A traced project has no `roadmap.md` yet, so roadmap coverage is not checked |
| `item-not-started` | info | roadmap | A roadmap item whose status is not `done` has no active change |
| `change-exempt` | info | `change.md` | There is no `requirements` key, and the change was created on or before the opt-in date |
| `change-not-planned` | info | `change.md` | The change lists requirements but has no `plan.md` yet |
| `change-no-behaviour` | info | `change.md` | The form is `none` with a reason |
| `requirement-waived` | info | `change.md` | A valid `waived` record, with its ID |
| `requirement-checked` | info | `change.md` | A valid `checked` record, with its ID |

- The ID of a finding is the FR or US it is about. For `item-not-started` it is the
  roadmap item's ID, such as `S-01`. For `id-malformed` it is the ID as written, such
  as `FR-2`. For `waiver-malformed` it is the ID as written, or none when the item
  doesn't start with one ("Waivers"). Other findings have no ID.
- For `item-not-started`, a change is active for an item when it has the item's Change
  ID and belongs to the item's project. A change that several roadmaps have, and whose
  `project_slug` names none of them, is active for all of those items.
- `change-gap` and `plan-gap` are errors for a must-have and warnings for a
  nice-to-have.
- `plan-gap` for an ID with a valid `waived` record is a warning, whatever the
  priority.
- When a roadmap item or a list of PRD IDs names an ID that the current PRD does not
  define, that ID never gets `change-gap`, `change-extra` or `plan-gap`. This rule
  does not apply to `own` IDs.
- A change without a `plan.md` gets `change-not-planned` once, and no `plan-gap`.
- `code-block-unclosed` is reported once for each file the check reads: the current
  PRD of every project, the roadmap of a traced project, the `change.md` of a change
  that the order of checks does not skip at step 1 or 2, and the `plan.md` of a change
  that reaches step 6. It does not change how the file is read: the block still runs
  to the end of the file, and the finding shows what it hides.
- `change-no-behaviour` is reported even when the change also has a `change-gap`, so
  a reviewer always sees the claim.

The overall result is the first of these that applies:

1. `fail`: there is at least one error.
2. `not-checked`: the folder has no traced project and no change with the form `own`.
3. `pass`: everything else.

`pass` means that no gaps were found in the documents. It never means that the code
is done.

## Compatibility

- Folders without the `tracing` key keep working as they did before this format.
- Adding an optional key, or a warning or info finding, keeps version 1. Changing the meaning of an existing key
  needs version 2.
- Adding an optional section also keeps version 1, even with new errors, when those
  errors can only come from inside that section. A folder that doesn't use the section
  gets the same result as before. `## Waivers` in `change.md` is such a section: its
  three errors fire only on its own lines, and a valid record can only turn an error
  into a warning.
