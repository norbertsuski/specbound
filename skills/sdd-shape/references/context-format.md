# Context folder format: what a structure check reports

This is the single source of truth for the structure check. It says which files of a
`context/` folder the check reads, and what it must report when a file doesn't have
the shape that the `sdd-*` skills write and read. It defines no format of its own:
each rule points to the skill or reference that already defines the value.

**Status:** from version 0.10.0, `specbound validate` runs this check next to the
requirement-tracing check (`requirement-tracing.md`); the `sdd-cli` skill documents it.

`CONTEXT_ROOT`, flat folders and per-app (legacy) folders are defined in
`context-resolution.md`. Paths below are relative to `CONTEXT_ROOT` unless stated
otherwise.

## Severity

One rule decides every severity:

- **error**: a named skill stops on the value, or reads it wrongly.
- **warning**: anything else that differs from what a skill writes.

The valid values of a field are all the values that a current skill writes or
reserves, so a folder never gets a finding for following a skill. Where skills
disagree, every value is accepted, and the rule below names each writer. A folder
that the skills wrote and that no one edited by hand gets no error, whatever its age.

## What is read

- Every context root, whether or not it has opted in to tracing. In a per-app folder
  the rules run once for each app's `CONTEXT_ROOT`, and `.sdd.yml` is checked once for
  the folder. The folder gets one result.
- **Changes**: each folder `changes/<change-id>/` that has a `change.md`. A folder
  without `change.md` is not a change and is not read. Its `plan.md` is read when it
  has one.
- **Projects**: each folder `foundation/<slug>/` with a PRD or a `roadmap.md`. Only the
  current PRD is read, as `requirement-tracing.md` defines it ("Current PRD").
- `archive/` and `foundation/archive/` are never read.
- Files are read as the "Reading files" section of `requirement-tracing.md` says:
  UTF-8 with or without a byte order mark, fenced code blocks and HTML comments
  ignored, sections from one `## ` heading to the next, quotes and `#` comments on
  values, the first of a repeated key, `\|` inside a table cell. An empty value and
  `null` count as a missing key, except for `archived_at`, where `null` is the value
  `/sdd-new` writes.
- A file that can't be read, or isn't UTF-8, gives no result: the check stops and
  names the file.

## `change.md`

Written by `/sdd-new` (`../../sdd-new/SKILL.md`, "Creation", step 5) and by `/sdd-plan` when it
creates the change. Later skills change `status`, `updated` and the verification
fields.

| Code | Severity | When | Why |
| --- | --- | --- | --- |
| `change-id-invalid` | error | `change_id` is missing, does not match `^[a-z][a-z0-9]*(-[a-z0-9]+)*$`, or is not the folder name | `/sdd-new` stops on an ID that is not kebab-case (`../../sdd-new/SKILL.md`, "Validation"). `/sdd-archive-project` and `/sdd-project-run` match `change_id` against the roadmap's Change ID, so a value that differs from the folder name puts the change under the wrong item (`../../sdd-archive-project/SKILL.md`, check 3; `../../sdd-project-run/references/project-state.md`, section 2) |
| `status-invalid` | error | `status` is missing or not one of `new`, `preparing`, `planned`, `plan_reviewed`, `implementing`, `implemented`, `impl_reviewed`, `archived` | Executors move a change to `implementing` only from the listed values, and `/sdd-project-run` derives an item's state from them (`../../sdd-run/references/verification-freshness.md`). The values are listed in `../../sdd-new/SKILL.md` |
| `created-invalid` | error | `created` is missing or not a valid `YYYY-MM-DD` date | `/sdd-archive` stops, because it names the archive folder after it (`../../sdd-archive/SKILL.md`, "Resolution", step 3) |
| `status-archived-active` | error | `status` is `archived` but the folder is still in `changes/` | `/sdd-archive` stops: "already archived in change.md but its folder is still under changes/" (`../../sdd-archive/SKILL.md`, "Resolution", step 3) |
| `field-missing` | warning | `title`, `updated` or `archived_at` is missing | `/sdd-new` writes all three |
| `date-invalid` | warning | `updated` or `verified_at` is not a valid `YYYY-MM-DD` date, or `archived_at` is neither `null` nor a UTC time such as `2026-12-14T10:00:00Z` | `/sdd-new` writes dates, `/sdd-archive` writes `archived_at` with `date -u +"%Y-%m-%dT%H:%M:%SZ"` |
| `app-mismatch` | warning | `app` is set in a flat root, or is missing or differs from the app's folder name in a per-app root | The frontmatter rule in `context-resolution.md` |
| `verification-incomplete` | warning | `status` is `impl_reviewed` without all four fields `verified_source` (`review:<path>` or `factory-log:run-<K>`), `verified_verdict` (`APPROVED`, `NEEDS ATTENTION`, `REJECTED`, `SKIPPED (trivial)` or `SKIPPED (declined)`), `verified_fingerprint` (`sha256:` and 64 hex digits) and `verified_at` | `../../sdd-run/references/verification-freshness.md` treats such a change as stale, which is allowed for changes reviewed before that contract |
| `progress-drift` | warning | `status` and the plan's Progress disagree: `implementing` with no step done, `implementing` with every step done, or `planned` with a step done | The drift rules in `../../sdd-plan/references/progress-format.md` ("Parsing contract for tooling"). Not reported when the change has no `plan.md` or its Progress has no steps |

