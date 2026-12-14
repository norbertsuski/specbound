#!/usr/bin/env python3
"""Check the requirement tracing samples against the tracing contract.

This is a test aid for this repo, not the CLI. It proves that the rules in
skills/sdd-shape/references/requirement-tracing.md can be implemented and that
the expected results in fixtures/tracing/ are right. Retire it once the CLI from
roadmap item S-02 passes the same samples.

    python3 scripts/validate-tracing-samples.py                  check every sample
    python3 scripts/validate-tracing-samples.py path/to/context  print one folder's findings

With a folder, it exits 0 for pass or not-checked, 1 for fail, and 2 when the
path is not a context/ folder with a .sdd.yml marker or a file in it can't be read.
It never writes to the folder.

When this script and an expected result disagree, decide from the contract which
one is wrong. Never paste this script's output into an expected result.

Needs Python 3.9 or later and nothing else.
"""

import datetime
import difflib
import os
import re
import shutil
import sys
import tempfile
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
CONTRACT = REPO / "skills/sdd-shape/references/requirement-tracing.md"
SAMPLES = REPO / "fixtures/tracing"

CODES = {
    "opt-in-invalid": "error",
    "id-duplicate": "error",
    "id-malformed": "error",
    "roadmap-gap": "error",
    "id-unknown": "error",
    "requirements-missing": "error",
    "project-invalid": "error",
    "change-gap": "error or warning",
    "plan-gap": "error or warning",
    "priority-missing": "warning",
    "roadmap-outdated": "warning",
    "change-extra": "warning",
    "plan-extra": "warning",
    "code-block-unclosed": "warning",
    "folder-untraced": "info",
    "version-unsupported": "info",
    "project-untraced": "info",
    "project-no-roadmap": "info",
    "item-not-started": "info",
    "change-exempt": "info",
    "change-not-planned": "info",
    "change-no-behaviour": "info",
}

ID = r"(?:FR-[0-9]{3}|US-[0-9]{2})"
# No letter, digit or hyphen may touch either end. An underscore may (_FR-001_).
ID_IN_TEXT = re.compile(rf"(?<![^\W_])(?<!-){ID}(?![^\W_])(?!-)")
FR_LINE = re.compile(r"- (FR-[0-9]{3}): (.*)")
US_LINE = re.compile(r"### (US-[0-9]{2}): ")
# A line that looks like a definition: a list item or heading that starts with an ID,
# or any other line that starts with an ID and a colon.
LIKE_DEFINITION = re.compile(
    r"\s*(?P<marker>(?:[-*+]|[0-9]+[.)]|#+)\s+)?"
    r"[`*_]*(?:\[[^\]]*\][`*_\s]*)*"  # checkboxes and tags
    r"(?:\[[`*_]*)?(?P<id>(?:FR|US)-[0-9][A-Za-z0-9]*)[`*_\]]*(?P<colon>:)?"
)
# The last `Priority:` on the line counts, even when its value is unknown.
PRIORITY = re.compile(
    r"Priority:(?!.*Priority:) (?:([Mm]ust-have)|[Nn]ice-to-have)(?![\w-])"
)
FENCE = re.compile(r"\s*(?:(?:[-*+]|[0-9]+[.)])\s+)?(`{3,}(?=[^`]*$)|~{3,})")
TABLE_DIVIDER = re.compile(r"\s*\|?(?:\s*:?-+:?\s*\|)+(?:\s*:?-+:?)?\s*")

