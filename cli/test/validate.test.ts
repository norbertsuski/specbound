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
  structure: { result: string };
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
const PRD_SECTIONS = ["Vision & Problem Statement", "User & Persona", "Success Criteria", "User Stories"];
const PRD_AFTER = ["Non-Functional Requirements", "Business Logic", "Access Control", "Non-Goals", "Open Questions"];
/** A greenfield PRD with the frontmatter and sections /sdd-prd writes. */
const PRD = [
  "---",
  "project: App",
  "version: 1",
  "status: draft",
  "created: 2026-01-01",
  "context_type: greenfield",
  "---",
  "",
  "# App",
  "",
  ...PRD_SECTIONS.map((name) => `## ${name}\n`),
  "## Functional Requirements",
  "",
  "- FR-001: Log in. Priority: must-have",
  "- FR-002: Log out. Priority: must-have",
  "",
  ...PRD_AFTER.map((name) => `## ${name}\n`),
].join("\n");
/** A roadmap with the frontmatter, sections and At a glance columns /sdd-roadmap writes. */
const ROADMAP = [
  "---",
  "project: App",
  "version: 1",
  "status: draft",
  "created: 2026-01-01",
  "updated: 2026-01-01",
  "prd_version: 1",
  "main_goal: quality",
  "top_blocker: none",
  "---",
  "",
  "## Vision recap",
  "",
  "## North star",
  "",
  "## At a glance",
  "",
  "| ID | Change ID | Prerequisites | PRD refs | Status |",
  "| --- | --- | --- | --- | --- |",
  "| S-01 | log-in | — | FR-001 | proposed |",
  "| S-02 | log-out | S-01 | FR-002 | proposed |",
  "",
  ...["Baseline", "Foundations", "Slices", "Backlog Handoff", "Open Roadmap Questions", "Parked", "Done"].map((name) => `## ${name}\n`),
].join("\n");

/** A change.md with the shape /sdd-new writes; `app` for a per-app root. */
function changeFile(id: string, extra: string = "", app?: string): string {
  return [
    "---",
    `change_id: ${id}`,
    `title: ${id}`,
    "status: planned",
    "created: 2026-12-14",
    "updated: 2026-12-14",
    "archived_at: null",
    ...(app === undefined ? [] : [`app: ${app}`]),
    extra,
    "---",
    "",
  ].join("\n");
}

function change(id: string, app?: string): string {
  return changeFile(id, `project_slug: app\nrequirements: [${id === "log-in" ? "FR-001" : "FR-002"}]`, app);
}

/** A plan for one phase with the Progress section /sdd-plan writes. */
function plan(name: string, covers: string | null): string {
  const header = covers === null ? "" : `**Covers**: ${covers}\n\n`;
  return `## Phase 1: ${name}\n\n${header}### Overview\n\n## Progress\n\n### Phase 1: ${name}\n\n- [ ] 1.1 Tests pass\n`;
}

const COVERED = plan("Log in", "FR-001");
const NOT_COVERED = plan("Log out", null);

/** A traced flat root under `prefix`: log-in passes, log-out has a plan-gap error. */
function tracedRoot(prefix: string, app?: string): Record<string, string> {
  return {
    [`${prefix}.sdd.yml`]: TRACED,
    [`${prefix}foundation/app/prd.md`]: PRD,
    [`${prefix}foundation/app/roadmap.md`]: ROADMAP,
    [`${prefix}changes/log-in/change.md`]: change("log-in", app),
    [`${prefix}changes/log-in/plan.md`]: COVERED,
    [`${prefix}changes/log-out/change.md`]: change("log-out", app),
    [`${prefix}changes/log-out/plan.md`]: NOT_COVERED,
  };
}

