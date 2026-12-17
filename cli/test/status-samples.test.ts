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
