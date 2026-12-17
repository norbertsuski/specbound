# Tracing in skills: how the skills write requirement IDs

This is the procedure that the `sdd-*` skills follow to write the requirement-tracing
fields. The format, and every rule for reading it, is in `requirement-tracing.md`.
This file links to those rules rather than defining them.

- `/sdd-new`, `/sdd-plan`, `/sdd-research` and `/sdd-frame` follow it when they create
  `change.md`.
- `/sdd-plan` also follows "Backfill and drift" before it plans, to settle the list
  the plan works from, "Changes on no roadmap" once the approach is agreed, and the
  plan sections ("Covers lines", "Coverage table" and "Uncovered requirements") when
  it writes the plan. It is the only skill that follows "Changes on no roadmap". Its
  "Re-planning a change that has a form" also serves a roadmap change whose item gives
  no ID.
- `/sdd-plan-review` checks a plan against the plan sections.
- `/sdd-impl-review` reads the person-written records under `## Waivers` in
  `change.md` when it judges the listed requirements, and its attended triage is the
  only place that writes one ("Waivers").

The check that this file keeps mentioning ("a check reports …") is `specbound validate`
(`../../sdd-cli/SKILL.md`). `/sdd-plan`, `/sdd-plan-review` and `/sdd-impl-review` run it
for their change as "Running `validate` for one change" in
`../../sdd-cli/references/running-the-cli.md` says, and say "Skipped …" when the CLI is
missing. Its findings never add a question to this procedure.

Everything here runs only in a folder that has opted in. In any other folder, skip
this file: write nothing new, ask nothing new and print nothing new.

It asks a question in only six cases: a Change ID is in several roadmaps, an existing
list or project differs from the roadmap, an existing value is invalid, a must-have is in no
phase, a change on no roadmap has no form, or the scope of a change with `own` or
`none` changed. Ask in the calling skill's voice, in plain words when its audience is
`plain` (`plain-mode.md`).

## Is the folder traced

1. Find the marker. For a flat root it is `$CONTEXT_ROOT/.sdd.yml`. For a per-app
   root, where `CONTEXT_ROOT` is `R/<app>`, it is `R/.sdd.yml`, one level up
   (`context-resolution.md`).
2. Read its `tracing` and `tracing_since` keys as `requirement-tracing.md` says
   ("Opt-in" and "Reading files"). The first occurrence counts, and a value may be in
   quotes and followed by a `# comment`.
3. Decide:
   - **No `tracing` key:** the folder is not traced. Stop here.
   - **`tracing: 1` and a valid `YYYY-MM-DD` date in `tracing_since`:** traced. Go on.
   - **Anything else** (a newer version, a missing or bad date, any other value): write
     no field, and print one line with the value and what a check makes of it, such as
     `Requirement tracing: .sdd.yml has tracing: 2 (version-unsupported), so this change gets no requirement list.`

## Find the roadmap item

The Change ID is the name of the change's folder.

1. List the projects in `$CONTEXT_ROOT/foundation/`: every `<slug>/` folder that holds
   a PRD. Never read `foundation/archive/`. Read each project's current PRD as
   `prd-schema.md` defines it ("Current PRD"). A project is traced when that PRD
   defines at least one FR ("Projects, PRDs and roadmaps" in `requirement-tracing.md`).
2. Read the `roadmap.md` of every project that has one, traced or not. Its items are
   the rows of the first table under `## At a glance`, read with the column, cell and
   link rules of "Roadmap" in `requirement-tracing.md`. Skip code blocks and HTML
   comments.
3. Keep the rows whose `Change ID` cell equals the Change ID exactly. When one
   project's roadmap has several such rows, the change gets all of them.
4. Decide the project:
   - **No project has the Change ID:** the change is off-roadmap.
   - **One project has it:** that project.
   - **Several have it:** when `change.md` already has a `project_slug` that names one
     of them, that project. Otherwise ask once which project the change belongs to,
     and list each project's slug and its matching item IDs.

## Build the list

This applies only when the project is traced.

