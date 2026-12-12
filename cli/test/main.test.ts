import * as assert from "node:assert/strict";
import * as childProcess from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { after, test } from "node:test";
import { BUNDLE, makeTree, packageVersion, removeTree, run, runJson } from "./helpers.ts";

const trees: string[] = [];

after(() => {
  for (const base of trees) removeTree(base);
});

test("--version prints the package.json version", () => {
  const result = run(["--version"]);
  assert.equal(result.code, 0);
  assert.equal(result.stdout, `${packageVersion()}\n`);
  assert.equal(result.stderr, "");
});

test("--version --json prints a versioned document", () => {
  const result = runJson(["--version"]);
  assert.equal(result.code, 0);
  assert.deepEqual(result.doc, { schema_version: 1, version: packageVersion() });
});

test("--help prints usage to stdout and exits 0", () => {
  const result = run(["--help"]);
  assert.equal(result.code, 0);
  assert.match(result.stdout, /^specbound \S+ — /);
  assert.match(result.stdout, /Usage:/);
  assert.match(result.stdout, /Exit codes: 0 ok, 1 a check found problems, 2 did not run/);
  assert.equal(result.stderr, "");
});

test("-h is the same as --help", () => {
  assert.equal(run(["-h"]).stdout, run(["--help"]).stdout);
});

test("bare specbound prints usage and exits 0", () => {
  const result = run([]);
  assert.equal(result.code, 0);
  assert.equal(result.stdout, run(["--help"]).stdout);
});

test("--help --json is one document", () => {
  const result = runJson(["--help"]);
  assert.equal(result.code, 0);
  assert.equal(result.doc.schema_version, 1);
  assert.equal(result.doc.version, packageVersion());
  assert.ok(Array.isArray(result.doc.commands));
});

test("an unknown command exits 2 with the error on stderr", () => {
  const result = run(["frobnicate"]);
  assert.equal(result.code, 2);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /unknown command 'frobnicate'/);
});

test("an unknown command in --json mode exits 2 with an error document", () => {
  const result = runJson(["frobnicate"]);
  assert.equal(result.code, 2);
  assert.equal(result.doc.schema_version, 1);
  assert.equal(result.doc.command, null);
  assert.deepEqual(Object.keys(result.doc.error as object).sort(), ["code", "message"]);
  assert.equal((result.doc.error as { code: string }).code, "unknown-command");
  assert.equal(result.stderr, "");
});

test("an unknown flag exits 2", () => {
  const result = run(["--frobnicate"]);
  assert.equal(result.code, 2);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /unknown option '--frobnicate'/);
});

test("an unknown flag in --json mode exits 2 with an error document", () => {
  const result = runJson(["--frobnicate"]);
  assert.equal(result.code, 2);
  assert.equal((result.doc.error as { code: string }).code, "unknown-option");
});

test("a stray positional argument exits 2", () => {
  const result = run(["roots", "extra"]);
  assert.equal(result.code, 2);
  assert.match(result.stderr, /unexpected argument 'extra'/);
  // The first argument that is not an option names the command, wherever it stands.
  const unknown = run(["--version", "extra"]);
  assert.equal(unknown.code, 2);
  assert.match(unknown.stderr, /unknown command 'extra'/);
});

test("options may come before the command, values included", () => {
  const result = run(["--json", "roots"]);
  assert.equal(result.code, 0, result.stderr);
  const doc = JSON.parse(result.stdout) as { command: string };
  assert.equal(doc.command, "roots");
  const withValue = run(["--dir", ".", "--json", "roots"]);
  assert.equal(withValue.code, 0, withValue.stderr);
  assert.equal((JSON.parse(withValue.stdout) as { command: string }).command, "roots");
});

test("an option value error is a one-line message", () => {
  const result = run(["roots", "--dir", "--json"]);
  assert.equal(result.code, 2);
  const doc = JSON.parse(result.stdout) as { command: string; error: { code: string; message: string } };
  assert.equal(doc.command, "roots");
  assert.equal(doc.error.code, "invalid-option-value");
  assert.doesNotMatch(doc.error.message, /\n|\.\./);
});

test("too old a Node exits 2 with one 'specbound' prefix, in text and JSON", () => {
  const base = makeTree({ "old-node.cjs": 'Object.defineProperty(process.versions, "node", { value: "20.1.0" });\n' });
  trees.push(base);
  const preload = path.join(base, "old-node.cjs");
  const text = childProcess.spawnSync(process.execPath, ["-r", preload, BUNDLE, "--version"], { encoding: "utf8" });
  assert.equal(text.status, 2);
  assert.equal(text.stderr, "specbound needs Node.js 22 or later (found 20.1.0)\n");
  const json = childProcess.spawnSync(process.execPath, ["-r", preload, BUNDLE, "--version", "--json"], { encoding: "utf8" });
  assert.equal(json.status, 2);
  assert.equal((JSON.parse(json.stdout) as { error: { code: string } }).error.code, "node-too-old");
});

