import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { after, test } from "node:test";
import { grade, MAX_MATCH_CHARS, type RunEvidence } from "../grade.ts";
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

test("a regex that backtracks catastrophically fails the check with a reason, never passes", () => {
  const text = `${"a".repeat(40)}!`;
  const started = Date.now();
  for (const expect of ["match", "no-match"] as const) {
    const result = grade([{ type: "output", expect, pattern: "^(a+)+$", flags: "" }], evidence({ outputText: text }));
    assert.equal(result.passed, false);
    assert.match(result.results[0]?.reason ?? "", /ran longer than \d+ ms, so the check failed/);
  }
  assert.ok(Date.now() - started < 10_000, "the limit stopped the regex");
});

test("text over the length cap fails instead of being cut", () => {
  const long = "x".repeat(MAX_MATCH_CHARS + 1);
  const result = grade([{ type: "output", expect: "no-match", pattern: "never", flags: "" }], evidence({ outputText: long }));
  assert.equal(result.passed, false);
  assert.match(result.results[0]?.reason ?? "", /over the 1000000/);
  const atCap = grade([{ type: "output", expect: "no-match", pattern: "never", flags: "" }], evidence({ outputText: "x".repeat(MAX_MATCH_CHARS) }));
  assert.equal(atCap.passed, true);
});

test("a file check fails when the path leads outside the workspace through a symlink", () => {
  const outside = makeTree({ "secret.md": "VERDICT: PASS\n" });
  const cwd = makeTree({ "inside.md": "VERDICT: PASS\n" });
  fs.symlinkSync(path.join(outside, "secret.md"), path.join(cwd, "link.md"));
  fs.symlinkSync(outside, path.join(cwd, "dir"));
  const ev = evidence({ cwd });
  for (const p of ["link.md", "dir/secret.md"]) {
    const reason = reasonOf({ type: "file", path: p, expect: "match", pattern: "VERDICT: PASS", flags: "" }, ev);
    assert.match(reason ?? "", /resolves outside the workspace/, p);
  }
  // A link that stays inside is fine, and so is a plain file.
  fs.symlinkSync(path.join(cwd, "inside.md"), path.join(cwd, "same.md"));
  assert.equal(reasonOf({ type: "file", path: "same.md", expect: "match", pattern: "PASS", flags: "" }, ev), undefined);
  assert.equal(reasonOf({ type: "file", path: "inside.md", expect: "match", pattern: "PASS", flags: "" }, ev), undefined);
});
