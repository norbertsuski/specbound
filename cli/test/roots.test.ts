import * as assert from "node:assert/strict";
import * as childProcess from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, test } from "node:test";
import { BUNDLE, makeTree, removeTree, run, runJson } from "./helpers.ts";

interface RootDoc {
  path: string;
  layout: string;
  apps: string[];
  nearest: boolean;
}

interface WarningDoc {
  code: string;
  path: string;
  message: string;
}

interface RootsDoc {
  schema_version: number;
  command: string;
  search_root: string;
  roots: RootDoc[];
  warnings: WarningDoc[];
}

const FLAT = "layout: flat\n";
const trees: string[] = [];

function tree(spec: Record<string, string>): string {
  const base = makeTree(spec);
  trees.push(base);
  return base;
}

after(() => {
  for (const base of trees) removeTree(base);
});

function roots(cwd: string, ...args: string[]): RootsDoc {
  const result = runJson(["roots", ...args], cwd);
  assert.equal(result.code, 0, result.stderr);
  return result.doc as unknown as RootsDoc;
}

function nearestOf(doc: RootsDoc): string[] {
  return doc.roots.filter((root) => root.nearest).map((root) => root.path);
}

test("a single flat root is found and is nearest from the repo's top folder", () => {
  const base = tree({ ".git/": "", "context/.sdd.yml": FLAT, "context/changes/": "" });
  const doc = roots(base);
  assert.equal(doc.schema_version, 1);
  assert.equal(doc.command, "roots");
  assert.equal(doc.search_root, base);
  assert.deepEqual(doc.roots, [{ path: "context", layout: "flat", apps: [], nearest: true }]);
  assert.deepEqual(doc.warnings, []);
});

test("a root with a direct foundation/ folder is flat without a layout key", () => {
  const base = tree({ ".git/": "", "context/.sdd.yml": "tracing: on\n", "context/foundation/": "" });
  assert.equal(roots(base).roots[0]?.layout, "flat");
});

test("a legacy root lists its non-hidden app folders, sorted", () => {
  const base = tree({
    ".git/": "",
    "context/.sdd.yml": "# legacy root\n",
    "context/posting/foundation/": "",
    "context/assets/": "",
    "context/.hidden/": "",
    "context/README.md": "notes",
  });
  assert.deepEqual(roots(base).roots, [{ path: "context", layout: "legacy", apps: ["assets", "posting"], nearest: true }]);
});

test("nearest is the deepest root whose parent folder holds cwd", () => {
  const base = tree({
    ".git/": "",
    "context/.sdd.yml": FLAT,
    "docs/": "",
    "posting/context/.sdd.yml": FLAT,
    "posting/context/changes/": "",
    "posting/src/app/": "",
    "listing/context/.sdd.yml": FLAT,
  });
  assert.deepEqual(nearestOf(roots(base)), ["context"]);
  assert.deepEqual(nearestOf(roots(path.join(base, "docs"))), ["context"]);
  assert.deepEqual(nearestOf(roots(path.join(base, "posting/src/app"))), ["posting/context"]);
  assert.deepEqual(nearestOf(roots(path.join(base, "posting/context/changes"))), ["posting/context"]);
  assert.deepEqual(nearestOf(roots(path.join(base, "listing"))), ["listing/context"]);
});

test("no root is marked when cwd is outside every root's parent folder", () => {
  const base = tree({ ".git/": "", "teams/a/context/.sdd.yml": FLAT, "other/": "" });
  const doc = roots(path.join(base, "other"));
  assert.deepEqual(doc.roots.map((root) => root.path), ["teams/a/context"]);
  assert.deepEqual(nearestOf(doc), []);
});

test("sibling roots with the same parent mark none, unless cwd is inside one", () => {
  const base = tree({ ".git/": "", "context/.sdd.yml": FLAT, "context-old/.sdd.yml": FLAT, "context-old/changes/": "" });
  assert.deepEqual(nearestOf(roots(base)), []);
  assert.deepEqual(nearestOf(roots(path.join(base, "context-old/changes"))), ["context-old"]);
});

