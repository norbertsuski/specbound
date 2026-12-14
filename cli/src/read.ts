// How every check reads files: the "Reading files" rules of
// skills/sdd-shape/references/requirement-tracing.md, in one place, so the tracing and
// structure checks read a file the same way. Everything but readText is a pure function.
//
// node: builtins are imported as namespaces (see output.ts).
import * as fs from "node:fs";
import { byteOrder } from "./roots.ts";

/** A file that can't be read, or isn't UTF-8. It stops its root: there is no result. */
export class Unreadable extends Error {
  /** The path as the caller named it. */
  readonly file: string;

  constructor(file: string, reason: string) {
    super(`${file} ${reason}`);
    this.file = file;
  }
}

const UTF8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false });

/**
 * The text of a regular file, UTF-8 with or without a byte order mark, with every line
 * break as `\n`. `shown` is the name used in the error. Throws Unreadable otherwise.
 */
export function readText(file: string, shown: string = file): string {
  let info: fs.Stats | undefined;
  try {
    info = fs.statSync(file, { throwIfNoEntry: false });
  } catch (error) {
    throw new Unreadable(shown, `cannot be read (${errorCode(error)})`);
  }
  if (info === undefined) throw new Unreadable(shown, "cannot be read (ENOENT)");
  // Only a regular file is read: a FIFO would block the read forever.
  if (!info.isFile()) throw new Unreadable(shown, "is not a regular file");
  let bytes: Buffer;
  try {
    bytes = fs.readFileSync(file);
  } catch (error) {
    throw new Unreadable(shown, `cannot be read (${errorCode(error)})`);
  }
  let text: string;
  try {
    text = UTF8.decode(bytes); // drops a leading byte order mark
  } catch {
    throw new Unreadable(shown, "is not UTF-8");
  }
  return text.replace(/\r\n?/g, "\n");
}

// --- Folders: a missing or unsearchable path reads as absent -----------------------

function statOf(target: string): fs.Stats | undefined {
  try {
    return fs.statSync(target, { throwIfNoEntry: false });
  } catch {
    return undefined;
  }
}

export const isDir = (target: string): boolean => statOf(target)?.isDirectory() === true;
export const isFile = (target: string): boolean => statOf(target)?.isFile() === true;

/** The names in a folder, in byte order. A folder that can't be listed stops the root. */
export function listFolder(folder: string, shown: string): string[] {
  try {
    return fs.readdirSync(folder).sort(byteOrder);
  } catch (error) {
    throw new Unreadable(shown, `cannot be listed (${errorCode(error)})`);
  }
}

function errorCode(error: unknown): string {
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" ? code : error instanceof Error ? error.message : String(error);
}

/** Python's str.partition: the text before the first `sep`, whether it was found, and the rest. */
function partition(text: string, sep: string): [string, boolean, string] {
  const at = text.indexOf(sep);
  return at === -1 ? [text, false, ""] : [text.slice(0, at), true, text.slice(at + sep.length)];
}

// --- Keys -------------------------------------------------------------------

/** A key's value: a string, or null when it counts as a missing key. */
export type Keys = Map<string, string | null>;

/**
 * Keys whose empty or `null` value is kept as written, not read as a missing key:
 * for `tracing` and `requirements` it is an invalid value, and for `archived_at`
 * `null` is the value `/sdd-new` writes.
 */
const KEEP_EMPTY: ReadonlySet<string> = new Set(["tracing", "requirements", "archived_at"]);

