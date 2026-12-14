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

test("there are structure samples", () => {
  assert.ok(samples.length >= 7, `found only ${samples.length}`);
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
  test(`structure sample ${name}`, () => {
    const { actual, expected, code, stderr } = check(name);
    assert.equal(actual, expected);
    // Structure samples are not opted in to tracing, so structure alone sets the exit code.
    assert.equal(code, expected.startsWith("result\tfail\n") ? 1 : 0, stderr);
  });
}