test("a reader that closes early is not a crash", async () => {
  // Enough roots that the JSON document is larger than a pipe buffer (64 KiB).
  const spec: Record<string, string> = { ".git/": "" };
  for (let index = 0; index < 1500; index += 1) spec[`project-${index}/context/.sdd.yml`] = "layout: flat\n";
  const base = makeTree(spec);
  trees.push(base);
  const child = childProcess.spawn(process.execPath, [BUNDLE, "roots", "--json"], { cwd: base });
  let stderr = "";
  child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
    stderr += chunk;
  });
  child.stdout.once("data", () => child.stdout.destroy());
  const code = await new Promise<number | null>((resolve) => child.on("close", (status) => resolve(status)));
  assert.equal(code, 0, stderr);
  assert.equal(stderr, "");
});

test("a reader of stderr that closes early is not a crash", async () => {
  // Enough warnings (dangling markers) that stderr outgrows a pipe buffer (64 KiB).
  const base = makeTree({ ".git/": "" });
  trees.push(base);
  for (let index = 0; index < 3000; index += 1) {
    const root = path.join(base, `project-${index}`, "context");
    fs.mkdirSync(root, { recursive: true });
    fs.symlinkSync("missing.yml", path.join(root, ".sdd.yml"));
  }
  const child = childProcess.spawn(process.execPath, [BUNDLE, "roots"], { cwd: base, stdio: ["ignore", "ignore", "pipe"] });
  child.stderr.once("data", () => child.stderr.destroy());
  const code = await new Promise<number | null>((resolve) => child.on("close", (status) => resolve(status)));
  assert.equal(code, 0);
});

test("an unexpected failure is internal-error, exit 2, naming the command", () => {
  const base = makeTree({
    ".git/": "",
    "a/context/.sdd.yml": "layout: flat\n",
    "b/context/.sdd.yml": "layout: flat\n",
    // Text output pads columns with padEnd; JSON output sorts roots with Buffer.compare.
    "break-text.cjs": 'String.prototype.padEnd = function () { throw new Error("boom"); };\n',
    "break-json.cjs": 'Buffer.compare = function () { throw new Error("boom"); };\n',
  });
  trees.push(base);
  const text = childProcess.spawnSync(process.execPath, ["-r", path.join(base, "break-text.cjs"), BUNDLE, "roots"], {
    cwd: base,
    encoding: "utf8",
  });
  assert.equal(text.status, 2);
  assert.equal(text.stderr, "specbound: internal error: boom\n");
  const json = childProcess.spawnSync(
    process.execPath,
    ["-r", path.join(base, "break-json.cjs"), BUNDLE, "roots", "--json"],
    { cwd: base, encoding: "utf8" },
  );
  assert.equal(json.status, 2);
  const doc = JSON.parse(json.stdout) as { command: string; error: { code: string; message: string } };
  assert.deepEqual([doc.command, doc.error.code, doc.error.message], ["roots", "internal-error", "internal error: boom"]);
});

test("a command's option without the command names the command it needs", () => {
  const result = run(["--dir", "x"]);
  assert.equal(result.code, 2);
  assert.match(result.stderr, /'--dir' needs a command, as in 'specbound roots --dir …'/);
});

test("text-mode error messages escape control characters from user input", () => {
  const result = run(["roots", "--dir", "x\u001b[2Jy"]);
  assert.equal(result.code, 2);
  assert.ok(!result.stderr.includes("\u001b"), JSON.stringify(result.stderr));
  assert.match(result.stderr, /x\\x1b\[2Jy/);
});

test("a reader that closes early never turns into exit 2 (repeated: macOS socketpairs vary)", async () => {
  // A Node parent's stdio on macOS is a socketpair: a closed reader gives EPIPE, ENOTCONN or
  // ECONNRESET at random. Repeat so a code the guard misses shows up here, not as a CI flake.
  const base = makeTree({ ".git/": "" });
  trees.push(base);
  for (let index = 0; index < 1500; index += 1) {
    const root = path.join(base, `p-${index}`, "context");
    fs.mkdirSync(root, { recursive: true });
    fs.symlinkSync("missing.yml", path.join(root, ".sdd.yml"));
  }
  const codes: (number | null)[] = [];
  for (let round = 0; round < 15; round += 1) {
    const child = childProcess.spawn(process.execPath, [BUNDLE, "roots"], { cwd: base, stdio: ["ignore", "pipe", "pipe"] });
    child.stdout.once("data", () => child.stdout.destroy());
    child.stderr.once("data", () => child.stderr.destroy());
    codes.push(await new Promise<number | null>((resolve) => child.on("close", (status) => resolve(status))));
  }
  assert.deepEqual(codes, codes.map(() => 0));
});
