// Guards that keep the two contracts, the CLI and the samples in step, beside the sample
// tests: each contract's code table equals the CLI's code→severity map, every code appears
// in at least one hand-written expected result, and the tracing contract keeps the sentences
// that the samples and the CLI depend on. These came from the retired F-01 Python checker.
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";
import { STRUCTURE_CODES } from "../src/checks/structure.ts";
import { TRACING_CODES } from "../src/checks/tracing.ts";
import { NOTES, REASONS, STATES } from "../src/state.ts";
import { REPO } from "./helpers.ts";

const REFERENCES = path.join(REPO, "skills/sdd-shape/references");

interface Family {
  check: "tracing" | "structure";
  contract: string;
  codes: Readonly<Record<string, string>>;
  /** Whether a code may have a row in more than one of the contract's tables. */
  repeats: boolean;
}

const FAMILIES: Family[] = [
  { check: "tracing", contract: "requirement-tracing.md", codes: TRACING_CODES, repeats: false },
  // `frontmatter-invalid` and `section-order` have a row in both the roadmap and the PRD table.
  { check: "structure", contract: "context-format.md", codes: STRUCTURE_CODES, repeats: true },
];

// Sentences that the samples and the CLI depend on. When one changes on purpose,
// change the samples and the code with it.
const KEY_SENTENCES = `
In a per-app folder the one marker covers every app, and the rules run once for each app's \`CONTEXT_ROOT\`.
Ignore fenced code blocks and HTML comments in every Markdown file:
A block that is never closed runs to the end of the file.
A \`<!--\` is ordinary text when it is in inline code, is never closed, or is followed by another \`<!--\` before the next \`-->\`.
A section starts at its \`## \` heading and ends at the next \`## \` heading.
When a key appears more than once, the first one counts.
An empty value and \`null\` count as a missing key, except for \`tracing\` and \`requirements\`, where they are invalid values.
\`foundation/archive/\` is never read, so an archived project is not a project.
The \`prd-vN.md\` with the highest number, or \`prd.md\` when there is none.
The last \`Priority:\` on the line counts.
An FR with a missing or unknown priority counts as must-have.
When a file defines an ID more than once, the first definition counts.
A line that looks like a definition but doesn't have the exact format defines nothing. Report it as \`id-malformed\`
A line without \`Priority:\` is only a reference, and not malformed, when the same file defines its ID in the exact format.
A note about a requirement, such as one saying it was dropped, must not start with its ID.
An untraced PRD gets \`project-untraced\` and no other finding, except that a project's PRD can also get \`id-malformed\` and \`code-block-unclosed\`.
Ignore backticks, asterisks and underscores around a column name and around the value in an \`ID\`, \`Change ID\` or \`Status\` cell.
Ranges are not expanded: \`FR-001 to FR-003\` names two requirements, not three.
Archived changes are never checked.
\`project_slug\` must name a project whose roadmap has it, whatever the form.
Every FR and US on the change's roadmap item is then a \`change-gap\`, so these forms pass only when the item has none.
\`own\` IDs are never compared with a PRD or a roadmap.
If no traced project's roadmap has its Change ID and \`project_slug\` names a traced project, that project.
The first match ends the checks for that change.
Report \`change-exempt\` when \`created\` is on or before \`tracing_since\`, otherwise \`requirements-missing\`.
A change with a missing or malformed \`created\` is not exempt.
Only a line that starts with exactly \`**Covers**:\` counts.
A phase without the line covers no requirement.
Each change is judged separately, because several roadmap items can share a requirement.
a change is active for an item when it has the item's Change ID and belongs to the item's project.
\`change-gap\` and \`plan-gap\` are errors for a must-have and warnings for a nice-to-have.
\`plan-gap\` for an ID with a valid \`waived\` record is a warning, whatever the priority.
The section is read only for a change that reaches step 6 of "Order of checks".
Every list item in the section must be a record.
^- (<FR or US ID>): (waived|checked) by (<name>) on (<YYYY-MM-DD>): (<reason>)$
None of that ID's records counts.
The form \`none\` lists nothing, so every record in such a change is unknown.
\`fail\`: there is at least one error.
\`not-checked\`: the folder has no traced project and no change with the form \`own\`.
It never means that the code is done.
`
  .trim()
  .split("\n");

