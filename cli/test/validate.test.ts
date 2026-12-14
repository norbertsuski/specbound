import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { after, test } from "node:test";
import { makeTree, removeTree, run, runJson } from "./helpers.ts";

interface FindingDoc {
  check: string;
  severity: string;
  code: string;
  file: string;
  id: string | null;
  message: string;
}

interface RootDoc {
  path: string;
  layout: string;
  apps: string[];
  result: string;
  tracing: { result: string; version: number | null; since: string | null };
  checked: Record<string, number>;
  findings: FindingDoc[];
  error?: { code: string; message: string };
}

interface ValidateDoc {
  schema_version: number;
  command: string;
  search_root: string;
  checks: string[];
  change: string | null;
  result: string;
  roots: RootDoc[];
  warnings: { code: string; path: string; message: string }[];
  note: string;
  error?: { code: string; message: string };
}

const NOTE = "A pass means no gaps were found in the documents. It never means that the code is built.";
const TRACED = "layout: flat\ntracing: 1\ntracing_since: 2026-01-01\n";
const PRD = "# App\n\n## Functional Requirements\n\n- FR-001: Log in. Priority: must-have\n- FR-002: Log out. Priority: must-have\n";
const ROADMAP = [
  "---",
  "prd_version: 1",
  "---",
  "",
  "## At a glance",
  "",
  "| ID | Change ID | PRD refs | Status |",
  "| --- | --- | --- | --- |",
  "| S-01 | log-in | FR-001 | proposed |",
  "| S-02 | log-out | FR-002 | proposed |",
  "",
].join("\n");

function change(id: string): string {
  return `---\nchange_id: ${id}\ncreated: 2026-12-14\nproject_slug: app\nrequirements: [${id === "log-in" ? "FR-001" : "FR-002"}]\n---\n`;
}

const COVERED = "## Phase 1: Log in\n\n**Covers**: FR-001\n\n### Overview\n";
const NOT_COVERED = "## Phase 1: Log out\n\n### Overview\n";

/** A traced flat root under `prefix`: log-in passes, log-out has a plan-gap error. */
function tracedRoot(prefix: string): Record<string, string> {
  return {
    [`${prefix}.sdd.yml`]: TRACED,
    [`${prefix}foundation/app/prd.md`]: PRD,
    [`${prefix}foundation/app/roadmap.md`]: ROADMAP,
    [`${prefix}changes/log-in/change.md`]: change("log-in"),
    [`${prefix}changes/log-in/plan.md`]: COVERED,
    [`${prefix}changes/log-out/change.md`]: change("log-out"),
    [`${prefix}changes/log-out/plan.md`]: NOT_COVERED,
  };
}

/** The same root with nothing missing. */
function passingRoot(prefix: string): Record<string, string> {
  return { ...tracedRoot(prefix), [`${prefix}changes/log-out/plan.md`]: "## Phase 1: Log out\n\n**Covers**: FR-002\n" };
}

const trees: string[] = [];

function tree(spec: Record<string, string>): string {
  const base = makeTree({ ".git/": "", ...spec });
  trees.push(base);
  return base;
}

after(() => {
  for (const base of trees) removeTree(base);
});

function validate(cwd: string, ...args: string[]): { code: number | null; doc: ValidateDoc; stderr: string } {
  const result = runJson(["validate", ...args], cwd);
  return { code: result.code, doc: result.doc as unknown as ValidateDoc, stderr: result.stderr };
}

function codes(root: RootDoc | undefined): string[] {
  return (root?.findings ?? []).map((finding) => `${finding.code} ${finding.file} ${finding.id ?? "-"}`);
}

test("a folder that has not opted in is not checked and exits 0", () => {
  const base = tree({ "context/.sdd.yml": "layout: flat\n", "context/changes/x/change.md": "---\n---\n" });
  const { code, doc } = validate(base);
  assert.equal(code, 0);
  assert.equal(doc.schema_version, 1);
  assert.equal(doc.command, "validate");
  assert.deepEqual(doc.checks, ["tracing"]);
  assert.equal(doc.change, null);
  assert.equal(doc.result, "not-checked");
  assert.equal(doc.note, NOTE);
  const root = doc.roots[0];
  assert.equal(root?.path, "context");
  assert.equal(root?.result, "not-checked");
  assert.deepEqual(root?.tracing, { result: "not-checked", version: null, since: null });
  assert.deepEqual(codes(root), ["folder-untraced .sdd.yml -"]);

  const text = run(["validate"], base);
  assert.equal(text.code, 0);
  assert.match(text.stdout, /^context {2}flat {2}tracing: not-checked \(not opted in\)\n/);
  assert.ok(text.stdout.endsWith(`\n${NOTE}\n`));
});

