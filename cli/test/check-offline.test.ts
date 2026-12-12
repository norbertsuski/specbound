import * as assert from "node:assert/strict";
import * as childProcess from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { after, test } from "node:test";
import { BUNDLE, REPO, makeTree, removeTree } from "./helpers.ts";

const GUARD = path.join(REPO, "cli/check-offline.mjs");
const trees: string[] = [];

after(() => {
  for (const base of trees) removeTree(base);
});

function guard(file: string): { code: number | null; stderr: string } {
  const result = childProcess.spawnSync(process.execPath, [GUARD, file], { encoding: "utf8" });
  return { code: result.status, stderr: result.stderr };
}

/** A copy of the committed bundle with one extra line. */
function mutated(extra: string): string {
  const base = makeTree({});
  trees.push(base);
  const copy = path.join(base, "specbound.mjs");
  fs.writeFileSync(copy, `${fs.readFileSync(BUNDLE, "utf8")}\n${extra}\n`);
  return copy;
}

test("the committed bundle passes the offline guard", () => {
  assert.equal(guard(BUNDLE).code, 0);
});

for (const line of [
  'import "node:https";',
  'import * as net from "net";',
  'export { request } from "node:http";',
  'const dns = await import("node:dns/promises");',
  'const cp = require("child_process");',
  'return __require("https").get;',
  'import { createRequire } from "node:module";',
  'createRequire(import.meta.url)("child_process");',
  'import * as inspector from "node:inspector";',
  'import cluster from "node:cluster";',
  'import { Worker } from "node:worker_threads";',
  'process.binding("tcp_wrap");',
  'const https = process.getBuiltinModule("node:https");',
  'await fetch("https://example.com");',
  "new WebSocket(url);",
]) {
  test(`the guard catches: ${line}`, () => {
    const result = guard(mutated(line));
    assert.equal(result.code, 1);
    assert.match(result.stderr, /check:offline: .*specbound\.mjs:\d+ /);
  });
}
