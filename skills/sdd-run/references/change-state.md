# Change state — one derivation for every reader

The state of one active change, worked out from its files alone, and the one command to run next. `specbound status` (`../../sdd-cli/SKILL.md`) implements this file. `/sdd-help` applies it by hand when the CLI is missing, `/sdd-run` Step 2 (`../SKILL.md`) and `../../sdd-project-run/references/project-state.md` §2 read their in-flight states through it, and `scripts/validate-orchestration-evals.sh` models it. The samples in `fixtures/status/` (`fixtures/status/README.md`) hold the expected answers that all of them must give.

Nothing here is stored. Every reader derives the state again from the files; no state file or cache exists. The rules only read files: they never write, and they never run git.

## Which changes

An **active change** is a folder `changes/<change-id>/` under a flat context root, or `<app>/changes/<change-id>/` under a per-app root (`../../sdd-shape/references/context-resolution.md`), that holds a `change.md` file. Folders under `archive/` are not read. A folder in `changes/` without a `change.md` is not a change.

The rules work in every context root, whether or not it opted in to requirement tracing, and on changes written by older skills (FR-015). A missing field or file is an input like any other, never an error.

## Inputs

- `change.md`: the frontmatter keys `status`, `verified_source`, `verified_verdict`, `verified_fingerprint` and `verified_at`.
- `plan.md` in the change folder: its `## Progress` section, as `../../sdd-plan/references/progress-format.md` defines it.
- The evidence record that `verified_source` selects (see "Verification").
- For the roadmap item link only: the `## At a glance` table of every `foundation/<slug>/roadmap.md` in the same context root, never `foundation/archive/`. An item belongs to the change when its `Change ID` cell equals the change ID, read with the rules of "Roadmap" in `../../sdd-shape/references/requirement-tracing.md`. The link is a fact for the reader; it never changes the state. A roadmap that can't be read gives no links (`specbound status` names it in a warning) and hides no change.

Every file is read with the rules of "Reading files" in `../../sdd-shape/references/requirement-tracing.md`: UTF-8 with or without a byte order mark, fenced code blocks and HTML comments ignored, quotes and ` #` comments stripped from values, the first occurrence of a key counts, and an empty value or `null` counts as a missing key.

## Progress

Progress is read as `progress-format.md` says, and as `specbound validate` reads it:

- The plan must have exactly one `## Progress` heading. A **step** is a line `- [ ] N.M <title>` or `- [x] N.M <title>` under a `### Phase N: <name>` heading in that section, whose `N` is that phase's number. A checkbox line in Progress that is not such a step, or that repeats a step's number, is **malformed** (the plan errors `progress-missing` and `step-malformed` of `../../sdd-shape/references/context-format.md`).
- A step under a `#### Manual` heading is a **Manual** step. Every other step, including one under no `####` heading (plans written before the subsections existed), is an **Automated** step.
- A step is **done** when its box is `[x]` and **pending** when it is `[ ]`.

**Automated steps decide the state.** Manual steps never hold a change back from verification; their counts are reported so a reader sees what is left to check by hand. "Completion" in `progress-format.md` stays the all-steps display figure.

## Verification

This is `verification-freshness.md`'s snapshot check, done without git. The result is **current**, **stale** or **absent**:

- **absent** when `change.md` has none of the four `verified_*` keys.
- **current** when every check below passes.
- **stale** otherwise, with the reasons of every check that fails, in the order of this table.

| Reason | Check that fails |
| --- | --- |
| `automated-pending` | Progress has a pending Automated step, or the change has no readable Progress |
| `status-not-reviewed` | `status` is not `impl_reviewed` |
| `field-missing` | One of the four `verified_*` keys is missing |
| `field-invalid` | A `verified_*` key holds an invalid value: `verified_source` is not `review:<path>` or `factory-log:run-<K>`, `verified_verdict` is not one of `APPROVED`, `NEEDS ATTENTION`, `REJECTED`, `SKIPPED (trivial)`, `SKIPPED (declined)`, `verified_fingerprint` is not `sha256:` and 64 hex digits, or `verified_at` is not a valid `YYYY-MM-DD` date |
| `source-missing` | The record that a valid `verified_source` selects does not exist |
| `verdict-mismatch` | The selected record has no readable verdict, or its verdict differs from `verified_verdict` |

`source-missing` is checked only when `verified_source` is valid, and `verdict-mismatch` only when the record exists and `verified_verdict` is valid.

**The fingerprint is not checked.** Its scope needs git (dirty paths, and the paths of the commits that Progress names), so these rules report it as `not-checked`. A change can be `current` here while a skill that rebuilds the fingerprint finds code edited since the review: the skill's answer wins, and `/sdd-run`, `/sdd-impl-review` and `/sdd-project-run` keep rebuilding it before they rely on a snapshot.

**Selecting the record.** `verified_source` names exactly one record; no other review file or run is ever read in its place.

- `review:<path>`: the file at `<path>` relative to the repository root (for `specbound`, the folder it searches from: the nearest folder above with `.git`, or `--dir`, also when `--root` names a root elsewhere). When no regular file is there, the same path relative to the change folder, which older writers used (`review:reviews/impl-review.md`). Its verdict is the value of the first line `- **Verdict**: <verdict>`.
- `factory-log:run-<K>`: the first section `## Run <K> — <date>` of the change's `factory-log.md`, with `<K>` compared as a number. Its verdict is read from the section's first `- **Verification**:` line: after an `impl-review: ` or `reviewer: ` prefix, the value starts with one of the five verdicts and ends there or continues with ` (`. The section must have that line, or the record does not exist.
- A record exists only as a regular file inside the folder its path is read against (the repository root, or the change folder), once symlinks are resolved. An absolute `<path>`, a path that leaves that folder (`..`, or a symlink pointing out), or a folder or other non-regular file in its place counts as no record (`source-missing`), so a `verified_source` never makes a reader open a file elsewhere on the machine.