test("a traced root with an error fails with exit 1", () => {
  const base = tree(tracedRoot("context/"));
  const { code, doc } = validate(base);
  assert.equal(code, 1);
  assert.equal(doc.result, "fail");
  const root = doc.roots[0];
  assert.equal(root?.result, "fail");
  assert.deepEqual(root?.tracing, { result: "fail", version: 1, since: "2026-01-01" });
  assert.deepEqual(codes(root), ["plan-gap changes/log-out/plan.md FR-002"]);
  assert.equal(root?.findings[0]?.check, "tracing");
  assert.equal(root?.findings[0]?.severity, "error");
  assert.deepEqual(root?.checked, {
    projects_traced: 1,
    projects_untraced: 0,
    roadmaps: 1,
    changes_checked: 2,
    changes_skipped: 0,
    changes_exempt: 0,
    plans: 2,
  });
});

test("a passing traced root exits 0", () => {
  const base = tree(passingRoot("context/"));
  const { code, doc } = validate(base);
  assert.equal(code, 0);
  assert.equal(doc.result, "pass");
  assert.deepEqual(doc.roots[0]?.findings, []);
});

test("text output lists findings by file and ends with the note", () => {
  const base = tree(tracedRoot("context/"));
  const result = run(["validate"], base);
  assert.equal(result.code, 1);
  assert.equal(
    result.stdout,
    [
      "context  flat  tracing: fail (v1 since 2026-01-01)",
      "  read: 1 traced project, 0 untraced, 1 roadmap, 2 changes checked, 0 skipped, 0 exempt, 2 plans",
      "  changes/log-out/plan.md",
      "    error  plan-gap  FR-002  No phase of the plan covers FR-002.",
      "",
      NOTE,
      "",
    ].join("\n"),
  );
  assert.equal(result.stderr, "");
});

test("--change keeps only that change's findings and sets the exit code from them", () => {
  const base = tree(tracedRoot("context/"));
  const clean = validate(base, "--change", "log-in");
  assert.equal(clean.code, 0);
  assert.equal(clean.doc.change, "log-in");
  assert.equal(clean.doc.result, "pass");
  assert.deepEqual(clean.doc.roots[0]?.findings, []);

  const failing = validate(base, "--change", "log-out");
  assert.equal(failing.code, 1);
  assert.deepEqual(codes(failing.doc.roots[0]), ["plan-gap changes/log-out/plan.md FR-002"]);

  const text = run(["validate", "--change", "log-in"], base);
  assert.equal(text.code, 0);
  assert.match(text.stdout, /^Findings for change log-in only\.\n/);
});

test("--change keeps the marker's findings, which apply to every change", () => {
  const base = tree({ ...tracedRoot("context/"), "context/.sdd.yml": "layout: flat\ntracing: 1\n" });
  const { code, doc } = validate(base, "--change", "log-in");
  assert.equal(code, 1);
  assert.deepEqual(codes(doc.roots[0]), ["opt-in-invalid .sdd.yml -"]);
});

test("--change with an unknown ID exits 2 with change-not-found", () => {
  const base = tree(tracedRoot("context/"));
  for (const id of ["nope", "../context", ""]) {
    const { code, doc } = validate(base, "--change", id);
    assert.equal(code, 2, id);
    assert.equal(doc.error?.code, "change-not-found");
  }
});

test("--change reports every root that has the change", () => {
  const base = tree({ ...tracedRoot("a/context/"), ...passingRoot("b/context/"), ...passingRoot("c/context/") });
  fs.rmSync(path.join(base, "c/context/changes/log-out"), { recursive: true });
  const { code, doc } = validate(base, "--change", "log-out");
  assert.equal(code, 1);
  assert.deepEqual(doc.roots.map((root) => [root.path, root.result]), [
    ["a/context", "fail"],
    ["b/context", "pass"],
  ]);
});

test("several roots: one failing root fails the run", () => {
  const base = tree({ ...passingRoot("context/"), ...tracedRoot("team/context/") });
  const { code, doc } = validate(base);
  assert.equal(code, 1);
  assert.equal(doc.result, "fail");
  assert.deepEqual(doc.roots.map((root) => [root.path, root.result]), [
    ["context", "pass"],
    ["team/context", "fail"],
  ]);
});

test("a per-app root is checked once per app and gives one result", () => {
  const base = tree({
    "context/.sdd.yml": "tracing: 1\ntracing_since: 2026-01-01\n",
    ...Object.fromEntries(Object.entries(passingRoot("context/web/")).filter(([name]) => !name.endsWith(".sdd.yml"))),
    ...Object.fromEntries(Object.entries(tracedRoot("context/mobile/")).filter(([name]) => !name.endsWith(".sdd.yml"))),
  });
  const { code, doc } = validate(base);
  assert.equal(code, 1);
  const root = doc.roots[0];
  assert.equal(root?.layout, "legacy");
  assert.deepEqual(root?.apps, ["mobile", "web"]);
  assert.deepEqual(codes(root), ["plan-gap mobile/changes/log-out/plan.md FR-002"]);
  assert.equal(root?.checked.projects_traced, 2);

  const web = validate(base, "--change", "log-out");
  assert.deepEqual(codes(web.doc.roots[0]), ["plan-gap mobile/changes/log-out/plan.md FR-002"]);
});