- The ID of a `field-missing` or `date-invalid` finding is the key, such as
  `updated`. The other findings on `change.md` have no ID.
- `status` may move backwards (`../../sdd-run/references/verification-freshness.md`), so only its value is
  checked, never how it changed.
- The requirement fields (`project_slug`, `requirements`, `requirements_reason`) are
  checked by the tracing check, not here.

## `plan.md`

Written by `/sdd-plan`. The Progress section is defined in
`../../sdd-plan/references/progress-format.md`, and `**Depends on**:` in
`../../sdd-run/references/strategy-selection.md`.

- A **phase** starts at a line that starts with `## Phase `, a number and `: `, as the
  tracing check reads it. Its name is the rest of the line. Phases count only before
  `## Progress`.
- A phase's **dependencies** are on a line that starts with `**Depends on**:` between
  the phase's heading and its first `###` heading, like `**Covers**:`. The phases it
  names are each `Phase N` in the line. `—` names none, and other text is ignored.
- **Progress** is the section under `## Progress`. In it, `### Phase N: <name>` starts
  a phase's steps, and `#### Automated` and `#### Manual` divide them. Plans written
  before that division have the steps right under `### Phase N:`, and stay valid.
- A **checkbox line** is a line that starts, after any indentation, with `-`, `*` or
  `+`, a space and `[` with one character and `]`.
- A **step** is a checkbox line without indentation, of the form `- [ ] N.M <title>` or
  `- [x] N.M <title>`, where `N` is the number of the `### Phase N:` it is under and
  `M` is a whole number. Its **number as written** is the `N.M` right after the
  checkbox, whether or not the line is a step.
  A done step may end with ` — <sha>`. A done step without a SHA is valid: executors
  add it at the end of the phase, and older plans never had one.

