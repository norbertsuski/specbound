// Runs every fixtures/status/ sample through `status`, as fixtures/status/README.md says,
// and compares the states with the hand-written expected result byte for byte.
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";
import { REPO, copySample, removeTree, runJson, statusToTsv } from "./helpers.ts";

const SAMPLES = path.join(REPO, "fixtures/status");
const samples = fs
  .readdirSync(SAMPLES, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

test("there are status samples", () => {
  assert.ok(samples.length >= 4, `found only ${samples.length}`);
});

for (const name of samples) {
  test(`status sample ${name}`, () => {
    const sample = path.join(SAMPLES, name);
    const expected = fs.readFileSync(path.join(sample, "expected-status.tsv"), "utf8");
    const context = copySample(sample);
    try {
      // Run from the folder that holds the copied context/, so repository-relative
      // `review:` paths resolve, as the README says.
      const { code, doc, stderr } = runJson(["status", "--root", context], path.dirname(context));
      assert.equal(statusToTsv(doc), expected);
      assert.equal(code, 0, stderr);
    } finally {
      removeTree(path.dirname(context));
    }
  });
}

/** Every file under a folder, relative to it with `/` separators, sorted. */
function filesUnder(folder: string): string[] {
  return (fs.readdirSync(folder, { recursive: true, withFileTypes: true }) as fs.Dirent[])
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(folder, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"))
    .sort();
}

test("the help-reports-change-state scenario uses a lifecycle change byte for byte", () => {
  // The agent scenario must judge the same files the CLI's samples do, so it can't drift.
  const sample = path.join(SAMPLES, "lifecycle/context");
  const workspace = path.join(REPO, "fixtures/scenarios/help-reports-change-state/workspace/context");
  const change = "changes/done-manual-open";
  const files = filesUnder(path.join(workspace, change));
  assert.deepEqual(files, filesUnder(path.join(sample, change)));
  for (const file of [...files.map((name) => `${change}/${name}`), "sdd.yml"]) {
    assert.deepEqual(fs.readFileSync(path.join(workspace, file)), fs.readFileSync(path.join(sample, file)), file);
  }
  // The scenario expects `verified` and /sdd-mr, which is what the sample says.
  const expected = fs.readFileSync(path.join(SAMPLES, "lifecycle/expected-status.tsv"), "utf8");
  assert.match(expected, /^changes\/done-manual-open\tverified\t/m);
  const scenario = fs.readFileSync(path.join(REPO, "fixtures/scenarios/help-reports-change-state/scenario.json"), "utf8");
  assert.match(scenario, /Next move\\\\W\+\/sdd-mr done-manual-open/);
});