const KEY_LINE = /^([A-Za-z_][\p{L}\p{N}_-]*):(?:\s+([^\n]*))?$/u;
const QUOTED = /^(["'])([^\n]*?)\1\s*(?:\s#[^\n]*)?$/;
const COMMENT = /(?:^|\s+)#[^\n]*$/;

/**
 * Top-level `key: value` pairs of `.sdd.yml` or a frontmatter block, without quotes and
 * trailing comments. The first occurrence of a key counts.
 */
export function parseKeys(lines: readonly string[]): Keys {
  const keys: Keys = new Map();
  for (const line of lines) {
    const match = KEY_LINE.exec(line);
    if (match === null) continue;
    const name = match[1] ?? "";
    let value = (match[2] ?? "").trim();
    const quoted = QUOTED.exec(value);
    value = quoted !== null ? (quoted[2] ?? "") : value.replace(COMMENT, "");
    const empty = value.trim() === "" || (value === "null" && quoted === null);
    if (!keys.has(name)) keys.set(name, empty && !KEEP_EMPTY.has(name) ? null : value);
  }
  return keys;
}

export interface Document {
  /** Frontmatter keys; empty when the file has no closed frontmatter block. */
  keys: Keys;
  /** Whether the file starts with a closed `---` block. */
  hasFrontmatter: boolean;
  /** The text after the frontmatter. */
  body: string;
  /** How many lines come before the body (0 without frontmatter). */
  bodyLine: number;
}

/** Splits a Markdown file into its frontmatter keys and the rest. */
export function splitFrontmatter(text: string): Document {
  const lines = text.split("\n");
  if ((lines[0] ?? "").trimEnd() === "---") {
    for (let end = 1; end < lines.length; end += 1) {
      if ((lines[end] ?? "").trimEnd() === "---") {
        return {
          keys: parseKeys(lines.slice(1, end)),
          hasFrontmatter: true,
          body: lines.slice(end + 1).join("\n"),
          bodyLine: end + 1,
        };
      }
    }
  }
  return { keys: new Map(), hasFrontmatter: false, body: text, bodyLine: 0 };
}

// --- Visible lines ------------------------------------------------------------

/** Visible lines of a Markdown body: without fenced code blocks and HTML comments. */
export interface Visible {
  lines: string[];
  /** The 1-based line (in the body) where a code block that is never closed starts, or null. */
  unclosedAt: number | null;
}

const FENCE = /^\s*(?:(?:[-*+]|[0-9]+[.)])\s+)?(`{3,}(?=[^`]*$)|~{3,})/;

/** Where the next `<!--` outside inline code starts in the line, or -1. */
function commentStart(line: string, from: number): number {
  let position = from;
  for (;;) {
    const marks = /`+|<!--/g;
    marks.lastIndex = position;
    const mark = marks.exec(line);
    if (mark === null) return -1;
    if (mark[0] === "<!--") return mark.index;
    position = mark.index + mark[0].length;
    const closings = /`+/g;
    closings.lastIndex = position;
    for (let closing = closings.exec(line); closing !== null; closing = closings.exec(line)) {
      if (closing[0].length === mark[0].length) {
        position = closing.index + closing[0].length;
        break;
      }
    }
  }
}