test("a file that isn't UTF-8 stops its root with exit 2, even beside a failing root", () => {
  const base = tree({ ...tracedRoot("context/"), ...passingRoot("team/context/") });
  fs.writeFileSync(path.join(base, "team/context/changes/log-in/plan.md"), Buffer.from([0x23, 0x20, 0xff, 0xfe, 0x0a]));
  const { code, doc } = validate(base);
  assert.equal(code, 2);
  assert.equal(doc.result, "error");
  const team = doc.roots.find((root) => root.path === "team/context");
  assert.equal(team?.result, "error");
  assert.deepEqual(team?.error, { code: "unreadable-file", message: "changes/log-in/plan.md is not UTF-8" });
  assert.deepEqual(team?.findings, []);
  assert.equal(doc.roots.find((root) => root.path === "context")?.result, "fail");

  const text = run(["validate"], base);
  assert.equal(text.code, 2);
  assert.match(text.stdout, /team\/context {2}flat {2}tracing: not run\n {2}could not check: changes\/log-in\/plan\.md is not UTF-8\n/);
});

test("a byte order mark and Windows line breaks are read as UTF-8 text", () => {
  const base = tree(passingRoot("context/"));
  const plan = path.join(base, "context/changes/log-in/plan.md");
  fs.writeFileSync(plan, `﻿${COVERED.replace(/\n/g, "\r\n")}`);
  const { code, doc } = validate(base);
  assert.equal(code, 0, JSON.stringify(doc.roots[0]?.findings));
});

test("a file that can't be read gives exit 2, never 1", { skip: process.getuid?.() === 0 }, () => {
  const base = tree(tracedRoot("context/"));
  const prd = path.join(base, "context/foundation/app/prd.md");
  fs.chmodSync(prd, 0o000);
  try {
    const { code, doc } = validate(base);
    assert.equal(code, 2);
    assert.equal(doc.roots[0]?.error?.code, "unreadable-file");
    assert.match(doc.roots[0]?.error?.message ?? "", /^foundation\/app\/prd\.md cannot be read \(EACCES\)$/);
  } finally {
    fs.chmodSync(prd, 0o644);
  }
});

test("a root inside a nested checkout is skipped with a warning, unless --root names it", () => {
  const base = tree({
    ...passingRoot("context/"),
    "wt/.git": "gitdir: /somewhere/else\n",
    ...tracedRoot("wt/context/"),
    "clone/.git/": "",
    ...tracedRoot("clone/sub/context/"),
  });
  const skipped = validate(base);
  assert.equal(skipped.code, 0);
  assert.deepEqual(skipped.doc.roots.map((root) => root.path), ["context"]);
  assert.deepEqual(
    skipped.doc.warnings.map((warning) => [warning.code, warning.path]),
    [
      ["nested-checkout", "clone/sub/context"],
      ["nested-checkout", "wt/context"],
    ],
  );

  const text = run(["validate"], base);
  assert.equal(text.code, 0);
  assert.match(text.stderr, /specbound: warning: wt\/context: skipped: it is inside another git checkout \(wt\); check it with --root/);

  const named = validate(base, "--root", "wt/context");
  assert.equal(named.code, 1);
  assert.deepEqual(named.doc.roots.map((root) => root.path), ["wt/context"]);
  assert.deepEqual(named.doc.warnings, []);
});

test("--root that is not a folder with a marker exits 2 with bad-root", () => {
  const base = tree({ ...passingRoot("context/"), "plain/": "", "file.txt": "x" });
  for (const root of ["plain", "missing", "file.txt", ""]) {
    const { code, doc } = validate(base, "--root", root);
    assert.equal(code, 2, root);
    assert.equal(doc.error?.code, "bad-root", root);
  }
});

test("--root outside the search folder is shown as an absolute path", () => {
  const outside = tree(passingRoot("context/"));
  const base = tree({ "work/": "" });
  const { code, doc } = validate(path.join(base, "work"), "--root", path.join(outside, "context"));
  assert.equal(code, 0);
  assert.equal(doc.roots[0]?.path, path.join(outside, "context"));
});

test("no roots: says so and exits 0", () => {
  const base = tree({ "src/": "" });
  const { code, doc } = validate(base);
  assert.equal(code, 0);
  assert.equal(doc.result, "not-checked");
  assert.deepEqual(doc.roots, []);
  const text = run(["validate"], base);
  assert.equal(text.code, 0);
  assert.match(text.stdout, /^No context roots found under .+\. Run \/sdd-init to create one\.\n$/);
});

test("validate is listed in --help", () => {
  const result = run(["--help"]);
  assert.match(result.stdout, /\n {2}validate {2}/);
  const own = run(["validate", "--help"]);
  assert.equal(own.code, 0);
  assert.match(own.stdout, /specbound validate \[--root <path>\] \[--change <id>\] \[--dir <path>\] \[--json\]/);
});