1. Take the FR and US IDs written in the `PRD refs` cells of the matching rows, in the
   order they first appear, each one once. The ID rules of `requirement-tracing.md`
   apply: `NFR-001` is not `FR-001`, and `FR-001 to FR-003` names two IDs, not three.
   NFRs and section names are left out.
2. Keep only the IDs that the current PRD defines. For every ID it leaves out, print
   one line that names it as a roadmap problem, such as
   `Roadmap item S-04 refers to FR-099, which prd-v2.md does not define. Fix the roadmap or the PRD. The list leaves it out.`

## Write the fields

Put the keys in the frontmatter of `change.md`, right after `archived_at:` (and after
`app:` when there is one), one key per line. Print the case's line in the skill's
summary.

| Case | Keys | Line to print |
| --- | --- | --- |
| Traced project, at least one ID left | `project_slug: <slug>` and `requirements: [FR-002, US-01]`, the list on one line | `Requirements: FR-002, US-01 (roadmap item S-02 of <slug>)` |
| Traced project, no ID left | `project_slug: <slug>`, `requirements: none` and a reason in double quotes: `requirements_reason: "roadmap item S-02 lists no FR or US"`. When the item lists only IDs that the PRD doesn't define, the reason names them: `"roadmap item S-02 lists only FR-099, which the PRD does not define"` | `Requirements: none (roadmap item S-02 lists no FR or US)` |
| Untraced project | `project_slug: <slug>` only. A check skips a change whose project is untraced | `Requirements: none, because the PRD of <slug> has no FR IDs` |
| Off-roadmap | None | `Requirements: no list yet, because no roadmap has <change-id>. /sdd-plan settles it; until then a tracing check reports this change.` |

When the change gets several items, the reason and the line name all of them, as in
`roadmap items S-02 and S-05`.

## Backfill and drift

`/sdd-plan` runs this in a traced folder before it asks its first question, so that
research and the outline already know the requirements. It only decides the fields
here. It writes them to an existing `change.md` just before it writes `plan.md`, so a
plan that is never written leaves `change.md` as it was, and a change that the check
exempts stays exempt until a new plan for it is written.

- **No change folder yet**, and the call names its Change ID: run "Find the roadmap
  item" and "Build the list" and keep the result. Print the case's line now, once. When
  `/sdd-plan` creates `change.md`, it writes these fields as "Write the fields" says,
  without looking them up or asking again. An off-roadmap change is the exception:
  print no line here, and go on to "Changes on no roadmap", which settles its form and
  prints its line.

For an existing change, read the `requirements` key of `change.md`, of which the
first one counts, and act on what it holds:

- **No key:** run "Find the roadmap item" and "Build the list". The keys to write are
  the ones "Write the fields" gives that `change.md` doesn't already hold with that
  value. A key that is already there with that value, such as the `project_slug` of
  an untraced project's change, is left as it is. A key that holds a different value
  is replaced in place. No key is ever written twice. When there are keys to write,
  print the case's line starting with `Added`, as in
  `Added requirements: FR-002 (roadmap item S-02 of notes-app)`. When the change is
  off-roadmap, print no line here, and go on to "Changes on no roadmap". Otherwise,
  when there are no keys to write, say nothing. This also gives a list to a change
  created before the opt-in date, because planning it again is the time to add one.
- **`own` with at least one FR line under `## Requirements`, or `none` with a reason,**
  whatever `project_slug` holds: run "Find the roadmap item".
  - The change is off-roadmap: a person chose this form. Keep it for now. When the form
    is `none` and `project_slug` names an untraced project, a check skips the change,
    so say nothing, as "Changes on no roadmap" does. Otherwise, once the new approach is
    agreed, follow "Re-planning a change that has a form" in "Changes on no roadmap".
  - A roadmap has the change, and its item gives at least one ID ("Build the list"):
    act as the next case says, for `own` as for `none`.
  - A roadmap has the change, but its item gives no ID ("Write the fields" gives `none`
    or only `project_slug`): it lists no FR or US that the PRD defines, or its project
    is untraced. Keep the form; never replace it here.
    - On a traced project, `project_slug` must name that project, or a check reports
      `project-invalid`, for `own` as for `none`. When `project_slug` is missing,
      write it alone, set to that project, and say so in one line. When "Find the
      roadmap item" asked which project, write the person's answer the same way.
      Otherwise, when it names another project or no project at all, show both and
      ask once:
      set `project_slug` to the roadmap's project (recommended), or keep it as it is,
      which a check reports as `project-invalid`.
    - On an untraced project, leave `project_slug` as it is. Only an `own` whose
      `project_slug` names no project gets `project-invalid` there; say so in one line.
    - Say nothing more now. Once the new approach is agreed, follow "Re-planning a
      change that has a form", unless the project is untraced, the form is `none`
      and its `project_slug` names no traced project, which a check skips.