/** The same root with nothing missing. */
function passingRoot(prefix: string, app?: string): Record<string, string> {
  return { ...tracedRoot(prefix, app), [`${prefix}changes/log-out/plan.md`]: plan("Log out", "FR-002") };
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

test("a folder that has not opted in is not traced, still has its structure checked, and exits 0", () => {
  const base = tree({ "context/.sdd.yml": "layout: flat\n", "context/changes/x/change.md": changeFile("x") });
  const { code, doc } = validate(base);
  assert.equal(code, 0);
  assert.equal(doc.schema_version, 1);
  assert.equal(doc.command, "validate");
  assert.deepEqual(doc.checks, ["tracing", "structure"]);
  assert.equal(doc.change, null);
  assert.equal(doc.result, "pass");
  assert.equal(doc.note, NOTE);
  const root = doc.roots[0];
  assert.equal(root?.path, "context");
  assert.equal(root?.result, "pass");
  assert.deepEqual(root?.tracing, { result: "not-checked", version: null, since: null });
  assert.deepEqual(root?.structure, { result: "pass" });
  assert.deepEqual(codes(root), ["folder-untraced .sdd.yml -"]);

  const text = run(["validate"], base);
  assert.equal(text.code, 0);
  assert.match(text.stdout, /^context {2}flat {2}tracing: not-checked \(not opted in\) {2}structure: pass\n/);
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
      "context  flat  tracing: fail (v1 since 2026-01-01)  structure: pass",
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
    ...Object.fromEntries(Object.entries(passingRoot("context/web/", "web")).filter(([name]) => !name.endsWith(".sdd.yml"))),
    ...Object.fromEntries(Object.entries(tracedRoot("context/mobile/", "mobile")).filter(([name]) => !name.endsWith(".sdd.yml"))),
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
  assert.match(text.stdout, /team\/context {2}flat {2}tracing: not run {2}structure: not run\n {2}could not check: changes\/log-in\/plan\.md is not UTF-8\n/);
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

test("a structure error fails a root that is not traced, and --change keeps only its own", () => {
  const base = tree({
    "context/.sdd.yml": "layout: flat\n",
    "context/changes/good/change.md": changeFile("good"),
    "context/changes/bad/change.md": changeFile("bad").replace("status: planned", "status: done"),
    "context/changes/bad/plan.md": "## Phase 1: Build\n\n**Depends on**: Phase 2\n\n### Overview\n\n## Progress\n\n### Phase 1: Build\n\n- [ ] 1.1 Tests pass\n",
  });
  const { code, doc } = validate(base);
  assert.equal(code, 1);
  assert.equal(doc.result, "fail");
  const root = doc.roots[0];
  assert.deepEqual(root?.tracing.result, "not-checked");
  assert.deepEqual(root?.structure, { result: "fail" });
  assert.deepEqual(codes(root), ["folder-untraced .sdd.yml -", "depends-invalid changes/bad/plan.md Phase 1", "status-invalid changes/bad/change.md -"]);
  const depends = root?.findings.find((finding) => finding.code === "depends-invalid");
  assert.equal(depends?.check, "structure");
  assert.equal(depends?.message, "Phase 1 depends on Phase 2, which this plan does not have.");

  const good = validate(base, "--change", "good");
  assert.equal(good.code, 0);
  assert.deepEqual(good.doc.roots[0]?.structure, { result: "pass" });
  assert.deepEqual(codes(good.doc.roots[0]), ["folder-untraced .sdd.yml -"]);

  const text = run(["validate"], base);
  assert.equal(text.code, 1);
  assert.match(text.stdout, /^context {2}flat {2}tracing: not-checked \(not opted in\) {2}structure: fail\n/);
  assert.match(text.stdout, /\n {2}changes\/bad\/plan\.md\n {4}error {2}depends-invalid {2}Phase 1 {2}Phase 1 depends on Phase 2, which this plan does not have\.\n/);
});

test("roadmap, PRD and marker findings are structure findings", () => {
  const base = tree({
    ...passingRoot("context/"),
    "context/.sdd.yml": `${TRACED}audience: plain\n`,
    "context/foundation/app/roadmap.md": ROADMAP.replace("| S-01 | log-in | — |", "| S-01 | log-in | S-02 |"),
  });
  const { code, doc } = validate(base);
  assert.equal(code, 1);
  const root = doc.roots[0];
  assert.deepEqual(root?.tracing.result, "pass");
  assert.deepEqual(root?.structure, { result: "fail" });
  assert.deepEqual(codes(root), [
    "prerequisite-cycle foundation/app/roadmap.md S-01",
    "prerequisite-cycle foundation/app/roadmap.md S-02",
    "marker-audience .sdd.yml -",
  ]);
  // --change keeps the marker's findings, but not the roadmap's.
  const one = validate(base, "--change", "log-in");
  assert.equal(one.code, 0);
  assert.deepEqual(codes(one.doc.roots[0]), ["marker-audience .sdd.yml -"]);
});

test("a marker that starts with a byte order mark is still read as flat", () => {
  const base = tree({ "context/changes/x/change.md": changeFile("x").replace("status: planned", "status: bogus") });
  fs.writeFileSync(path.join(base, "context/.sdd.yml"), "﻿layout: flat\n");
  const { code, doc } = validate(base);
  assert.equal(doc.roots[0]?.layout, "flat");
  assert.deepEqual(doc.roots[0]?.apps, []);
  assert.equal(code, 1);
  assert.ok(codes(doc.roots[0]).includes("status-invalid changes/x/change.md -"), JSON.stringify(codes(doc.roots[0])));
});

test("a per-app root whose folder can't be listed gives exit 2, never a pass", { skip: process.getuid?.() === 0 }, () => {
  const base = tree({ "context/.sdd.yml": "layout: legacy\n", "context/web/changes/x/change.md": changeFile("x", "", "web") });
  const root = path.join(base, "context");
  fs.chmodSync(root, 0o311);
  try {
    const { code, doc } = validate(base, "--root", root);
    assert.equal(code, 2);
    assert.equal(doc.result, "error");
    assert.equal(doc.roots[0]?.error?.code, "unreadable-folder");
    assert.match(doc.roots[0]?.error?.message ?? "", /cannot list apps \(EACCES\)/);
  } finally {
    fs.chmodSync(root, 0o755);
  }
});

test("text output escapes control characters in finding IDs taken from roadmap cells", () => {
  const base = tree({
    ...passingRoot("context/"),
    "context/foundation/app/roadmap.md": ROADMAP.replace("| S-02 | log-out |", "| X\u001b]0;T\u0007\u001b[31mR | log-out |"),
  });
  const text = run(["validate"], base);
  assert.ok(!text.stdout.includes("\u001b"), text.stdout);
  assert.ok(text.stdout.includes("X\\x1b]0;T\\x07\\x1b[31mR"), text.stdout);
});
