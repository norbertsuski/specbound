// Runs every fixtures/structure/ sample through `validate`, as fixtures/structure/README.md
// says, and compares the structure findings with the hand-written expected result byte for byte.
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";
import { REPO, copySample, removeTree, runJson, sampleToTsv } from "./helpers.ts";

const SAMPLES = path.join(REPO, "fixtures/structure");
const samples = fs
  .readdirSync(SAMPLES, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

/**
 * Samples whose expected results need the roadmap, PRD and `.sdd.yml` rules, which come
 * in S-02 Phase 4. Phase 4 empties this list; a listed sample that already passes fails
 * the test below, so the list can't outlive its reason.
 */
const NOT_YET: ReadonlySet<string> = new Set(["every-warning", "old-folder", "roadmap-errors"]);

test("there are structure samples", () => {
  assert.ok(samples.length >= 7, `found only ${samples.length}`);
  for (const name of NOT_YET) assert.ok(samples.includes(name), `${name} is in NOT_YET but is not a sample`);
});

function check(name: string): { actual: string; expected: string; code: number | null; stderr: string } {
  const sample = path.join(SAMPLES, name);
  const expected = fs.readFileSync(path.join(sample, "expected-structure.tsv"), "utf8");
  const context = copySample(sample);
  try {
    const { code, doc, stderr } = runJson(["validate", "--root", context], path.dirname(context));
    return { actual: sampleToTsv(doc, "structure"), expected, code, stderr };
  } finally {
    removeTree(path.dirname(context));
  }
}

for (const name of samples) {
  if (NOT_YET.has(name)) {
    test(`structure sample ${name} still needs Phase 4 rules`, () => {
      const { actual, expected } = check(name);
      assert.notEqual(actual, expected, `${name} passes now: remove it from NOT_YET`);
    });
    continue;
  }
  test(`structure sample ${name}`, () => {
    const { actual, expected, code, stderr } = check(name);
    assert.equal(actual, expected);
    // Structure samples are not opted in to tracing, so structure alone sets the exit code.
    assert.equal(code, expected.startsWith("result\tfail\n") ? 1 : 0, stderr);
  });
}
