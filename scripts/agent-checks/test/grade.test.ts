import * as assert from "node:assert/strict";
import { after, test } from "node:test";
import { grade, type RunEvidence } from "../grade.ts";
import type { Check } from "../scenario.ts";
import { cleanup, makeTree } from "./helpers.ts";

after(cleanup);

const NONE = { added: [], modified: [], deleted: [] };

function evidence(overrides: Partial<RunEvidence> = {}): RunEvidence {
  return { outputText: "", cwd: makeTree({}), changes: NONE, ...overrides };
}

function reasonOf(check: Check, ev: RunEvidence): string | undefined {
  const result = grade([check], ev);
  return result.results[0]?.reason;
}

test("output checks pass and fail in both directions", () => {
  const ev = evidence({ outputText: "Next: run /sdd-plan save-recipes" });
  assert.equal(reasonOf({ type: "output", expect: "match", pattern: "/sdd-plan save-recipes", flags: "" }, ev), undefined);
  assert.equal(
    reasonOf({ type: "output", expect: "match", pattern: "/sdd-init", flags: "" }, ev),
    "output: expected a match for //sdd-init/ but found none",
  );
  assert.equal(reasonOf({ type: "output", expect: "no-match", pattern: "error", flags: "" }, ev), undefined);
  assert.equal(
    reasonOf({ type: "output", expect: "no-match", pattern: "SDD-PLAN", flags: "i" }, ev),
    'output: expected no match for /SDD-PLAN/i but found "sdd-plan"',
  );
});

test("file checks need the file, then match its content", () => {
  const cwd = makeTree({ "reviews/impl-review.md": "# Review\n- **Verdict**: REJECTED\n" });
  const ev = evidence({ cwd });
  const verdict = "^- \\*\\*Verdict\\*\\*: (REJECTED|NEEDS ATTENTION)$";
  assert.equal(reasonOf({ type: "file", path: "reviews/impl-review.md", expect: "match", pattern: verdict, flags: "m" }, ev), undefined);
  assert.match(
    reasonOf({ type: "file", path: "reviews/impl-review.md", expect: "no-match", pattern: "REJECTED", flags: "" }, ev) ?? "",
    /^file reviews\/impl-review\.md: expected no match/,
  );
  assert.equal(
    reasonOf({ type: "file", path: "missing.md", expect: "no-match", pattern: "x", flags: "" }, ev),
    "file missing.md: missing after the run",
  );
  assert.equal(
    reasonOf({ type: "file", path: "reviews", expect: "match", pattern: "x", flags: "" }, ev),
    "file reviews: not a regular file after the run",
  );
});

test("no-writes passes on no changes and lists what changed otherwise", () => {
  assert.equal(reasonOf({ type: "no-writes" }, evidence()), undefined);
  const changes = { added: ["a.md", "b.md", "c.md", "d.md"], modified: ["e.md", "f.md"], deleted: ["g.md"] };
  assert.equal(
    reasonOf({ type: "no-writes" }, evidence({ changes })),
    "no-writes: the run changed 7 file(s): A a.md, A b.md, A c.md, A d.md, M e.md and 2 more",
  );
});

test("writes-within allows paths under a prefix by whole segments", () => {
  const ok = { added: ["out/report.md"], modified: ["out"], deleted: [] };
  assert.equal(reasonOf({ type: "writes-within", paths: ["out"] }, evidence({ changes: ok })), undefined);
  const bad = { added: ["outside.md", "out/x.md"], modified: ["outer/y.md"], deleted: [] };
  assert.equal(
    reasonOf({ type: "writes-within", paths: ["out"] }, evidence({ changes: bad })),
    "writes-within: changed outside out: M outer/y.md, A outside.md",
  );
});

test("a run passes only when every check passes", () => {
  const ev = evidence({ outputText: "ok" });
  const passing: Check = { type: "output", expect: "match", pattern: "ok", flags: "" };
  const failing: Check = { type: "output", expect: "match", pattern: "nope", flags: "" };
  assert.equal(grade([passing, { type: "no-writes" }], ev).passed, true);
  const mixed = grade([passing, failing], ev);
  assert.equal(mixed.passed, false);
  assert.deepEqual(mixed.results.map((r) => r.passed), [true, false]);
});