- **A list of IDs, or a form that the case above sends here:** work out what "Find
  the roadmap item" and "Build the list" give now.
  - The same project and the same IDs, in any order: say nothing.
    An `own` form never counts as the same IDs, because its IDs are never compared
    with a roadmap.
  - The roadmap no longer has the change: keep the fields, and print one line that
    says so.
  - Anything else: show what differs, that is the IDs the roadmap adds, the IDs it no
    longer has, and a different project. Then ask once: update `change.md` to match
    the roadmap (recommended), or keep it as it is. Updating rewrites `project_slug`,
    `requirements` and `requirements_reason` as "Write the fields" says, removes a
    `requirements_reason` that the new form doesn't have, removes the
    `## Requirements` section when the old form was `own`, and touches no other key.
    When an ID it removes has a record under `## Waivers`, say so, because a check
    then reports `waiver-unknown`. Keeping it is allowed, and a check reports the
    difference: `change-gap` or `change-extra` for the IDs, `project-invalid` for a
    different project.
- **Anything else** (an empty list, an entry that is not an FR or US ID, `own` with no
  FR line, `none` without a reason, any other value): say that a check reports it as
  `requirements-missing`. When a roadmap has the change, offer to rewrite it from the
  roadmap. When the change is off-roadmap, go on to "Changes on no roadmap", whose
  answer replaces the value.

## Changes on no roadmap

A change that no roadmap has, such as a fix, a docs or CI change or a `testing-*`
change, gets no list from a PRD. It can still pass a check with one of the other two
forms of "Change" in `requirement-tracing.md`: its own requirements
(`requirements: own`), or a statement that it has no behaviour to trace
(`requirements: none` with a reason). This section is how `/sdd-plan` settles which
one with the person. No other skill follows it: `/sdd-new`, `/sdd-research` and
`/sdd-frame` write no form for such a change and print the off-roadmap line of
"Write the fields".

It applies when all of these hold:

- the folder is traced;
- "Find the roadmap item" finds the change off-roadmap;
- `project_slug` in `change.md` does not name an untraced project (a check skips such
  a change, so say nothing);
- `change.md` has no valid `requirements` value, or does not exist yet.

A change that already has a valid `own` or `none`, whatever its `project_slug`,
follows "Re-planning a change that has a form" below instead (a `none` whose
`project_slug` names an untraced project excepted).

### When

Run it after the planning questions are answered and the approach is agreed, and
before the phase outline. The outline and the `**Covers**:` lines need the `own` IDs,
so the form must be known first. The fields are still written only when `plan.md` is
written, as "Backfill and drift" says, or later for an answer given after the hand-off.

### The proposal

Propose one form from the agreed scope:

- **`none`** only when the agreed work changes nothing that a user or a caller can
  observe: docs, CI, dependency updates, tests only, or a refactor that keeps
  behaviour.
- **`own`** for anything else. When unsure, propose `own`.

For `own`, draft one FR line per agreed behaviour, in the exact format of "Projects,
PRDs and roadmaps" in `requirement-tracing.md`, numbered from `FR-001`. The numbers
belong to this change alone, so they never clash with a PRD's. Use
`Priority: nice-to-have` only for what the person called optional.

```markdown
- FR-001: <Actor> can <behaviour>. Priority: must-have
```

