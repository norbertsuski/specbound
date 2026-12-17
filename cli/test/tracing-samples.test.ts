// Runs every fixtures/tracing/ sample through `validate`, as fixtures/tracing/README.md
// says, and compares the tracing findings with the hand-written expected result byte for byte.
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";
import { REPO, copySample, removeTree, runJson, sampleToTsv } from "./helpers.ts";

const SAMPLES = path.join(REPO, "fixtures/tracing");
const samples = fs
  .readdirSync(SAMPLES, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

test("there are tracing samples", () => {
  assert.ok(samples.length >= 22, `found only ${samples.length}`);
});

for (const name of samples) {
  test(`tracing sample ${name}`, () => {
    const sample = path.join(SAMPLES, name);
    const expected = fs.readFileSync(path.join(sample, "expected-tracing.tsv"), "utf8");
    const context = copySample(sample);
    try {
      const { code, doc, stderr } = runJson(["validate", "--root", context], path.dirname(context));
      assert.equal(sampleToTsv(doc, "tracing"), expected);
      // Tracing samples are deliberately minimal, so the structure check may fail them:
      // the exit code is 1 when either check fails.
      const structure = (doc.roots as { structure: { result: string } }[])[0]?.structure.result;
      const failed = expected.startsWith("result\tfail\n") || structure === "fail";
      assert.equal(code, failed ? 1 : 0, stderr);
    } finally {
      removeTree(path.dirname(context));
    }
  });
}