| Code | Severity | When | Why |
| --- | --- | --- | --- |
| `plan-no-phases` | error | The plan has no phase | `/sdd-implement` counts phases from the `## Phase N:` headings and has nothing to run |
| `phase-duplicate` | error | Two phases have the same number | Executors and `/sdd-run` address a phase by its number (`phase N`, `### Phase N:` in Progress) |
| `depends-invalid` | error | `**Depends on**:` names a phase that the plan does not have, or the dependencies form a cycle, including a phase that names itself | `/sdd-run` stops on both (`../../sdd-run/references/strategy-selection.md`, "Validate the graph") |
| `progress-missing` | error | There is no `## Progress` heading, or more than one | Executors, `/sdd-archive` and `/sdd-project-run` read the state of a change only from Progress |
| `progress-mismatch` | error | The phase numbers of the `### Phase N:` headings in Progress differ from the plan's phases, or are in another order | Executors take the current phase from Progress and run the plan's phase with that number |
| `step-malformed` | error | A checkbox line in Progress is not a step, or two steps have the same `N.M` | Executors find and flip a step by its exact line (`- [ ] N.M <title>`), and a nested or misnumbered line is read as the wrong step |
| `progress-name-differs` | warning | The phase numbers match, but a `### Phase N:` heading in Progress has a different name from the plan's phase in the same position | `/sdd-plan` writes the same name in both places. Skills find a phase by its number |
| `checkbox-outside-progress` | warning | A phase has a checkbox line between its heading and the next `## ` heading | `../../sdd-plan/references/progress-format.md`: checkboxes live only in Progress. `/sdd-plan-review` also reports this |

- The ID of a `phase-duplicate`, `progress-name-differs` or `checkbox-outside-progress`
  finding is the phase, such as `Phase 2`. For `depends-invalid` it is the phase whose
  line names a missing phase, and every phase on a cycle. For `step-malformed` it is
  the number as written, such as `2.1`, or none when the line has no number. The
  other findings on `plan.md` have no ID.
- When there is no Progress, or more than one, `progress-mismatch`,
  `progress-name-differs`, `step-malformed` and `progress-drift` are not reported.
- Progress being at the bottom of the plan, and every success criterion having a step,
  are checked by `/sdd-plan-review`, not here.

## `roadmap.md`

Written by `/sdd-roadmap` (`../../sdd-roadmap/SKILL.md`, Step 7). `/sdd-archive` flips an
item to `done`, and `/sdd-archive-project` sets the roadmap's `status` to `archived`.

- The **table** is the first table under `## At a glance`, read as the tracing check
  reads it: columns found by name, outer pipes optional, backticks, asterisks and
  underscores around names and values ignored, the text of a link used.
- A **prerequisite** is each `F-NN` or `S-NN` in an item's `Prerequisites` cell, where
  no letter, digit or hyphen touches either end. Other text in the cell, such as
  "seeded ingredient table", is external state and never a finding.

| Code | Severity | When | Why |
| --- | --- | --- | --- |
| `roadmap-table-missing` | error | There is no table, or it lacks an `ID`, `Change ID`, `Prerequisites` or `Status` column | `/sdd-project-run` derives each item's state from these columns (`../../sdd-project-run/references/project-state.md`, section 2), and `/sdd-archive` closes an item in the table |
| `item-duplicate` | error | Two rows have the same ID | `/sdd-project-run` can't tell the items apart |
| `prerequisite-unknown` | error | A prerequisite is not the ID of a row | `/sdd-project-run` never finds it satisfied, so the item waits for ever. `/sdd-roadmap`'s self-review fails on it (check 5) |
| `prerequisite-cycle` | error | The prerequisites form a cycle, including an item that names itself | No item on the cycle can ever start. `/sdd-roadmap`'s self-review fails on it (check 5) |
| `item-id-invalid` | warning | An ID is not `F-` or `S-` and two digits | `/sdd-roadmap` writes `F-NN` and `S-NN` |
| `item-status-invalid` | warning | A status is not `proposed`, `ready`, `blocked`, `planning`, `in-progress` or `done` | `/sdd-roadmap` writes `proposed`, `ready` and `blocked` and reserves `planning` and `in-progress`; `/sdd-archive` writes `done`. `/sdd-project-run` reads only `done` and derives the rest |
| `frontmatter-invalid` | warning | A key of `project`, `version`, `status`, `created`, `updated`, `prd_version`, `main_goal`, `top_blocker` is missing, or one of these is outside its values: `status` (`draft`, `active`, `locked`, `archived`), `created` and `updated` (`YYYY-MM-DD`), `version` and `prd_version` (a whole number of 1 or more), `main_goal` (`market-feedback`, `quality`, `low-complexity`, `speed`, `learn`, `other`), `top_blocker` (`skills`, `capacity`, `time`, `decisions`, `external`, `motivation`, `none`) | `/sdd-roadmap` writes these keys and values, and `/sdd-archive-project` writes `status: archived` |
| `section-order` | warning | A required section is missing, or comes after a section that must follow it | `/sdd-roadmap`'s template. In order: `## Vision recap`, `## North star`, `## At a glance`, `## Baseline`, `## Foundations`, `## Slices`, `## Backlog Handoff`, `## Open Roadmap Questions`, `## Parked`, `## Done`. `## Streams` is optional, and other sections may be anywhere |