# Sentences that the samples and this script depend on. When one changes on purpose,
# change the samples and the code with it.
KEY_SENTENCES = """
In a per-app folder the one marker covers every app, and the rules run once for each app's `CONTEXT_ROOT`.
Ignore fenced code blocks and HTML comments in every Markdown file:
A block that is never closed runs to the end of the file.
A `<!--` is ordinary text when it is in inline code, is never closed, or is followed by another `<!--` before the next `-->`.
A section starts at its `## ` heading and ends at the next `## ` heading.
When a key appears more than once, the first one counts.
An empty value and `null` count as a missing key, except for `tracing` and `requirements`, where they are invalid values.
`foundation/archive/` is never read, so an archived project is not a project.
The `prd-vN.md` with the highest number, or `prd.md` when there is none.
The last `Priority:` on the line counts.
An FR with a missing or unknown priority counts as must-have.
When a file defines an ID more than once, the first definition counts.
A line that looks like a definition but doesn't have the exact format defines nothing. Report it as `id-malformed`
A line without `Priority:` is only a reference, and not malformed, when the same file defines its ID in the exact format.
A note about a requirement, such as one saying it was dropped, must not start with its ID.
An untraced PRD gets `project-untraced` and no other finding, except that a project's PRD can also get `id-malformed` and `code-block-unclosed`.
Ignore backticks, asterisks and underscores around a column name and around the value in an `ID`, `Change ID` or `Status` cell.
Ranges are not expanded: `FR-001 to FR-003` names two requirements, not three.
Archived changes are never checked.
`project_slug` must name a project whose roadmap has it, whatever the form.
Every FR and US on the change's roadmap item is then a `change-gap`, so these forms pass only when the item has none.
`own` IDs are never compared with a PRD or a roadmap.
If no traced project's roadmap has its Change ID and `project_slug` names a traced project, that project.
The first match ends the checks for that change.
Report `change-exempt` when `created` is on or before `tracing_since`, otherwise `requirements-missing`.
A change with a missing or malformed `created` is not exempt.
Only a line that starts with exactly `**Covers**:` counts.
A phase without the line covers no requirement.
Each change is judged separately, because several roadmap items can share a requirement.
a change is active for an item when it has the item's Change ID and belongs to the item's project.
`change-gap` and `plan-gap` are errors for a must-have and warnings for a nice-to-have.
`fail`: there is at least one error.
`not-checked`: the folder has no traced project and no change with the form `own`.
It never means that the code is done.
""".strip().split("\n")


# --- Reading files -------------------------------------------------------


class Unreadable(Exception):
    """A file can't be read, so there is no result."""


def read(path):
    """The text of a file, with every line break as \\n."""
    try:
        return path.read_text(encoding="utf-8-sig")
    except UnicodeDecodeError:
        raise Unreadable(f"{path} is not UTF-8") from None
    except OSError as error:
        raise Unreadable(f"{path}: {error.strerror}") from None


def parse_keys(lines):
    """Top-level `key: value` pairs, without quotes and trailing comments.

    The value is None when it counts as a missing key.
    """
    keys = {}
    for line in lines:
        match = re.match(r"([A-Za-z_][\w-]*):(?:\s+(.*))?$", line)
        if match:
            value = (match[2] or "").strip()
            quoted = re.match(r"""(["'])(.*?)\1\s*(?:\s#.*)?$""", value)
            value = quoted[2] if quoted else re.sub(r"(?:^|\s+)#.*$", "", value)
            empty = not value.strip() or (value == "null" and not quoted)
            if empty and match[1] not in ("tracing", "requirements"):
                value = None
            keys.setdefault(match[1], value)
    return keys


def split_frontmatter(text):
    """Return the frontmatter keys and the rest of the document."""
    lines = text.split("\n")
    if lines[0].rstrip() == "---":
        for end, line in enumerate(lines[1:], start=1):
            if line.rstrip() == "---":
                return parse_keys(lines[1:end]), "\n".join(lines[end + 1 :])
    return {}, text


def comment_start(line, position):
    """Where the next `<!--` outside inline code is, or -1."""
    while True:
        mark = re.compile(r"`+|<!--").search(line, position)
        if not mark:
            return -1
        if mark[0] == "<!--":
            return mark.start()
        position = mark.end()
        for closing in re.compile(r"`+").finditer(line, position):
            if len(closing[0]) == len(mark[0]):
                position = closing.end()
                break


class Lines(list):
    """Visible lines. `unclosed` is True when a code block is never closed."""

    unclosed = False


