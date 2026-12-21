// `specbound status`: options, root selection, the JSON and text output, and the edge
// cases the samples in fixtures/status/ don't show. The rules are in
// skills/sdd-run/references/change-state.md.
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { after, test } from "node:test";
import { makeTree, removeTree, run, runJson } from "./helpers.ts";

interface ChangeDoc {
  id: string;
  path: string;
  state: string;
  reason: string | null;
  status: string | null;
  progress: { automated: { done: number; total: number }; manual: { done: number; total: number } } | null;
  next_step: string | null;
  roadmap_items: { project: string; id: string }[];
  verification: { result: string; verdict: string | null; source: string | null; fingerprint: string; reasons: string[] } | null;
  notes: string[];
  next: string;
}

interface StatusDoc {
  schema_version: number;
  command: string;
  search_root: string;
  change: string | null;
  roots: { path: string; layout: string; apps: string[]; changes: ChangeDoc[]; error?: { code: string; message: string } }[];
  warnings: { code: string; path: string; message: string }[];
  note: string;
  error?: { code: string; message: string };
}

const FP = `sha256:${"ab".repeat(32)}`;
const FLAT = "layout: flat\n";

function change(id: string, status: string, extra: string[] = []): string {
  return ["---", `change_id: ${id}`, `title: ${id}`, `status: ${status}`, "created: 2026-01-01", "updated: 2026-01-01", "archived_at: null", ...extra, "---", "", "## Notes", "", "A change.", ""].join("\n");
}

function snapshot(source: string, verdict: string): string[] {
  return [`verified_source: ${source}`, `verified_verdict: ${verdict}`, `verified_fingerprint: ${FP}`, "verified_at: 2026-01-02"];
}

const PLAN = [
  "# Plan",
  "",
  "## Phase 1: One",
  "",
  "## Phase 2: Two",
  "",
  "## Progress",
  "",
  "### Phase 1: One",
  "",
  "#### Automated",
  "",
  "- [x] 1.1 Tests pass — abc1234",
  "",
  "#### Manual",
  "",
  "- [ ] 1.2 Page looks right",
  "",
  "### Phase 2: Two",
  "",
  "#### Automated",
  "",
  "- [ ] 2.1 Export works",
  "",
].join("\n");

const DONE_PLAN = "# Plan\n\n## Phase 1: One\n\n## Progress\n\n### Phase 1: One\n\n#### Automated\n\n- [x] 1.1 Tests pass\n";

const trees: string[] = [];
function tree(spec: Record<string, string>): string {
  const base = makeTree(spec);
  trees.push(base);
  return base;
}
after(() => {
  for (const base of trees) removeTree(base);
});

function status(args: string[], cwd: string): { code: number | null; doc: StatusDoc; stderr: string } {
  const result = runJson(["status", ...args], cwd);
  return { code: result.code, doc: result.doc as unknown as StatusDoc, stderr: result.stderr };
}

function only(doc: StatusDoc, id: string): ChangeDoc {
  const found = doc.roots.flatMap((root) => root.changes).filter((entry) => entry.id === id);
  assert.equal(found.length, 1, `expected one change ${id}`);
  return found[0]!;
}

test("help lists status and its usage", () => {
  assert.match(run(["--help"]).stdout, /^ {2}status +Show the state of each active change/m);
  const help = run(["status", "--help"]);
  assert.equal(help.code, 0);
  assert.match(help.stdout, /specbound status \[--root <path>\] \[--change <id>\] \[--dir <path>\] \[--json\]/);
});

test("the JSON document: every field of a change, the roadmap link and the note", () => {
  const base = tree({
    ".git/": "",
    "context/.sdd.yml": FLAT,
    "context/foundation/app/roadmap.md": "# Roadmap\n\n## At a glance\n\n| ID | Change ID | Status |\n| --- | --- | --- |\n| S-01 | `export` | ready |\n",
    "context/changes/export/change.md": change("export", "implementing"),
    "context/changes/export/plan.md": PLAN,
  });
  const { code, doc } = status([], base);
  assert.equal(code, 0);
  assert.equal(doc.schema_version, 1);
  assert.equal(doc.command, "status");
  assert.equal(doc.search_root, base);
  assert.equal(doc.change, null);
  assert.match(doc.note, /fingerprint is not checked/);
  assert.deepEqual(only(doc, "export"), {
    id: "export",
    path: "changes/export",
    state: "in-progress",
    reason: null,
    status: "implementing",
    progress: { automated: { done: 1, total: 2 }, manual: { done: 0, total: 1 } },
    next_step: "2.1 Export works",
    roadmap_items: [{ project: "app", id: "S-01" }],
    verification: { result: "absent", verdict: null, source: null, fingerprint: "not-checked", reasons: [] },
    notes: [],
    next: "/sdd-implement export phase 2",
  });
});