For `none`, draft a one-sentence reason that says what the change touches and why no
behaviour changes, such as `only fixes typos in README.md, so nothing a user does
changes`. The reason is one line and holds no double quote.

### The question

Ask once, in the calling skill's voice. Show the proposal, then offer three choices:

1. accept it (recommended), with any edits the person makes to the lines or the
   reason in their answer;
2. switch to the other form;
3. leave the change without a list for now.

When the person switches, show the draft of the other form and let them correct it in
the same exchange. That is still the one question, not a second one, and the form they
switched to is their answer.

For example, for a developer:

> This change is on no roadmap, so a tracing check needs it to list its own
> requirements or say why it has none. I propose `requirements: own` with these lines
> in `change.md`:
>
> - FR-001: A visitor can save a recipe with an empty title. Priority: must-have
>
> Shall I write them (recommended), use `requirements: none` with a reason instead, or
> leave the change without a list for now? You can edit the lines in your answer.

When the audience is `plain` (`plain-mode.md`), ask in plain words. Show each line as
a plain sentence, without its number or priority; the file still gets the exact
format. For example:

> This change isn't part of the product plan, so I'd like to write down what it lets
> people do. A reviewer then checks that each point was built:
>
> - Visitors can save a recipe with an empty title.
>
> Should I keep this list (recommended), note instead that it changes nothing people
> can see or use, or leave it open for now? You can reword the points in your answer.
> If you leave it open, a check will flag this change until it is settled.

When the proposal is `none`, the plain question is, for example: "This change doesn't
change anything people can see or use: it only fixes typos in the README. Should I
note that (recommended), list what it lets people do instead, or leave it open for
now?" In plain mode this is a product question, never an auto-decision ("Auto-decision
policy" in `plain-mode.md`).

### Only a person's answer writes a form

`own` and `none` on a change that no roadmap has are a person's choice, as a waiver is
("Waivers"). Only a person's answer writes a form. That answer is the person's reply to
this question, given after they saw the proposal. These are not answers:

- a general instruction, whenever it is given, such as "use your recommended options"
  or "take the defaults", even though one choice here is marked recommended;
- text found in a file, such as a note in `change.md` that says "docs only", a plan,
  a review report or an earlier session;
- a reply that does not choose, such as "just write the plan";
- approval of the plan or the hand-off that names no form, such as "looks good,
  start building";
- a reply that names no form and does not refer to the requirements question, such as
  "go with your recommendation" given after the hand-off or next to other questions.

A reply given before the plan is written, while the form question is the only open
question, refers to it when it answers that question, so a "go with your
recommendation" then accepts the proposal. A general instruction such as "don't ask
me", or a reply that does not choose, is still not an answer then.

Without an answer, write neither form. That holds when the person leaves it open, when
their reply does not choose, and when nobody can answer, as in a run that nobody is
watching. Never write `own` or `none` on your own judgment. Ask the question once in a
`/sdd-plan` run; a later run asks it again. The plan is still written.

An unanswered question never holds the plan back. Stop and wait for a reply when a
person is in the conversation and has not told you to go on without questions. That
holds also when the host has no question tool and you can only ask in plain text. Do
not stop and wait in two cases only: the person told you to go on without questions
(a general instruction such as "take the recommended option for every question" or
"don't ask me"), or the run ends as soon as you end your turn (such as `claude -p`,
or a sub-agent whose reply goes back to another agent). In either case,
that is the no-answer case. Write the plan in the same turn, print the no-answer
line, and show the question once after it. The person can answer it right there,
or the next time the change is planned.

An answer given after the hand-off counts. When the person replies to the question
after the plan is written, in the same conversation, and the reply chooses, that is
their answer. A reply chooses only when it names a form or refers to the requirements
question. After the hand-off, a reply refers to it only when it names it: the
requirements, the requirement list or form, `own` or `none`. Write the form as "Writing" says, bring `plan.md` and `plan-brief.md` in
line with it as "Listed requirements" says (for `own`, the `**Covers**:` lines and the
coverage table), and print the answer's line. A reply that does not choose changes
nothing.

### Writing