def visible_lines(text):
    """Lines of a Markdown body without fenced code blocks and HTML comments."""
    result = Lines()
    fence = None
    rest = text
    while rest:
        line, _, rest = rest.partition("\n")
        if fence:
            if re.fullmatch(rf"\s*{re.escape(fence[0])}{{{len(fence)},}}\s*", line):
                fence = None
            continue
        opening = FENCE.match(line)
        if opening:
            fence = opening[1]
            continue
        start = comment_start(line, 0)
        while start >= 0:
            after = line[start + 4 :] + "\n" + rest
            comment, closed, after = after.partition("-->")
            if closed and "<!--" not in comment:
                line, _, rest = (line[:start] + after).partition("\n")
                start = comment_start(line, start)
            else:  # ordinary text
                start = comment_start(line, start + 4)
        result.append(line)
    result.unclosed = fence is not None
    return result


def find_ids(text):
    return set(ID_IN_TEXT.findall(text))


def is_date(value):
    if not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value or ""):
        return False
    try:
        datetime.date.fromisoformat(value)
    except ValueError:
        return False
    return True


def section(lines, heading):
    """Lines under a `## ` heading, up to the next `## ` heading."""
    result = []
    inside = False
    for line in lines:
        if line.startswith("## "):
            inside = line.rstrip() == heading
        elif inside:
            result.append(line)
    return result


class Definitions:
    """The requirements that a PRD, or a change with its own, defines."""

    def __init__(self, lines, with_stories):
        self.must_have = {}  # ID -> bool, in document order
        self.duplicates = set()
        self.malformed = set()
        self.without_priority = set()
        self.has_fr = False
        references = set()  # malformed unless the ID is defined
        for line in lines:
            fr = FR_LINE.match(line)
            us = US_LINE.match(line) if with_stories else None
            if not (fr or us):
                like = LIKE_DEFINITION.match(line)
                if like and (like["marker"] or like["colon"]):
                    (self.malformed if "Priority:" in line else references).add(like["id"])
                continue
            rid = (fr or us)[1]
            if rid in self.must_have:
                self.duplicates.add(rid)
                continue
            priority = PRIORITY.search(fr[2]) if fr else None
            self.must_have[rid] = bool(us or not priority or priority[1])
            if fr:
                self.has_fr = True
                if not priority:
                    self.without_priority.add(rid)
        self.malformed |= references - set(self.must_have)

    def severity(self, rid):
        return "error" if self.must_have[rid] else "warning"


# --- Projects ------------------------------------------------------------


def current_prd(folder):
    """Return the path and version of the current PRD, or None."""
    versions = []
    if folder.is_dir():
        for path in folder.iterdir():
            match = re.fullmatch(r"prd-v([0-9]+)\.md", path.name)
            if match and path.is_file():
                versions.append((int(match[1]), path))
    if versions:
        version, path = max(versions)
        return path, version
    path = folder / "prd.md"
    return (path, 1) if path.is_file() else None


class Project:
    def __init__(self, folder, prd):
        self.slug = folder.name
        self.prd, self.version = prd
        _, body = split_frontmatter(read(self.prd))
        lines = visible_lines(body)
        self.prd_unclosed = lines.unclosed
        self.defs = Definitions(lines, with_stories=True)
        self.traced = self.defs.has_fr
        self.roadmap = folder / "roadmap.md"
        self.has_roadmap = self.roadmap.is_file()
        self.prd_version = None
        self.items = []
        self.roadmap_unclosed = False
        if self.has_roadmap:
            keys, body = split_frontmatter(read(self.roadmap))
            self.prd_version = keys.get("prd_version")
            lines = visible_lines(body)
            self.roadmap_unclosed = lines.unclosed
            self.items = roadmap_items(lines)

    def has_change(self, change_id):
        return any(item["Change ID"] == change_id for item in self.items)


def table_cells(line):
    """Cells of a table row. The outer pipes are optional, and `\\|` is text."""
    cells = [cell.strip() for cell in re.split(r"(?<!\\)\|", line.strip())]
    if not cells[0]:
        cells = cells[1:]
    if cells and not cells[-1]:
        cells = cells[:-1]
    return cells


def plain(cell):
    """The text of a cell without formatting or a link around it."""
    cell = cell.strip("`*_ ")
    link = re.fullmatch(r"\[(.*)\]\([^)]*\)", cell)
    return link[1].strip("`*_ ") if link else cell