export function visibleLines(text: string): Visible {
  const lines: string[] = [];
  let fence: string | null = null;
  let fenceAt: number | null = null;
  let rest = text;
  let offset = 0;
  let lineNumber = 1;
  // Where the next `-->` and `<!--` start in `text` (-1: none left). `rest` only moves
  // forward through `text`, so each is searched again only once `rest` has passed it.
  let nextClose = 0;
  let nextOpen = 0;
  while (rest !== "") {
    // `rest` is always a suffix of `text`, so its start is where this line started.
    const start = text.length - rest.length;
    for (let index = text.indexOf("\n", offset); index !== -1 && index < start; index = text.indexOf("\n", index + 1)) {
      lineNumber += 1;
    }
    offset = start;
    let line: string;
    [line, , rest] = partition(rest, "\n");
    if (fence !== null) {
      const closing = new RegExp(`^\\s*${escapeRegExp(fence[0] ?? "")}{${fence.length},}\\s*$`);
      if (closing.test(line)) {
        fence = null;
        fenceAt = null;
      }
      continue;
    }
    const opening = FENCE.exec(line);
    if (opening !== null) {
      fence = opening[1] ?? "";
      fenceAt = lineNumber;
      continue;
    }
    let comment = commentStart(line, 0);
    while (comment >= 0) {
      // The comment closes at the first `-->` after it, in this line or a later one; it
      // counts only when no `<!--` comes before that `-->`. Later lines are searched in
      // `text` itself through cached positions, so a file full of unclosed `<!--` stays
      // linear instead of re-scanning the rest of the file for each one.
      const tail = line.slice(comment + 4);
      const inLine = tail.indexOf("-->");
      if (inLine !== -1) {
        if (!tail.slice(0, inLine).includes("<!--")) {
          line = line.slice(0, comment) + tail.slice(inLine + 3);
          comment = commentStart(line, comment);
        } else {
          comment = commentStart(line, comment + 4); // ordinary text
        }
        continue;
      }
      const restStart = text.length - rest.length;
      if (nextClose !== -1 && nextClose < restStart) nextClose = text.indexOf("-->", restStart);
      if (nextOpen !== -1 && nextOpen < restStart) nextOpen = text.indexOf("<!--", restStart);
      const closed = rest !== "" && nextClose !== -1;
      const opensFirst = tail.includes("<!--") || (nextOpen !== -1 && nextOpen + 4 <= nextClose);
      if (closed && !opensFirst) {
        const afterStart = nextClose + 3;
        const lineEnd = text.indexOf("\n", afterStart);
        line = line.slice(0, comment) + text.slice(afterStart, lineEnd === -1 ? text.length : lineEnd);
        rest = lineEnd === -1 ? "" : text.slice(lineEnd + 1);
        comment = commentStart(line, comment);
      } else {
        comment = commentStart(line, comment + 4); // ordinary text
      }
    }
    lines.push(line);
  }
  return { lines, unclosedAt: fence === null ? null : fenceAt };
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Lines under a `## ` heading, up to the next `## ` heading. */
export function section(lines: readonly string[], heading: string): string[] {
  const result: string[] = [];
  let inside = false;
  for (const line of lines) {
    if (line.startsWith("## ")) inside = line.trimEnd() === heading;
    else if (inside) result.push(line);
  }
  return result;
}

// --- IDs, dates, tables ---------------------------------------------------------

const ID = "(?:FR-[0-9]{3}|US-[0-9]{2})";
/** An FR or US ID. */
export const ID_EXACT = new RegExp(`^${ID}$`);
// No letter, digit or hyphen may touch either end. An underscore may (_FR-001_).
const ID_IN_TEXT = new RegExp(`(?<![\\p{L}\\p{N}-])${ID}(?![\\p{L}\\p{N}-])`, "gu");

/** Every FR and US ID written out in the text. */
export function findIds(text: string): Set<string> {
  return new Set(text.match(ID_IN_TEXT) ?? []);
}

/** A valid `YYYY-MM-DD` date. */
export function isDate(value: string | null | undefined): value is string {
  const match = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(value ?? "");
  if (match === null) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0;
  return day <= days;
}

const TABLE_DIVIDER = /^\s*\|?(?:\s*:?-+:?\s*\|)+(?:\s*:?-+:?)?\s*$/;

/** Cells of a table row. The outer pipes are optional, and `\|` is text. */
export function tableCells(line: string): string[] {
  let cells = line.trim().split(/(?<!\\)\|/).map((cell) => cell.trim());
  if (cells[0] === "") cells = cells.slice(1);
  if (cells.length > 0 && cells[cells.length - 1] === "") cells = cells.slice(0, -1);
  return cells;
}

/** The text of a cell without formatting or a link around it. */
export function plainCell(cell: string): string {
  const trimmed = stripChars(cell, "`*_ ");
  const link = /^\[([^\n]*)\]\([^)]*\)$/.exec(trimmed);
  return link === null ? trimmed : stripChars(link[1] ?? "", "`*_ ");
}

function stripChars(text: string, chars: string): string {
  let start = 0;
  let end = text.length;
  while (start < end && chars.includes(text[start] ?? "")) start += 1;
  while (end > start && chars.includes(text[end - 1] ?? "")) end -= 1;
  return text.slice(start, end);
}

/** A table: the column names as written (formatting removed) and its rows as cells. */
export interface Table {
  names: string[];
  rows: string[][];
}

/** The first table in the lines: a row with a `|` followed by a divider row. */
export function firstTable(lines: readonly string[]): Table | null {
  for (let start = 0; start + 1 < lines.length; start += 1) {
    const line = lines[start] ?? "";
    if (line.includes("|") && TABLE_DIVIDER.test(lines[start + 1] ?? "")) {
      const rows: string[][] = [];
      for (const row of lines.slice(start + 2)) {
        if (!row.includes("|")) break;
        rows.push(tableCells(row));
      }
      return { names: tableCells(line).map(plainCell), rows };
    }
  }
  return null;
}
