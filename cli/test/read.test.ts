// Unit tests for the shared reader (cli/src/read.ts): the "Reading files" rules of
// skills/sdd-shape/references/requirement-tracing.md, tested directly instead of only
// through the samples.
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";
import { Unreadable, parseKeys, readText, splitFrontmatter, tableCells, visibleLines } from "../src/read.ts";
import { makeTree } from "./helpers.ts";

const visible = (text: string): string[] => visibleLines(text).lines;

test("readText drops a byte order mark and turns every line break into \\n", () => {
  const base = makeTree({ "a.md": "﻿one\r\ntwo\rthree\n" });
  assert.equal(readText(path.join(base, "a.md")), "one\ntwo\nthree\n");
});

test("readText throws Unreadable for a file that isn't UTF-8, is missing or is a folder", () => {
  const base = makeTree({ "dir/": "" });
  fs.writeFileSync(path.join(base, "bad.md"), Buffer.from([0x23, 0xff, 0x0a]));
  assert.throws(() => readText(path.join(base, "bad.md"), "bad.md"), (error: unknown) => error instanceof Unreadable && error.message === "bad.md is not UTF-8");
  assert.throws(() => readText(path.join(base, "none.md"), "none.md"), Unreadable);
  assert.throws(() => readText(path.join(base, "dir"), "dir"), /is not a regular file/);
});

test("fenced code blocks are hidden: backticks, tildes, longer and listed fences", () => {
  const text = ["a", "```", "hidden", "```", "b", "~~~", "```", "hidden", "~~~", "c", "````md", "```", "````", "d", "- ```", "hidden", "```", "e"].join("\n");
  assert.deepEqual(visible(text), ["a", "b", "c", "d", "e"]);
  assert.equal(visibleLines(text).unclosedAt, null);
});

test("a closing fence must use the same character and be at least as long", () => {
  assert.deepEqual(visible(["````", "```", "~~~~", "x", "````", "after"].join("\n")), ["after"]);
});

test("a code block that is never closed hides the rest of the file and reports where it starts", () => {
  const result = visibleLines(["# Title", "", "```", "FR-002", "## Later"].join("\n"));
  assert.deepEqual(result.lines, ["# Title", ""]);
  assert.equal(result.unclosedAt, 3);
});

test("an info string with a backtick does not open a backtick fence", () => {
  assert.deepEqual(visible(["``` a`b", "kept"].join("\n")), ["``` a`b", "kept"]);
});

test("HTML comments are hidden, on one line or across lines", () => {
  assert.deepEqual(visible("a <!-- x --> b"), ["a  b"]);
  assert.deepEqual(visible(["a <!-- start", "hidden", "end --> b", "c"].join("\n")), ["a  b", "c"]);
  assert.deepEqual(visible("<!-- one --> mid <!-- two --> end"), [" mid  end"]);
});

test("an unclosed <!--, or one followed by another <!-- before -->, is ordinary text", () => {
  assert.deepEqual(visible(["a <!-- never", "b"].join("\n")), ["a <!-- never", "b"]);
  assert.deepEqual(visible(["a <!-- one", "b <!-- two -->", "c"].join("\n")), ["a <!-- one", "b ", "c"]);
});

test("a <!-- inside inline code is not a comment", () => {
  assert.deepEqual(visible("use `<!--` here --> ok"), ["use `<!--` here --> ok"]);
});

test("many unclosed <!-- lines are read in linear time", () => {
  const text = Array.from({ length: 40_000 }, () => "text <!-- never closed").join("\n");
  const started = performance.now();
  assert.equal(visible(text).length, 40_000);
  assert.ok(performance.now() - started < 2_000, "visibleLines took too long on unclosed comments");
});

test("keys: first key wins, quotes keep '#', a trailing comment is dropped, empty and null are missing (but archived_at keeps null)", () => {
  const keys = parseKeys(['status: "a # b"', "status: later", "title: Plain  # note", "updated:", "archived_at: null", "owner: null", "quoted: 'null'"]);
  assert.equal(keys.get("status"), "a # b");
  assert.equal(keys.get("title"), "Plain");
  assert.equal(keys.get("updated"), null);
  assert.equal(keys.get("archived_at"), "null"); // kept as written: /sdd-new writes it
  assert.equal(keys.get("owner"), null);
  assert.equal(keys.get("quoted"), "null");
});

test("frontmatter needs a closed --- block at the very start", () => {
  const closed = splitFrontmatter(["---", "a: 1", "---", "body"].join("\n"));
  assert.equal(closed.hasFrontmatter, true);
  assert.equal(closed.keys.get("a"), "1");
  assert.equal(closed.body, "body");
  assert.equal(splitFrontmatter(["---", "a: 1", "body"].join("\n")).hasFrontmatter, false);
  assert.equal(splitFrontmatter(["", "---", "a: 1", "---"].join("\n")).hasFrontmatter, false);
});

test("table cells: outer pipes dropped, \\| is text inside a cell", () => {
  assert.deepEqual(tableCells("| S-02 | FR-002 \\| FR-001 | done |"), ["S-02", "FR-002 \\| FR-001", "done"]);
  assert.deepEqual(tableCells("a | b"), ["a", "b"]);
});