def roadmap_items(lines):
    """Rows of the first table under `## At a glance`, with the IDs in `PRD refs`."""
    lines = section(lines, "## At a glance")
    for start, (line, divider) in enumerate(zip(lines, lines[1:])):
        if "|" in line and TABLE_DIVIDER.fullmatch(divider):
            break
    else:
        return []
    names = [plain(cell) for cell in table_cells(lines[start])]
    if not {"ID", "Change ID", "PRD refs", "Status"} <= set(names):
        return []
    items = []
    for line in lines[start + 2 :]:
        if "|" not in line:
            break
        cells = table_cells(line)
        item = dict(zip(names, cells + [""] * len(names)))
        for name in ("ID", "Change ID", "Status"):
            item[name] = plain(item[name])
        item["refs"] = find_ids(item["PRD refs"])
        items.append(item)
    return items


class Change:
    def __init__(self, folder, projects):
        self.id = folder.name
        self.folder = folder
        self.path = folder / "change.md"
        self.keys, self.body = split_frontmatter(read(self.path))
        self.unclosed = visible_lines(self.body).unclosed
        self.slug = self.keys.get("project_slug")

        # Which project the change belongs to. None when that is not settled.
        self.in_roadmaps = [p for p in projects.values() if p.has_change(self.id)]
        named = projects.get(self.slug)
        if named and named.traced and not any(p.traced for p in self.in_roadmaps):
            self.project = named
        elif len(self.in_roadmaps) == 1:
            self.project = self.in_roadmaps[0]
        elif self.in_roadmaps:
            self.project = next((p for p in self.in_roadmaps if p.slug == self.slug), None)
        else:
            self.project = named

    def is_untraced(self):
        candidates = [self.project] if self.project else self.in_roadmaps
        return bool(candidates) and not any(p.traced for p in candidates)

    def has_valid_project(self, projects, from_prd):
        if any(p.traced for p in self.in_roadmaps):
            return self.slug in [p.slug for p in self.in_roadmaps]
        return self.slug in projects if self.slug else not from_prd


# --- Checks --------------------------------------------------------------