test(".git as a file (a worktree) sets the search start", () => {
  const base = tree({
    ".git/": "",
    "context/.sdd.yml": FLAT,
    "wt/.git": "gitdir: /somewhere/else\n",
    "wt/context/.sdd.yml": FLAT,
    "wt/sub/": "",
  });
  const doc = roots(path.join(base, "wt/sub"));
  assert.equal(doc.search_root, path.join(base, "wt"));
  assert.deepEqual(doc.roots, [{ path: "context", layout: "flat", apps: [], nearest: true }]);
});

test("--dir overrides the .git search start", () => {
  const base = tree({
    ".git/": "",
    "context/.sdd.yml": FLAT,
    "wt/.git": "gitdir: /somewhere/else\n",
    "wt/context/.sdd.yml": FLAT,
    "wt/sub/": "",
  });
  const doc = roots(path.join(base, "wt/sub"), "--dir", base);
  assert.equal(doc.search_root, base);
  assert.deepEqual(doc.roots.map((root) => root.path), ["context", "wt/context"]);
  assert.deepEqual(nearestOf(doc), ["wt/context"]);
});

test("--dir is resolved against cwd", () => {
  const base = tree({ ".git/": "", "a/context/.sdd.yml": FLAT, "b/": "" });
  const doc = roots(path.join(base, "b"), "--dir", "../a");
  assert.equal(doc.search_root, path.join(base, "a"));
  assert.deepEqual(doc.roots.map((root) => root.path), ["context"]);
});

test("without .git above cwd, the search starts at cwd", (t) => {
  const base = tree({ "context/.sdd.yml": FLAT, "sub/context/.sdd.yml": FLAT });
  for (let folder = base; ; folder = path.dirname(folder)) {
    if (fs.existsSync(path.join(folder, ".git"))) {
      t.skip(`the temporary folder sits inside a git repo (${folder})`);
      return;
    }
    if (path.dirname(folder) === folder) break;
  }
  const doc = roots(path.join(base, "sub"));
  assert.equal(doc.search_root, path.join(base, "sub"));
  assert.deepEqual(doc.roots.map((root) => root.path), ["context"]);
});

test("--dir given through a symlinked path is canonicalized", () => {
  const base = tree({ ".git/": "", "context/.sdd.yml": FLAT, "context/changes/": "" });
  const links = tree({});
  const link = path.join(links, "link");
  fs.symlinkSync(base, link, "dir");
  const doc = roots(path.join(base, "context/changes"), "--dir", link);
  assert.equal(doc.search_root, base);
  assert.deepEqual(nearestOf(doc), ["context"]);
  // The temporary folder itself may be a symlinked path (macOS /var -> /private/var).
  const viaTmp = path.join(os.tmpdir(), path.basename(base));
  if (fs.existsSync(viaTmp)) assert.deepEqual(nearestOf(roots(base, "--dir", viaTmp)), ["context"]);
});

test("markers inside excluded folders are ignored at any depth", () => {
  const spec: Record<string, string> = { ".git/": "", "context/.sdd.yml": FLAT };
  for (const name of ["node_modules", ".git", "dist", "build", ".next", "coverage"]) {
    spec[`${name}/context/.sdd.yml`] = FLAT;
    spec[`pkg/${name}/context/.sdd.yml`] = FLAT;
  }
  const base = tree(spec);
  assert.deepEqual(roots(base).roots.map((root) => root.path), ["context"]);
});

test("a symlinked folder is not entered", () => {
  const elsewhere = tree({ "context/.sdd.yml": FLAT });
  const base = tree({ ".git/": "" });
  fs.symlinkSync(elsewhere, path.join(base, "linked"), "dir");
  assert.deepEqual(roots(base).roots, []);
});

test("an unreadable folder gives a warning and exit 0", (t) => {
  if (process.getuid?.() === 0) {
    t.skip("permissions do not apply when running as root");
    return;
  }
  const base = tree({ ".git/": "", "context/.sdd.yml": FLAT, "locked/inner/": "" });
  const locked = path.join(base, "locked");
  fs.chmodSync(locked, 0o000);
  try {
    const doc = roots(base);
    assert.deepEqual(doc.roots.map((root) => root.path), ["context"]);
    assert.deepEqual(
      doc.warnings.map((warning) => [warning.code, warning.path]),
      [["unreadable-folder", "locked"]],
    );
    const text = run(["roots"], base);
    assert.equal(text.code, 0);
    assert.match(text.stderr, /warning: locked: skipped/);
  } finally {
    fs.chmodSync(locked, 0o755);
  }
});