test("text output: one line per change, then its next step, stale reasons and notes", () => {
  const base = tree({
    ".git/": "",
    "context/.sdd.yml": FLAT,
    "context/changes/export/change.md": change("export", "implementing"),
    "context/changes/export/plan.md": PLAN,
    "context/changes/report/change.md": change("report", "implemented", snapshot("review:reviews/impl-review.md", "APPROVED")),
    "context/changes/report/plan.md": DONE_PLAN,
    "context/changes/report/reviews/impl-review.md": "- **Verdict**: APPROVED\n",
  });
  const result = run(["status"], base);
  assert.equal(result.code, 0, result.stderr);
  const lines = result.stdout.split("\n");
  assert.equal(lines[0], "context  flat");
  assert.equal(lines[1], "  export  in-progress         1/2  /sdd-implement export phase 2");
  assert.equal(lines[2], "    next step: 2.1 Export works");
  assert.equal(lines[3], "  report  needs-verification  1/1  /sdd-impl-review report");
  assert.equal(lines[4], "    verification: stale (status-not-reviewed: status is not impl_reviewed)");
  assert.match(result.stdout, /The code's fingerprint is not checked/);
});

test("--change shows one change; an unknown change does not run", () => {
  const base = tree({
    ".git/": "",
    "context/.sdd.yml": FLAT,
    "context/changes/one/change.md": change("one", "new"),
    "context/changes/two/change.md": change("two", "new"),
  });
  const { code, doc } = status(["--change", "two"], base);
  assert.equal(code, 0);
  assert.equal(doc.change, "two");
  assert.deepEqual(doc.roots[0]?.changes.map((entry) => entry.id), ["two"]);
  const missing = status(["--change", "three"], base);
  assert.equal(missing.code, 2);
  assert.equal(missing.doc.error?.code, "change-not-found");
});

test("--change finds a change in a per-app root", () => {
  const base = tree({
    ".git/": "",
    "context/.sdd.yml": "",
    "context/web/changes/dark-mode/change.md": change("dark-mode", "new", ["app: web"]),
    "context/admin/changes/users/change.md": change("users", "new", ["app: admin"]),
  });
  const { code, doc } = status(["--change", "dark-mode"], base);
  assert.equal(code, 0);
  assert.equal(doc.roots[0]?.layout, "legacy");
  assert.deepEqual(doc.roots[0]?.changes.map((entry) => entry.path), ["web/changes/dark-mode"]);
});

test("--root must name a folder with a marker", () => {
  const base = tree({ ".git/": "", "context/changes/": "" });
  const { code, doc } = status(["--root", "context"], base);
  assert.equal(code, 2);
  assert.equal(doc.error?.code, "bad-root");
});

test("no context root: a message, exit 0", () => {
  const base = tree({ ".git/": "" });
  const result = run(["status"], base);
  assert.equal(result.code, 0);
  assert.match(result.stdout, /^No context roots found under /);
});

test("a root inside a nested checkout is skipped with a warning", () => {
  const base = tree({
    ".git/": "",
    "context/.sdd.yml": FLAT,
    "worktree/.git": "gitdir: elsewhere\n",
    "worktree/context/.sdd.yml": FLAT,
  });
  const { code, doc } = status([], base);
  assert.equal(code, 0);
  assert.deepEqual(doc.roots.map((root) => root.path), ["context"]);
  assert.equal(doc.warnings[0]?.code, "nested-checkout");
});

test("a change.md that is not UTF-8 makes that change unreadable, and only that change", () => {
  const base = tree({
    ".git/": "",
    "context/.sdd.yml": FLAT,
    "context/changes/good/change.md": change("good", "new"),
    "context/changes/bad/change.md": "",
  });
  fs.writeFileSync(path.join(base, "context/changes/bad/change.md"), Buffer.from([0x2d, 0x2d, 0x2d, 0x0a, 0xff, 0x0a]));
  const { code, doc } = status([], base);
  assert.equal(code, 0);
  const bad = only(doc, "bad");
  assert.equal(bad.state, "unreadable");
  assert.equal(bad.reason, "changes/bad/change.md is not UTF-8");
  assert.equal(bad.next, "Fix changes/bad/change.md");
  assert.equal(bad.verification, null);
  assert.equal(only(doc, "good").state, "unplanned");
});

test("a plan.md that is a folder makes the change unreadable", () => {
  const base = tree({ ".git/": "", "context/.sdd.yml": FLAT, "context/changes/odd/change.md": change("odd", "planned"), "context/changes/odd/plan.md/": "" });
  assert.equal(only(status([], base).doc, "odd").state, "unreadable");
});

test("an unreadable roadmap is a warning: its links are left out, every change keeps its state", () => {
  const base = tree({ ".git/": "", "context/.sdd.yml": FLAT, "context/foundation/app/roadmap.md": "", "context/changes/one/change.md": change("one", "new") });
  fs.writeFileSync(path.join(base, "context/foundation/app/roadmap.md"), Buffer.from([0xff]));
  const { code, doc } = status([], base);
  assert.equal(code, 0);
  assert.equal(doc.roots[0]?.error, undefined);
  assert.equal(only(doc, "one").state, "unplanned");
  assert.deepEqual(only(doc, "one").roadmap_items, []);
  assert.deepEqual(
    doc.warnings.map((warning) => [warning.code, warning.path]),
    [["unreadable-file", "context"]],
  );
  assert.match(doc.warnings[0]?.message ?? "", /foundation\/app\/roadmap\.md is not UTF-8/);
});

test("a record outside its base is missing: absolute paths, .. and symlinks", () => {
  const base = tree({
    ".git/": "",
    "outside/impl-review.md": "- **Verdict**: APPROVED\n",
    "repo/.git/": "",
    "repo/context/.sdd.yml": FLAT,
    "repo/context/changes/abs/change.md": change("abs", "impl_reviewed", snapshot("review:ABS", "APPROVED")),
    "repo/context/changes/abs/plan.md": DONE_PLAN,
    "repo/context/changes/up/change.md": change("up", "impl_reviewed", snapshot("review:../outside/impl-review.md", "APPROVED")),
    "repo/context/changes/up/plan.md": DONE_PLAN,
    "repo/context/changes/link/change.md": change("link", "impl_reviewed", snapshot("review:reviews/impl-review.md", "APPROVED")),
    "repo/context/changes/link/plan.md": DONE_PLAN,
    "repo/context/changes/link/reviews/": "",
    "repo/context/changes/log/change.md": change("log", "impl_reviewed", snapshot("factory-log:run-1", "APPROVED")),
    "repo/context/changes/log/plan.md": DONE_PLAN,
  });
  const outside = path.join(base, "outside/impl-review.md");
  const abs = path.join(base, "repo/context/changes/abs/change.md");
  fs.writeFileSync(abs, fs.readFileSync(abs, "utf8").replace("review:ABS", `review:${outside}`));
  fs.symlinkSync(outside, path.join(base, "repo/context/changes/link/reviews/impl-review.md"));
  fs.writeFileSync(path.join(base, "outside/factory-log.md"), "## Run 1 — 2026-01-01\n\n- **Verification**: reviewer: APPROVED\n");
  fs.symlinkSync(path.join(base, "outside/factory-log.md"), path.join(base, "repo/context/changes/log/factory-log.md"));
  const { code, doc } = status([], path.join(base, "repo"));
  assert.equal(code, 0);
  for (const id of ["abs", "up", "link", "log"]) {
    assert.equal(only(doc, id).state, "needs-verification", id);
    assert.deepEqual(only(doc, id).verification?.reasons, ["source-missing"], id);
  }
});

test("a step title with U+2028 in it is still a step", () => {
  const plan = DONE_PLAN.replace(/(- \[x\] 1\.1 [^\n]*)/, "$1\u2028more");
  assert.notEqual(plan, DONE_PLAN);
  const base = tree({ ".git/": "", "context/.sdd.yml": FLAT, "context/changes/one/change.md": change("one", "implemented"), "context/changes/one/plan.md": plan });
  assert.equal(only(status([], base).doc, "one").state, "needs-verification");
  const validate = runJson(["validate", "--change", "one"], base).doc as unknown as { roots: { findings: { code: string }[] }[] };
  assert.deepEqual(validate.roots[0]?.findings.filter((finding) => finding.code === "step-malformed"), []);
});

test("a review: path resolves against the repository root first, then the change folder", () => {
  const base = tree({
    ".git/": "",
    "app/context/.sdd.yml": FLAT,
    "app/context/changes/one/change.md": change("one", "impl_reviewed", snapshot("review:app/context/changes/one/reviews/impl-review.md", "APPROVED")),
    "app/context/changes/one/plan.md": DONE_PLAN,
    "app/context/changes/one/reviews/impl-review.md": "- **Verdict**: APPROVED\n",
    // Both exist: the repository-relative one wins, and it says REJECTED.
    "reviews/impl-review.md": "- **Verdict**: REJECTED\n",
    "app/context/changes/two/change.md": change("two", "impl_reviewed", snapshot("review:reviews/impl-review.md", "APPROVED")),
    "app/context/changes/two/plan.md": DONE_PLAN,
    "app/context/changes/two/reviews/impl-review.md": "- **Verdict**: APPROVED\n",
  });
  const { doc } = status([], path.join(base, "app"));
  assert.equal(only(doc, "one").state, "verified");
  assert.equal(only(doc, "two").state, "needs-verification");
  assert.deepEqual(only(doc, "two").verification?.reasons, ["verdict-mismatch"]);
});

test("factory-log runs: the number is compared as a number, and a run without Verification is missing", () => {
  const log = "# Factory Log\n\n## Run 1 — 2026-01-01\n\n- **Verification**: reviewer: APPROVED\n\n## Run 2 — 2026-01-02\n\n- **Result**: stopped\n";
  const base = tree({
    ".git/": "",
    "context/.sdd.yml": FLAT,
    "context/changes/one/change.md": change("one", "impl_reviewed", snapshot("factory-log:run-01", "APPROVED")),
    "context/changes/one/plan.md": DONE_PLAN,
    "context/changes/one/factory-log.md": log,
    "context/changes/two/change.md": change("two", "impl_reviewed", snapshot("factory-log:run-2", "APPROVED")),
    "context/changes/two/plan.md": DONE_PLAN,
    "context/changes/two/factory-log.md": log,
  });
  const { doc } = status([], base);
  assert.equal(only(doc, "one").state, "verified");
  assert.deepEqual(only(doc, "two").verification?.reasons, ["source-missing"]);
});

test("verdict text in a review or a log must be exact", () => {
  const base = tree({
    ".git/": "",
    "context/.sdd.yml": FLAT,
    "context/changes/one/change.md": change("one", "impl_reviewed", snapshot("review:reviews/impl-review.md", "APPROVED")),
    "context/changes/one/plan.md": DONE_PLAN,
    "context/changes/one/reviews/impl-review.md": "```\n- **Verdict**: APPROVED\n```\n\n- **Verdict**: APPROVED!\n",
    "context/changes/two/change.md": change("two", "impl_reviewed", snapshot("factory-log:run-1", "NEEDS ATTENTION")),
    "context/changes/two/plan.md": DONE_PLAN,
    "context/changes/two/factory-log.md": "## Run 1 — 2026-01-01\n\n- **Verification**: reviewer: NEEDS ATTENTIONS\n",
  });
  const { doc } = status([], base);
  // The verdict in a code block is not read, and `APPROVED!` is no verdict.
  assert.deepEqual(only(doc, "one").verification?.reasons, ["verdict-mismatch"]);
  assert.deepEqual(only(doc, "two").verification?.reasons, ["verdict-mismatch"]);
});

test("every check that fails is a reason, in the contract's order", () => {
  const base = tree({
    ".git/": "",
    "context/.sdd.yml": FLAT,
    "context/changes/one/change.md": change("one", "implementing", ["verified_source: somewhere", "verified_verdict: APPROVED"]),
    "context/changes/one/plan.md": PLAN,
  });
  const one = only(status([], base).doc, "one");
  assert.equal(one.verification?.result, "stale");
  assert.deepEqual(one.verification?.reasons, ["automated-pending", "status-not-reviewed", "field-missing", "field-invalid"]);
});

test("status writes nothing", () => {
  const base = tree({
    ".git/": "",
    "context/.sdd.yml": FLAT,
    "context/changes/one/change.md": change("one", "implementing"),
    "context/changes/one/plan.md": DONE_PLAN,
  });
  const listing = (): string => JSON.stringify(fs.readdirSync(base, { recursive: true }).sort());
  const before = listing();
  const text = fs.readFileSync(path.join(base, "context/changes/one/change.md"), "utf8");
  assert.equal(only(status([], base).doc, "one").notes.join(), "status-behind");
  assert.equal(listing(), before);
  assert.equal(fs.readFileSync(path.join(base, "context/changes/one/change.md"), "utf8"), text);
});