class Check:
    """Checks one context/ folder and collects the findings."""

    def __init__(self, folder):
        self.folder = folder
        self.findings = set()
        self.anything_checked = False
        self.since = None

    def report(self, severity, code, path, rid="-"):
        if severity not in CODES[code].split(" or "):
            raise ValueError(f"{code} can't have the severity {severity}")
        name = path.relative_to(self.folder).as_posix()
        self.findings.add(f"{severity}\t{code}\t{name}\t{rid}")

    def run(self):
        """Return the lines of the result, as in expected-tracing.tsv."""
        marker = self.folder / ".sdd.yml"
        text = read(marker)
        keys = parse_keys(text.split("\n"))
        version = keys.get("tracing")
        self.since = keys.get("tracing_since")
        if version is None:
            self.report("info", "folder-untraced", marker)
        elif not re.fullmatch(r"0*[1-9][0-9]*", version):
            self.report("error", "opt-in-invalid", marker)
        elif int(version) > 1:
            self.report("info", "version-unsupported", marker)
        elif not is_date(self.since):
            self.report("error", "opt-in-invalid", marker)
        else:
            for root in self.context_roots(text):
                self.check_root(root)

        if any(finding.startswith("error\t") for finding in self.findings):
            result = "fail"
        else:
            result = "pass" if self.anything_checked else "not-checked"
        return [f"result\t{result}"] + sorted(self.findings, key=str.encode)

    def context_roots(self, marker_text):
        """One root for a flat folder, one for each app. See context-resolution.md."""
        if re.search(r"^layout:[ \t]*flat", marker_text, re.M) or (self.folder / "foundation").is_dir():
            return [self.folder]
        return sorted(path for path in self.folder.iterdir() if path.is_dir())

    def check_root(self, root):
        foundation = root / "foundation"
        loose_prd = current_prd(foundation)
        if loose_prd:
            self.report("info", "project-untraced", loose_prd[0])

        projects = {}
        if foundation.is_dir():
            for folder in sorted(foundation.iterdir()):
                prd = current_prd(folder)
                if prd and folder.name != "archive":
                    projects[folder.name] = Project(folder, prd)

        changes = []
        if (root / "changes").is_dir():
            for folder in sorted((root / "changes").iterdir()):
                if (folder / "change.md").is_file():
                    changes.append(Change(folder, projects))

        for project in projects.values():
            self.check_project(project, changes)
        for change in changes:
            self.check_change(change, projects)

    def check_definitions(self, defs, path):
        for rid in defs.duplicates:
            self.report("error", "id-duplicate", path, rid)
        self.check_format(defs, path)
        for rid in defs.without_priority:
            self.report("warning", "priority-missing", path, rid)

    def check_format(self, defs, path):
        for rid in defs.malformed:
            self.report("error", "id-malformed", path, rid)

    def check_project(self, project, changes):
        if project.prd_unclosed:
            self.report("warning", "code-block-unclosed", project.prd)
        if not project.traced:
            self.report("info", "project-untraced", project.prd)
            self.check_format(project.defs, project.prd)
            return
        self.anything_checked = True
        self.check_definitions(project.defs, project.prd)
        if not project.has_roadmap:
            self.report("info", "project-no-roadmap", project.prd)
            return
        if project.roadmap_unclosed:
            self.report("warning", "code-block-unclosed", project.roadmap)

        if project.prd_version != str(project.version):
            self.report("warning", "roadmap-outdated", project.roadmap)
        planned = set()
        for item in project.items:
            planned |= item["refs"]
            if item["Status"] == "done":
                continue
            for rid in item["refs"] - set(project.defs.must_have):
                self.report("error", "id-unknown", project.roadmap, rid)
            if not any(
                change.id == item["Change ID"] and change.project in (project, None)
                for change in changes
            ):
                self.report("info", "item-not-started", project.roadmap, item["ID"])
        for rid, must_have in project.defs.must_have.items():
            if must_have and rid not in planned:
                self.report("error", "roadmap-gap", project.roadmap, rid)

    def check_change(self, change, projects):
        path, keys, project = change.path, change.keys, change.project
        form = keys.get("requirements")

        # Order of checks. Step 1, no change.md, is handled in check_root.
        if change.is_untraced() and form != "own":
            return
        if change.unclosed:
            self.report("warning", "code-block-unclosed", path)
        if form is None:
            created = keys.get("created")
            if is_date(created) and created <= self.since:
                self.report("info", "change-exempt", path)
            else:
                self.report("error", "requirements-missing", path)
            return

        listed = set()
        own = None
        if form == "own":
            own = Definitions(
                section(visible_lines(change.body), "## Requirements"), with_stories=False
            )
            listed = set(own.must_have)
            valid = bool(listed)
        elif form == "none":
            valid = bool(keys.get("requirements_reason"))
        else:
            entries = re.fullmatch(r"\[(.*)\]", form)
            entries = [e.strip().strip("\"'") for e in entries[1].split(",")] if entries else []
            valid = bool(entries) and all(re.fullmatch(ID, e) for e in entries)
            listed = set(entries)
        if not valid:
            self.report("error", "requirements-missing", path)
            return

        from_prd = form not in ("own", "none")
        if not change.has_valid_project(projects, from_prd):
            self.report("error", "project-invalid", path)
            return

        # IDs and coverage
        if own:
            self.anything_checked = True
            self.check_definitions(own, path)
            defs = own
        elif from_prd:
            defs = project.defs
            for rid in listed - set(defs.must_have):
                self.report("error", "id-unknown", path, rid)
        else:
            self.report("info", "change-no-behaviour", path)
            defs = None

        if project and project.traced and project in change.in_roadmaps:
            refs = set()
            for item in project.items:
                if item["Change ID"] == change.id:
                    refs |= item["refs"]
            known = set(project.defs.must_have)
            listed_from_prd = listed if from_prd else set()
            for rid in (refs & known) - listed_from_prd:
                self.report(project.defs.severity(rid), "change-gap", path, rid)
            for rid in (listed_from_prd & known) - refs:
                self.report("warning", "change-extra", path, rid)

        plan = change.folder / "plan.md"
        if not plan.is_file():
            if listed:
                self.report("info", "change-not-planned", path)
            return
        covered, unclosed = covered_ids(plan)
        if unclosed:
            self.report("warning", "code-block-unclosed", plan)
        for rid in listed - covered:
            if rid in defs.must_have:
                self.report(defs.severity(rid), "plan-gap", plan, rid)
        for rid in covered - listed:
            self.report("warning", "plan-extra", plan, rid)