/** The contract's result-code rows, `| \`code\` | severity |`, in document order. */
function contractRows(contract: string): [string, string][] {
  const text = fs.readFileSync(path.join(REFERENCES, contract), "utf8");
  const row = /^\| `([a-z-]+)` \| (error or warning|error|warning|info) \|/gm;
  return [...text.matchAll(row)].map((match) => [match[1]!, match[2]!]);
}

/** Every code used in the family's hand-written expected results. */
function usedCodes(check: string): Set<string> {
  const samples = path.join(REPO, "fixtures", check);
  const used = new Set<string>();
  for (const entry of fs.readdirSync(samples, { withFileTypes: true })) {
    const expected = path.join(samples, entry.name, `expected-${check}.tsv`);
    if (!entry.isDirectory() || !fs.existsSync(expected)) continue;
    for (const line of fs.readFileSync(expected, "utf8").split("\n").slice(1)) {
      const code = line.split("\t")[1];
      if (code !== undefined) used.add(code);
    }
  }
  return used;
}

for (const family of FAMILIES) {
  test(`${family.check}: the contract's code table equals the CLI's codes`, () => {
    const rows = contractRows(family.contract);
    assert.ok(rows.length > 0, `no code rows found in ${family.contract}`);
    const table: Record<string, string> = {};
    for (const [code, severity] of rows) {
      if (code in table) {
        assert.ok(family.repeats, `${code} has more than one row in ${family.contract}`);
        assert.equal(severity, table[code], `${code} has two severities in ${family.contract}`);
      }
      table[code] = severity;
    }
    assert.deepEqual(table, { ...family.codes });
  });

  test(`${family.check}: every code is in at least one expected result`, () => {
    const used = usedCodes(family.check);
    const unused = Object.keys(family.codes).filter((code) => !used.has(code));
    assert.deepEqual(unused, [], `in no fixtures/${family.check}/*/expected-${family.check}.tsv`);
  });
}

test("tracing: the contract keeps its key sentences", () => {
  const contract = fs.readFileSync(path.join(REFERENCES, "requirement-tracing.md"), "utf8").split(/\s+/).join(" ");
  const missing = KEY_SENTENCES.filter((sentence) => !contract.includes(sentence));
  assert.deepEqual(missing, []);
});

// --- change state: skills/sdd-run/references/change-state.md ------------------------

const CHANGE_STATE = path.join(REPO, "skills/sdd-run/references/change-state.md");

/** The codes in the first column of the table under a `## ` heading, in document order. */
function sectionCodes(heading: string): string[] {
  const text = fs.readFileSync(CHANGE_STATE, "utf8");
  const start = text.indexOf(`\n## ${heading}\n`);
  assert.ok(start >= 0, `change-state.md has no ## ${heading}`);
  const end = text.indexOf("\n## ", start + 1);
  const body = text.slice(start, end === -1 ? undefined : end);
  return [...body.matchAll(/^\| `([a-z-]+)` \|/gm)].map((match) => match[1]!);
}

const STATE_TABLES: [string, Readonly<Record<string, string>>][] = [
  ["States", STATES],
  ["Verification", REASONS],
  ["Notes", NOTES],
];

for (const [heading, codes] of STATE_TABLES) {
  test(`status: the ${heading} table of change-state.md equals the CLI's list, in order`, () => {
    assert.deepEqual(sectionCodes(heading), Object.keys(codes));
  });
}

test("status: every state, reason and note is in at least one expected result", () => {
  const samples = path.join(REPO, "fixtures", "status");
  const used = new Set<string>();
  for (const entry of fs.readdirSync(samples, { withFileTypes: true })) {
    const expected = path.join(samples, entry.name, "expected-status.tsv");
    if (!entry.isDirectory() || !fs.existsSync(expected)) continue;
    for (const line of fs.readFileSync(expected, "utf8").split("\n")) {
      for (const field of line.split("\t").slice(1)) for (const code of field.split(",")) used.add(code);
    }
  }
  const all = [...Object.keys(STATES), ...Object.keys(REASONS), ...Object.keys(NOTES)];
  assert.deepEqual(all.filter((code) => !used.has(code)), []);
});