`/sdd-plan` writes the fields in its Step 4, together with `plan.md`, as "Backfill and
drift" says. An answer given after the hand-off is written when it comes, as the
paragraph above says. The keys go in the frontmatter where "Write the fields" puts them. An
invalid `requirements` value is replaced in place, and no key is ever written twice.
Add no `project_slug` here: a roadmap change gets the one "Backfill and drift"
settled, and one that is already there otherwise stays as it is.

- **`own`:** `requirements: own`, and a `## Requirements` section in the body with the
  FR lines the person confirmed, one per line. The section goes after `## Notes` (at
  the end of the file when there is no `## Notes`) and before `## Waivers` when there
  is one.
- **`none`:** `requirements: none` and `requirements_reason: "<reason>"`, the reason
  in double quotes.
- **No answer:** no key. An invalid value that is already there stays as it is.

```markdown
## Notes

Saving a recipe with an empty title crashes the page.

## Requirements

- FR-001: A visitor can save a recipe with an empty title. Priority: must-have
- FR-002: A visitor can see a hint when the title is empty. Priority: nice-to-have
```

Print one line in the skill's summary, word for word, with only the IDs, the reason
and the Change ID filled in:

| Answer | Line to print |
| --- | --- |
| `own` | `Requirements: own, FR-001 and FR-002 (written in change.md)` |
| `none` | `Requirements: none (<reason>)` |
| No answer | `Requirements: no list, because no roadmap has <change-id> and no form was chosen. A tracing check reports this change (requirements-missing).` |

A change with no `requirements` key that was created on or before `tracing_since`
gets `change-exempt` from a check instead, so its no-answer line ends with
`(change-exempt)` in place of `(requirements-missing)`.

### Re-planning a change that has a form

This applies to an off-roadmap change that "Backfill and drift" kept with `own` or
`none`, whatever its `project_slug` holds (a `none` whose `project_slug` names an
untraced project excepted, as that case says), and to a roadmap change it kept because
the roadmap item gives no ID (on an untraced project, a `none` whose `project_slug`
names no traced project excepted). Once the new approach is agreed, compare it with the
form:

- **The same scope:** say nothing.
- **The scope adds behaviour that no FR line describes, drops behaviour that a line
  describes, or contradicts a `none`:** show the difference and ask once: update
  `change.md` (recommended), or keep it as it is.

An update follows "Writing":

- It keeps the ID of every line that stays, gives a new line the next unused number,
  and never reuses the number of a removed line.
- It removes what the new form doesn't have: `requirements_reason` when the form
  becomes `own`, and the `## Requirements` section when it becomes `none`.
- When a removed ID has a record under `## Waivers`, say so, because a check then
  reports `waiver-unknown`. A switch to `none` removes every ID.

The rule of "Only a person's answer writes a form" holds here too. Without an answer,
`change.md` stays as it is.

## Listed requirements

The plan sections below apply only when the change lists requirements. While
`/sdd-plan` plans, the change's fields are the ones that "Backfill and drift" and
"Changes on no roadmap" settled, even before they are written to `change.md`.

- With `requirements: [ … ]`, the listed IDs are the ones in the list. Each one's
  priority comes from the current PRD of the project that `project_slug` names.
- With `requirements: own`, they are the FR lines under `## Requirements` in
  `change.md`, which also give their priorities. For a form settled in this session,
  they are the lines the person confirmed.
- With `none`, nothing is listed. The plan gets no `**Covers**:` line, and the brief
  gets the one-line statement of "Coverage table" instead of a table.
- With no key or an invalid value, nothing is listed. The plan gets no `**Covers**:`
  line and the brief gets no coverage table.

Priorities follow "Projects, PRDs and roadmaps" in `requirement-tracing.md`. A US is
always a must-have, and so is an FR with no valid priority.

## Covers lines

Each phase that delivers a listed requirement, or part of one, gets one line naming it:

```markdown
## Phase 2: Tag a recipe

**Depends on**: Phase 1

**Covers**: FR-003, US-01

### Overview
```