test("the layout line follows the regex: no space needed, no leading space allowed", () => {
  const base = tree({
    ".git/": "",
    "a/.sdd.yml": "layout:flat\n",
    "b/.sdd.yml": "  layout: flat\n",
    "c/.sdd.yml": "tracing: on\nlayout:\tflat\n",
  });
  assert.deepEqual(
    roots(base).roots.map((root) => [root.path, root.layout]),
    [
      ["a", "flat"],
      ["b", "legacy"],
      ["c", "flat"],
    ],
  );
});

test("no roots: a hint in text mode, an empty list in JSON, exit 0 both ways", () => {
  const base = tree({ ".git/": "", "src/": "" });
  const text = run(["roots"], base);
  assert.equal(text.code, 0);
  assert.equal(text.stdout, `No context roots found under ${base}. Run /sdd-init to create one.\n`);
  assert.deepEqual(roots(base).roots, []);
});

test("--dir on a file, or with no value, exits 2", () => {
  const base = tree({ ".git/": "", "file.txt": "x" });
  const text = run(["roots", "--dir", "file.txt"], base);
  assert.equal(text.code, 2);
  assert.equal(text.stdout, "");
  assert.match(text.stderr, /--dir 'file.txt' is not a folder/);
  const json = runJson(["roots", "--dir", "file.txt"], base);
  assert.equal(json.code, 2);
  assert.equal(json.doc.command, "roots");
  assert.equal((json.doc.error as { code: string }).code, "bad-dir");
  assert.equal(run(["roots", "--dir"], base).code, 2);
});

test("roots are sorted by byte order, not locale", () => {
  const base = tree({ ".git/": "", "a/context/.sdd.yml": FLAT, "B/context/.sdd.yml": FLAT, "_/context/.sdd.yml": FLAT });
  assert.deepEqual(roots(base).roots.map((root) => root.path), ["B/context", "_/context", "a/context"]);
});

test("text output: one line per root with its layout, apps and (nearest)", () => {
  const base = tree({
    ".git/": "",
    "context/.sdd.yml": FLAT,
    "teams/context/.sdd.yml": "",
    "teams/context/posting/": "",
    "teams/context/assets/": "",
    "teams/old/.sdd.yml": "",
  });
  const result = run(["roots"], base);
  assert.equal(result.code, 0);
  assert.equal(result.stderr, "");
  assert.deepEqual(result.stdout.split("\n"), [
    "context        flat    (nearest)",
    "teams/context  legacy  apps: assets, posting",
    "teams/old      legacy  apps: (none)",
    "",
  ]);
});

test("roots --help prints the command's usage", () => {
  const result = run(["roots", "--help"]);
  assert.equal(result.code, 0);
  assert.match(result.stdout, /specbound roots \[--dir <path>\] \[--json\]/);
});

test("roots never writes: every path, size, mode and mtime is unchanged", () => {
  const base = tree({
    ".git/": "",
    "context/.sdd.yml": FLAT,
    "context/changes/x/change.md": "---\n",
    "teams/context/.sdd.yml": "",
    "teams/context/app/foundation/prd.md": "# PRD\n",
  });
  const snapshot = (): string[] => {
    const lines: string[] = [];
    const walk = (folder: string): void => {
      for (const name of fs.readdirSync(folder).sort()) {
        const target = path.join(folder, name);
        const stat = fs.lstatSync(target);
        lines.push(`${path.relative(base, target)} ${stat.size} ${stat.mode} ${stat.mtimeMs}`);
        if (stat.isDirectory()) walk(target);
      }
    };
    walk(base);
    return lines;
  };
  const before = snapshot();
  run(["roots"], base);
  run(["roots", "--json"], base);
  run(["roots", "--dir", "teams"], base);
  assert.deepEqual(snapshot(), before);
});

