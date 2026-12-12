import * as assert from "node:assert/strict";
import * as childProcess from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { after, test } from "node:test";
import { loadScenario } from "../scenario.ts";
import { copyPlugin, describeChanges, diffSnapshots, prepareWorkspace, removeWorkspace, snapshot } from "../workspace.ts";
import { cleanup, makeScenario, makeTree, validScenario } from "./helpers.ts";

after(cleanup);

test("the copy gets the hidden-file renames and the source does not", () => {
  const dir = makeScenario(validScenario({ hidden_files: ["context/sdd.yml", "sdd.local.yml"] }), {
    "context/sdd.yml": "layout: flat\n",
    "sdd.local.yml": "audience: technical\n",
    "context/notes.md": "notes\n",
  });
  const prepared = prepareWorkspace(loadScenario(dir));
  try {
    assert.equal(fs.readFileSync(path.join(prepared.cwd, "context/.sdd.yml"), "utf8"), "layout: flat\n");
    assert.ok(fs.existsSync(path.join(prepared.cwd, ".sdd.local.yml")));
    assert.ok(!fs.existsSync(path.join(prepared.cwd, "context/sdd.yml")));
    assert.ok(fs.existsSync(path.join(prepared.cwd, "context/notes.md")));
    assert.ok(fs.existsSync(path.join(dir, "workspace/context/sdd.yml")), "the source keeps its undotted name");
    assert.ok(!fs.existsSync(path.join(dir, "workspace/context/.sdd.yml")));
    assert.equal(prepared.cwd, fs.realpathSync(prepared.cwd), "cwd is a real path");
  } finally {
    removeWorkspace(prepared.root);
  }
  assert.ok(!fs.existsSync(prepared.root));
});

test("git: true gives one clean commit, whatever the user's git config says", () => {
  const hostile = makeTree({
    "gitconfig": "[commit]\n\tgpgsign = true\n[user]\n\tsigningkey = DOES-NOT-EXIST\n[core]\n\thooksPath = /nonexistent\n",
  });
  const previous = process.env.GIT_CONFIG_GLOBAL;
  process.env.GIT_CONFIG_GLOBAL = path.join(hostile, "gitconfig");
  const dir = makeScenario(validScenario({ git: true }), { "src/app.ts": "export {};\n" });
  let root = "";
  try {
    const prepared = prepareWorkspace(loadScenario(dir));
    root = prepared.root;
    const log = childProcess.execFileSync("git", ["log", "--format=%an %s"], { cwd: prepared.cwd, encoding: "utf8" });
    assert.equal(log.trim(), "agent-checks fixture");
    const status = childProcess.execFileSync("git", ["status", "--porcelain"], { cwd: prepared.cwd, encoding: "utf8" });
    assert.equal(status, "");
  } finally {
    if (previous === undefined) delete process.env.GIT_CONFIG_GLOBAL;
    else process.env.GIT_CONFIG_GLOBAL = previous;
    if (root) removeWorkspace(root);
  }
});

test("git fixtures get the same commit every time", () => {
  const dir = makeScenario(validScenario({ git: true }), { "a.txt": "a\n" });
  const heads = [0, 1].map(() => {
    const prepared = prepareWorkspace(loadScenario(dir));
    try {
      return childProcess.execFileSync("git", ["rev-parse", "HEAD"], { cwd: prepared.cwd, encoding: "utf8" }).trim();
    } finally {
      removeWorkspace(prepared.root);
    }
  });
  assert.equal(heads[0], heads[1]);
});

test("removeWorkspace refuses folders it did not make", () => {
  const other = makeTree({ "keep.txt": "x" });
  assert.throws(() => removeWorkspace(other), /refusing to remove/);
  assert.ok(fs.existsSync(path.join(other, "keep.txt")));
  // The right name in the wrong place is refused too.
  const nested = makeTree({ "agent-check-x/keep.txt": "x" });
  assert.throws(() => removeWorkspace(path.join(nested, "agent-check-x")), /refusing to remove/);
  assert.ok(fs.existsSync(path.join(nested, "agent-check-x", "keep.txt")));
});

test("a locked file or folder is recorded, not thrown, and still removed", () => {
  const prepared = prepareWorkspace(loadScenario(makeScenario(validScenario())));
  try {
    fs.writeFileSync(path.join(prepared.cwd, "locked.txt"), "x");
    fs.chmodSync(path.join(prepared.cwd, "locked.txt"), 0o000);
    fs.mkdirSync(path.join(prepared.cwd, "locked-dir"));
    fs.writeFileSync(path.join(prepared.cwd, "locked-dir", "in.txt"), "x");
    fs.chmodSync(path.join(prepared.cwd, "locked-dir"), 0o000);
    const files = snapshot(prepared.cwd);
    assert.equal(files.get("locked.txt"), "unreadable:EACCES");
    assert.equal(files.get("locked-dir/"), "unreadable:EACCES");
  } finally {
    removeWorkspace(prepared.root);
  }
  assert.ok(!fs.existsSync(prepared.root), "the locked workspace was removed");
});

test("a snapshot diff finds added, changed and deleted files and ignores .git", () => {
  const base = makeTree({ "a.txt": "a", "b/b.txt": "b", "c.txt": "c", ".git/HEAD": "ref" });
  const before = snapshot(base);
  assert.deepEqual([...before.keys()].sort(), ["a.txt", "b/b.txt", "c.txt"]);
  fs.writeFileSync(path.join(base, "a.txt"), "changed");
  fs.rmSync(path.join(base, "c.txt"));
  fs.mkdirSync(path.join(base, "new"));
  fs.writeFileSync(path.join(base, "new/d.txt"), "d");
  fs.writeFileSync(path.join(base, ".git/HEAD"), "other");
  const changes = diffSnapshots(before, snapshot(base));
  assert.deepEqual(changes, { added: ["new/d.txt"], modified: ["a.txt"], deleted: ["c.txt"] });
  assert.deepEqual(describeChanges(changes), ["M\ta.txt", "D\tc.txt", "A\tnew/d.txt"]);
});

test("a symlink the agent creates counts as a change", () => {
  const base = makeTree({ "a.txt": "a" });
  const before = snapshot(base);
  fs.symlinkSync("a.txt", path.join(base, "link"));
  assert.deepEqual(diffSnapshots(before, snapshot(base)).added, ["link"]);
});

test("copyPlugin copies only what Claude Code loads, keeps inner links and refuses outer ones", () => {
  const plugin = makeTree({
    ".claude-plugin/plugin.json": "{}",
    "skills/a/SKILL.md": "a",
    "context/.sdd.yml": "layout: flat\n",
    "README.md": "r",
  });
  fs.symlinkSync("a", path.join(plugin, "skills", "alias"));
  const copy = copyPlugin(plugin, makeTree({}));
  assert.deepEqual(fs.readdirSync(copy).sort(), [".claude-plugin", "skills"]);
  assert.equal(fs.readlinkSync(path.join(copy, "skills", "alias")), "a", "an inner link stays relative");

  const leaky = makeTree({ ".claude-plugin/plugin.json": "{}", "skills/a/SKILL.md": "a", "shared/x.md": "x" });
  // Relative to skills/, this leaves the plugin: in the copy it would reach past the copy.
  fs.symlinkSync("../../shared", path.join(leaky, "skills", "shared"));
  assert.throws(() => copyPlugin(leaky, makeTree({})), /symlinks pointing outside it: skills\/shared/);
});