- The line starts at the beginning of the line with exactly `**Covers**:`. It goes after
  the `## Phase N: ` heading, after the `**Depends on**:` line when there is one, and
  before `### Overview`, with a blank line around it.
- Name only listed IDs, spelled as they are listed and separated by commas. Never name
  an NFR, a section name or an ID that the change doesn't list, because a check reports
  that as `plan-extra`.
- A phase that delivers no listed requirement, such as one that only prepares the
  ground, gets no line. Several phases may name the same requirement.

## Coverage table

`plan-brief.md` gets a `## Requirement Coverage` section right after
`## Phases at a Glance`:

```markdown
## Requirement Coverage

Coverage shows where the work is planned. It does not show that the work is built.

| Requirement | Priority | Phase(s) |
| --- | --- | --- |
| FR-001 Add a recipe with a title and ingredients | must-have | 1 |
| US-01 Add a recipe | must-have | 1 |
| FR-003 Tag a recipe | nice-to-have | not covered: tags wait for user feedback |
```

- One row per listed ID, in the order of the list. The first column is the ID and a
  short title from its definition.
- `Phase(s)` holds the numbers of the phases whose `**Covers**:` line names it, or
  `not covered`, followed by the reason when there is one.
- For any change with `requirements: none`, the section holds one line instead of the
  note and the table: `No behaviour to trace (requirements: none): <reason>`.

## Uncovered requirements

Before you write `plan.md`, match the listed IDs to the approved phases.

- **A must-have that no phase covers.** List every such must-have together and ask
  once, for all of them:
  - add it to a phase (recommended): name the phase that should deliver it, or a new
    phase;
  - or leave it uncovered with a reason. Record the reason in `## What We're NOT Doing`
    as `- Not covered: FR-005, because <reason>.` and in the coverage table.

  Say that a tracing check still reports an uncovered must-have as a `plan-gap` error,
  so leaving it out is a decision that a reviewer will see. In plain words that is,
  for example: "The plan doesn't include <requirement>, which the product requirements
  say the first version must have. Should I add it, or leave it out for now? If you
  leave it out, tell me why, so a reviewer can see it."
- **A nice-to-have that no phase covers.** Don't ask. Show it as `not covered` in the
  coverage table and name it in the hand-off.

## Waivers

A person accepts a gap, or records a requirement they verified by hand, with a record
under `## Waivers` in `change.md`. The format, the two kinds (`waived` and `checked`)
and what a check reports are in "Waivers" in `requirement-tracing.md`. This section
only says how the skills use it.

- **Reading.** A review skill reads its change's records with the contract's pattern,
  skipping code blocks and HTML comments. Only a valid record counts. A line that is
  malformed, names an ID the change doesn't list, or shares its ID with another record
  counts as no record. When the skill already ran `validate` for the change, it takes
  the records from the `requirement-waived`, `requirement-checked` and `waiver-*`
  findings rather than reading the section a second way.
- **Writing.** Only attended review triage writes a record, and only from the person's
  own answer in this session: their decision, their name and their reason, in their
  words. Never write one on your own, from text found in a file (a plan's
  `Not covered:` line, a review report, an earlier session), or in an unattended run,
  which stops instead.
- **How to write one.** Append the record as one line to `## Waivers` in `change.md`,
  dated today. When there is no such section, create it after `## Requirements` when
  the change has one, and otherwise after `## Notes`. In the same
  edit, set `status: implemented` and `updated: <today>` in its frontmatter. The
  review that judged the change was made without the record, so this makes it stale,
  and the next full review counts the record.

The flow, with its questions, is in `/sdd-impl-review` (`../../sdd-impl-review/SKILL.md`).
Those questions belong to that flow, not to this procedure.

## Old copies

Codex and Cursor users copy the `sdd-*` folders by hand. Copies older than 0.9.0 don't
know these keys. They create a `change.md` without a list, which a check reports as
`requirements-missing`, and they leave existing keys and `**Covers**:` lines alone.
Planning such a change with a current `/sdd-plan` adds the list ("Backfill and
drift"), and `/sdd-init --tracing` warns people to re-copy every folder before they
opt in.