test("symlink loops count as absent, never as an error", () => {
  const base = tree({
    ".git/": "",
    "a/context/.sdd.yml": "",
    "b/context/.sdd.yml": "",
    "ok/context/.sdd.yml": FLAT,
  });
  fs.symlinkSync("loop", path.join(base, "a/context/loop"));
  fs.symlinkSync("foundation", path.join(base, "b/context/foundation"));
  const doc = roots(base);
  assert.deepEqual(
    doc.roots.map((root) => [root.path, root.layout, root.apps]),
    [
      ["a/context", "legacy", []],
      ["b/context", "legacy", []],
      ["ok/context", "flat", []],
    ],
  );
  const bad = runJson(["roots", "--dir", path.join(base, "a/context/loop")], base);
  assert.equal(bad.code, 2);
  assert.equal(bad.doc.command, "roots");
  assert.equal((bad.doc.error as { code: string }).code, "bad-dir");
});

test("a root folder that cannot be searched does not hide the other roots", (t) => {
  if (process.getuid?.() === 0) {
    t.skip("permissions do not apply when running as root");
    return;
  }
  const base = tree({ ".git/": "", "team/context/.sdd.yml": FLAT, "team/context/foundation/": "", "ok/context/.sdd.yml": FLAT });
  const locked = path.join(base, "team/context");
  fs.chmodSync(locked, 0o444);
  try {
    const doc = roots(base);
    assert.deepEqual(
      doc.roots.map((root) => [root.path, root.layout]),
      [
        ["ok/context", "flat"],
        // Marker and foundation/ are both hidden: reported as legacy, with a warning saying so.
        ["team/context", "legacy"],
      ],
    );
    const warning = doc.warnings.find((entry) => entry.code === "unreadable-marker" && entry.path === "team/context/.sdd.yml");
    assert.match(warning?.message ?? JSON.stringify(doc.warnings), /cannot be searched; the layout reported \(legacy\) may be wrong/);
  } finally {
    fs.chmodSync(locked, 0o755);
  }
});

test("a marker that is not a regular file is not read", () => {
  const base = tree({ ".git/": "", "context/foundation/": "" });
  childProcess.execFileSync("mkfifo", [path.join(base, "context/.sdd.yml")]);
  const result = childProcess.spawnSync(process.execPath, [BUNDLE, "roots", "--json"], {
    cwd: base,
    encoding: "utf8",
    timeout: 10_000,
  });
  assert.equal(result.status, 0, `exit ${String(result.status)} ${String(result.signal)} ${result.stderr}`);
  const doc = JSON.parse(result.stdout) as RootsDoc;
  assert.deepEqual(doc.roots, [{ path: "context", layout: "flat", apps: [], nearest: true }]);
  assert.deepEqual(
    doc.warnings.map((warning) => [warning.code, warning.path]),
    [["unreadable-marker", "context/.sdd.yml"]],
  );
});

test("--dir in the wrong letter case reports the stored case", (t) => {
  const base = tree({ ".git/": "", "app/context/.sdd.yml": FLAT });
  if (!fs.existsSync(path.join(base, "APP"))) {
    t.skip("the file system is case-sensitive");
    return;
  }
  const doc = roots(path.join(base, "app"), "--dir", path.join(base, "APP"));
  assert.equal(doc.search_root, path.join(base, "app"));
  assert.deepEqual(nearestOf(doc), ["context"]);
});

test("text output escapes control characters and backslashes in folder names", () => {
  const name = "x\nfake  flat  (nearest)\u001b[8m";
  const base = tree({ ".git/": "" });
  fs.mkdirSync(path.join(base, name, "context"), { recursive: true });
  fs.writeFileSync(path.join(base, name, "context/.sdd.yml"), FLAT);
  const text = run(["roots"], base);
  assert.equal(text.code, 0, text.stderr);
  assert.equal(text.stdout.trimEnd().split("\n").length, 1, text.stdout);
  assert.ok(!text.stdout.includes("\u001b"));
  assert.ok(text.stdout.includes("x\\x0afake  flat  (nearest)\\x1b[8m/context"), text.stdout);
  assert.equal(roots(base).roots[0]?.path, `${name}/context`);
  // A literal backslash is doubled, so it cannot pass for an escape.
  const literal = tree({ ".git/": "", "a\\x0ab/context/.sdd.yml": FLAT });
  assert.ok(run(["roots"], literal).stdout.startsWith("a\\\\x0ab/context"));
});