**Evidence.** A current snapshot is **positive** or **negative**, as `project-state.md` §2 grades it:

- positive: `APPROVED`, `SKIPPED (trivial)`, `SKIPPED (declined)`, and `NEEDS ATTENTION` from a review file with no line `- **Decision**: PENDING`;
- negative: `REJECTED`, `NEEDS ATTENTION` from a review file with at least one `- **Decision**: PENDING` line, and `NEEDS ATTENTION` from a factory log, which has no decisions to triage.

## States

Evaluated top-down; the first matching row is the state. `<id>` is the change ID, and `<N>` is a phase number.

| State | Rule | Next |
| --- | --- | --- |
| `unreadable` | `change.md` or `plan.md` exists but is not a readable UTF-8 regular file, or the selected record is a regular file that can't be read or is not UTF-8 | Fix the file the reason names |
| `unplanned` | The change has no `plan.md` | `/sdd-plan <id>` |
| `plan-invalid` | `plan.md` has no `## Progress` or more than one, a malformed checkbox line in Progress, or no step | `specbound validate --change <id>` |
| `ready` | A pending Automated step, and no step of any kind is done | `/sdd-implement <id> phase <N>`, the phase of the first pending Automated step |
| `in-progress` | A pending Automated step | `/sdd-implement <id> phase <N>`, the phase of the first pending Automated step |
| `needs-triage` | Verification is current and its evidence is negative | `/sdd-impl-review <id>` |
| `verified` | Verification is current and its evidence is positive | `/sdd-mr <id>`, or `/sdd-archive <id>` once it is merged |
| `manual-pending` | A pending Manual step | `/sdd-implement <id> phase <N>`, the phase of the first pending Manual step, which presents its manual checks |
| `needs-verification` | Every other change: every step done, and verification stale or absent | `/sdd-impl-review <id>` |

Why this order:

- Progress comes before `status`. A `status` that claims more than Progress shows is a note, never a state ("Progress is canonical; `change.md.status` is derived", `/sdd-run` Step 2).
- `needs-triage` and `verified` come before `manual-pending`, as in `project-state.md` §2: once every Automated step is done, a current snapshot decides, and unticked Manual steps stay visible in the counts. Without a current snapshot the manual checks come first. `/sdd-run` Step 2 differs in one case: with a current snapshot and a pending Manual step it still presents the manual checks before it reports the snapshot's verdict, so it may ask for those checks where this file names `/sdd-mr`.
- A change can reach `needs-triage` or `verified` only with every Automated step done, because a pending one makes the snapshot stale (`automated-pending`).

An `unreadable` change gets no other facts: its verification and notes are not worked out, and its reason names the file and why it can't be read.

## Notes

Notes report a `status` that disagrees with the files. They never change the state, and the CLI never fails because of one: `specbound validate` is the check that gates (`progress-drift`, `status-invalid` and `status-archived-active` in `../../sdd-shape/references/context-format.md`). Listed in the order of this table.

| Note | Meaning |
| --- | --- |
| `status-missing` | `status` is missing or is not one of the values `/sdd-new` defines |
| `archived-in-changes` | `status` is `archived`, but the folder is still in `changes/` |
| `status-ahead` | `status` claims more than the files show: it is `planned` or later while there is no `plan.md`, or `implemented` or `impl_reviewed` while an Automated step is pending |
| `status-behind` | The files show more than `status` says: it is `new` or `preparing` while Progress can be read, `planned` or `plan_reviewed` while a step is done, or `planned`, `plan_reviewed` or `implementing` while every Automated step is done |

`status-ahead` and `status-behind` are worked out only for the seven statuses before `archived`. Their rules about Progress apply only when Progress was read, that is when the state is `ready` or later; a `plan-invalid` change gets neither. `/sdd-run` normalizes `implementing` to `implemented` when it finishes a route; this file only reports.

## How the skills map onto these states

- `/sdd-run` Step 2 routes on the same files. Its rows that need judgment (whether to frame or research first) refine `unplanned`; its execution path is `ready` and `in-progress`; its manual gate is `manual-pending`, and it also presents pending Manual steps of a `needs-triage` or `verified` change; its fresh-verification row is `needs-verification`; its current-snapshot row is `needs-triage` or `verified`.
- `project-state.md` §2: an in-flight item is **in-progress** when its change is `ready`, `in-progress`, `manual-pending` or `needs-verification`, **needs-triage** when it is `needs-triage`, and **awaiting-closeout** when it is `verified` and no merge request is pending. **awaiting-merge** needs the project log, which these rules don't read. Because the fingerprint is not checked here, `/sdd-project-run` rebuilds it before it counts a `verified` change as satisfied.
- `/sdd-help` names the state and its next command.

## Samples

`fixtures/status/<sample>/` holds a `context/` folder (its marker named `sdd.yml`, as in the other sample families) and `expected-status.tsv`, written by hand from this file:

- One line per active change: five fields separated by tabs.
  1. the change folder relative to the sample's `context/`: `changes/<id>` or `<app>/changes/<id>`;
  2. the state;
  3. verification: `current`, `stale` or `absent`, or `-` for an `unreadable` change;
  4. the stale reasons, separated by commas in table order, or `-`;
  5. the notes, separated by commas in table order, or `-`.
- Lines are unique and sorted by byte order, as `LC_ALL=C sort` does. A file with lines ends with a newline; a sample with no active change has an empty file.
- Every state, reason and note in this file appears in at least one expected file.