def covered_ids(plan):
    """IDs on the `**Covers**:` lines between a phase heading and its first `###`,
    and whether a code block in the plan is never closed."""
    _, body = split_frontmatter(read(plan))
    covered = set()
    in_phase_header = False
    lines = visible_lines(body)
    for line in lines:
        if re.match(r"###? ", line):
            in_phase_header = bool(re.match(r"## Phase [0-9]+: ", line))
        elif in_phase_header and line.startswith("**Covers**:"):
            covered |= find_ids(line)
    return covered, lines.unclosed


# --- Samples -------------------------------------------------------------


def check_sample(sample):
    """Return a list of problems with one sample."""
    marker = sample / "context/sdd.yml"
    expected = sample / "expected-tracing.tsv"
    missing = [path.name for path in (marker, expected) if not path.is_file()]
    if missing:
        return [f"missing {', '.join(missing)}"]
    with tempfile.TemporaryDirectory() as temp:
        copy = Path(temp) / "context"
        shutil.copytree(sample / "context", copy)
        (copy / "sdd.yml").rename(copy / ".sdd.yml")
        try:
            actual = "".join(line + "\n" for line in Check(copy).run())
        except Unreadable as error:
            return [str(error)]
    recorded = expected.read_bytes().decode("utf-8")
    if actual == recorded:
        return []
    return list(
        difflib.unified_diff(
            recorded.splitlines(), actual.splitlines(), "expected", "checker", lineterm="", n=0
        )
    ) or ["line endings or the final newline differ"]


def check_codes(samples):
    """Compare the contract's table with CODES and with the expected results."""
    rows = re.findall(
        r"^\| `([a-z-]+)` \| (error or warning|error|warning|info) \|", read(CONTRACT), re.M
    )
    problems = []
    if dict(rows) != CODES or len(rows) != len(CODES):
        different = sorted({code for code, _ in set(rows) ^ set(CODES.items())})
        problems.append(f"contract and script disagree on: {', '.join(different) or 'repeated codes'}")
    used = set()
    for sample in samples:
        expected = sample / "expected-tracing.tsv"
        if expected.is_file():
            fields = [line.split("\t") for line in read(expected).splitlines()[1:]]
            used |= {line[1] for line in fields if len(line) > 1}
    unused = [code for code, _ in rows if code not in used]
    if unused:
        problems.append(f"in no expected result: {', '.join(unused)}")
    return problems


def check_sentences():
    """Return the key sentences that the contract no longer has."""
    contract = " ".join(read(CONTRACT).split())
    return [f"not in the contract: {text}" for text in KEY_SENTENCES if text not in contract]


def check_samples():
    samples = sorted(p for p in SAMPLES.iterdir() if p.is_dir()) if SAMPLES.is_dir() else []
    results = [(sample.name, check_sample(sample)) for sample in samples]
    results.append(("result codes", check_codes(samples)))
    results.append(("key sentences", check_sentences()))
    if not samples:
        results.append(("samples", [f"none found in {SAMPLES.relative_to(REPO)}"]))
    failed = False
    for name, problems in results:
        if problems:
            failed = True
            print(f"FAIL: {name}")
            for problem in problems:
                print(f"    {problem}")
        else:
            print(f"  ok: {name}")
    print()
    print(f"validate-tracing-samples: {'FAILURES ABOVE' if failed else 'ALL SAMPLES PASSED'}")
    return 1 if failed else 0


def main(args):
    if not args:
        return check_samples()
    folder = Path(os.path.abspath(args[0]))  # keeps the name of a symlink
    if len(args) > 1 or folder.name != "context" or not (folder / ".sdd.yml").is_file():
        print("usage: validate-tracing-samples.py [path to a context/ folder with a .sdd.yml]", file=sys.stderr)
        return 2
    try:
        lines = Check(folder).run()
    except Unreadable as error:
        print(f"No result: {error}", file=sys.stderr)
        return 2
    print("\n".join(lines))
    return 1 if lines[0] == "result\tfail" else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