- The ID of `item-duplicate`, `item-id-invalid` and `item-status-invalid` is the row's
  ID as written, or none when the cell is empty. For `prerequisite-unknown` it is the
  unknown ID. For `prerequisite-cycle` it is every item on the cycle. For
  `frontmatter-invalid` it is the key, and for `section-order` the section's heading
  without `## `. `roadmap-table-missing` has no ID.
- When two rows have the same ID, the prerequisites of both count for that ID.
- When there is no table, `item-duplicate`, `prerequisite-unknown`,
  `prerequisite-cycle`, `item-id-invalid` and `item-status-invalid` are not reported.
- The other columns, the item bodies and `## Backlog Handoff` are checked by
  `/sdd-roadmap`'s self-review, not here. `PRD refs` is read by the tracing check.

## PRD

Written by `/sdd-prd` against `prd-schema.md`.

| Code | Severity | When | Why |
| --- | --- | --- | --- |
| `prd-version-mismatch` | warning | The frontmatter `version` is not the number in the file name (`prd.md` is 1) | `prd-schema.md`: the field mirrors the file name, which decides |
| `frontmatter-invalid` | warning | A key of `project`, `version`, `status`, `created`, `context_type` is missing, or one of these is outside its values: `status` (`draft`, `reviewed`, `locked`), `created` (`YYYY-MM-DD`), `context_type` (`greenfield`, `brownfield`), `delivery_mode` when present (`mvp`, `product-feature`) | `prd-schema.md`, "Frontmatter fields" |
| `section-order` | warning | A required section is missing, or comes after a section that must follow it | `prd-schema.md`: the 10 greenfield or 11 brownfield sections, in order, chosen by `context_type`. Not reported when `context_type` is missing or invalid |

- The ID of `frontmatter-invalid` is the key, and of `section-order` the section's
  heading without `## `. `prd-version-mismatch` has no ID. A wrong `version` is not
  also `frontmatter-invalid`.

## `.sdd.yml`

Written by `/sdd-init`. Its keys are defined in `context-resolution.md` (`layout`) and
`requirement-tracing.md` (`tracing`, `tracing_since`, which the tracing check reads).

| Code | Severity | When | Why |
| --- | --- | --- | --- |
| `marker-layout-invalid` | warning | `layout` has a value other than `flat` | `context-resolution.md` knows only `flat`. Without it the folder is per-app, unless it has a `foundation/` folder |
| `marker-audience` | warning | `audience` is in `.sdd.yml` | `audience` belongs in the gitignored `.sdd.local.yml` (`plain-mode.md`), and skills don't read it here |
| `marker-key-unknown` | warning | A key other than `layout`, `tracing`, `tracing_since` or `audience` | `context-resolution.md` |

- The ID of `marker-key-unknown` is the key. The other findings have no ID.

## Results

A finding has a severity, a code, the file it is about, relative to the context root,
and, where one applies, an ID. The same finding is never listed twice: two findings
with the same severity, code, file and ID are one.

The result is `fail` when there is at least one error, and `pass` otherwise. A folder
with no change and no project passes.

`pass` means that the files have the shape the skills read. It never means that the
work they describe is done.

## Compatibility

- A new warning needs no notice.
- A new error, or a warning that becomes an error, can fail a folder that passed, so
  it needs a release note.
- When a skill starts to write a new value, add it to the valid values here in the
  same change.
