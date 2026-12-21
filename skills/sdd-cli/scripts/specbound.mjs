#!/usr/bin/env node
// Generated from cli/src by cli/build.mjs. Do not edit: change cli/src and run `npm run bundle`.

// cli/src/main.ts
import * as util from "node:util";

// cli/src/output.ts
var SCHEMA_VERSION = 1;
var EXIT_OK = 0;
var EXIT_PROBLEMS = 1;
var EXIT_NOT_RUN = 2;
var CliError = class extends Error {
  code;
  constructor(code, message) {
    super(message);
    this.code = code;
  }
};
function printJson(document) {
  process.stdout.write(`${JSON.stringify(document, null, 2)}
`);
}
function printText(text) {
  process.stdout.write(text.endsWith("\n") ? text : `${text}
`);
}
function printWarning(message) {
  process.stderr.write(`specbound: warning: ${message}
`);
}
function reportError(json, command, error) {
  if (json) {
    printJson({
      schema_version: SCHEMA_VERSION,
      command,
      error: { code: error.code, message: error.message }
    });
  } else {
    const text = printable(error.message);
    process.stderr.write(`${text.startsWith("specbound ") ? text : `specbound: ${text}`}
`);
  }
  return EXIT_NOT_RUN;
}
var READER_GONE = /* @__PURE__ */ new Set(["EPIPE", "ENOTCONN", "ECONNRESET"]);
function guardOutput() {
  for (const stream of [process.stdout, process.stderr]) {
    stream.on("error", (error) => {
      if (!READER_GONE.has(error.code ?? "")) process.exitCode = EXIT_NOT_RUN;
    });
  }
}
function printable(text) {
  return text.replace(
    /[\\\u0000-\u001f\u007f-\u009f]/g,
    (char) => char === "\\" ? "\\\\" : `\\x${char.charCodeAt(0).toString(16).padStart(2, "0")}`
  );
}

// cli/src/roots.ts
import * as fs from "node:fs";
import * as path from "node:path";
var MARKER = ".sdd.yml";
var EXCLUDED_FOLDERS = /* @__PURE__ */ new Set(["node_modules", ".git", "dist", "build", ".next", "coverage"]);
var FLAT_LINE = /^layout:[ \t]*flat/m;
function byteOrder(a, b) {
  return Buffer.compare(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));
}
function lstat(target) {
  try {
    return fs.lstatSync(target, { throwIfNoEntry: false });
  } catch {
    return void 0;
  }
}
function stat(target) {
  try {
    return fs.statSync(target, { throwIfNoEntry: false });
  } catch {
    return void 0;
  }
}
function isFolder(target) {
  return stat(target)?.isDirectory() === true;
}
function probeFolder(target) {
  try {
    return fs.statSync(target, { throwIfNoEntry: false })?.isDirectory() === true ? "yes" : "no";
  } catch (error) {
    const code = error.code;
    return code === "ELOOP" || code === "ENOTDIR" || code === "ENAMETOOLONG" ? "no" : "unknown";
  }
}
function realPath(target) {
  return fs.realpathSync.native(target);
}
function isSameOrInside(child, parent) {
  if (child === parent) return true;
  const prefix = parent.endsWith(path.sep) ? parent : parent + path.sep;
  return child.startsWith(prefix);
}
function depth(folder) {
  return folder.split(path.sep).filter((part) => part !== "").length;
}
function errorText(error) {
  const code = error.code;
  return typeof code === "string" ? code : error instanceof Error ? error.message : String(error);
}
function searchStart(cwd, dir) {
  if (dir !== void 0) {
    const resolved = path.resolve(cwd, dir);
    if (dir === "" || !isFolder(resolved)) {
      throw new CliError("bad-dir", `--dir '${dir}' is not a folder`);
    }
    try {
      fs.accessSync(resolved, fs.constants.R_OK | fs.constants.X_OK);
      return realPath(resolved);
    } catch {
      throw new CliError("bad-dir", `--dir '${dir}' cannot be read`);
    }
  }
  let folder = cwd;
  for (; ; ) {
    if (lstat(path.join(folder, ".git")) !== void 0) return realPath(folder);
    const parent = path.dirname(folder);
    if (parent === folder) return realPath(cwd);
    folder = parent;
  }
}
function readLayout(root, relative7, warnings) {
  const marker = path.join(root, MARKER);
  const markerPath = relative7 === "." ? MARKER : `${relative7}/${MARKER}`;
  let text = "";
  let problem;
  const info = stat(marker);
  if (info === void 0 || !info.isFile()) {
    problem = info === void 0 ? "cannot read the marker" : "the marker is not a regular file";
  } else {
    try {
      text = fs.readFileSync(marker, "utf8").replace(/^\uFEFF/, "");
    } catch (error) {
      problem = `cannot read the marker (${errorText(error)})`;
    }
  }
  const foundation = probeFolder(path.join(root, "foundation"));
  const layout = FLAT_LINE.test(text) || foundation === "yes" ? "flat" : "legacy";
  if (problem !== void 0) {
    warnings.push({
      code: "unreadable-marker",
      path: markerPath,
      message: foundation === "unknown" ? `${problem}, and the folder cannot be searched; the layout reported (${layout}) may be wrong` : `${problem}; layout decided by folder structure`
    });
  }
  return layout;
}
function readApps(root, relative7, warnings) {
  let entries;
  try {
    entries = fs.readdirSync(root, { withFileTypes: true });
  } catch (error) {
    warnings.push({ code: "unreadable-folder", path: relative7, message: `cannot list apps (${errorText(error)})` });
    return [];
  }
  return entries.filter((entry) => !entry.name.startsWith(".")).filter((entry) => entry.isDirectory() || entry.isSymbolicLink() && isFolder(path.join(root, entry.name))).map((entry) => entry.name).sort(byteOrder);
}
function markNearest(roots, searchRoot, cwd) {
  let best;
  let bestScore = -1;
  let tied = false;
  for (const root of roots) {
    const absolute = path.join(searchRoot, root.path);
    const parent = path.dirname(absolute);
    if (!isSameOrInside(cwd, parent)) continue;
    const score = isSameOrInside(cwd, absolute) ? depth(absolute) : depth(parent);
    if (score > bestScore) {
      best = root;
      bestScore = score;
      tied = false;
    } else if (score === bestScore) {
      tied = true;
    }
  }
  if (best !== void 0 && !tied) best.nearest = true;
}
function rootAt(folder, relative7, warnings) {
  const layout = readLayout(folder, relative7, warnings);
  return { path: relative7, layout, apps: layout === "legacy" ? readApps(folder, relative7, warnings) : [], nearest: false };
}
function discover(cwd, dir) {
  let realCwd;
  try {
    realCwd = realPath(cwd);
  } catch (error) {
    throw new CliError("unreadable-start", `cannot resolve the current folder (${errorText(error)})`);
  }
  const searchRoot = searchStart(cwd, dir);
  const roots = [];
  const warnings = [];
  try {
    fs.readdirSync(searchRoot);
  } catch (error) {
    throw new CliError("unreadable-start", `cannot read the search folder ${searchRoot} (${errorText(error)})`);
  }
  const pending = [searchRoot];
  for (let folder = pending.pop(); folder !== void 0; folder = pending.pop()) {
    const relative7 = path.relative(searchRoot, folder).split(path.sep).join("/") || ".";
    let entries;
    try {
      entries = fs.readdirSync(folder, { withFileTypes: true });
    } catch (error) {
      warnings.push({ code: "unreadable-folder", path: relative7, message: `skipped (${errorText(error)})` });
      continue;
    }
    for (const entry of entries) {
      if (entry.name === MARKER && !entry.isDirectory()) roots.push(rootAt(folder, relative7, warnings));
      if (entry.isDirectory() && !EXCLUDED_FOLDERS.has(entry.name)) {
        pending.push(path.join(folder, entry.name));
      }
    }
  }
  roots.sort((a, b) => byteOrder(a.path, b.path));
  warnings.sort((a, b) => byteOrder(a.path, b.path) || byteOrder(a.code, b.code));
  markNearest(roots, searchRoot, realCwd);
  return { searchRoot, roots, warnings };
}

// cli/src/commands/roots.ts
var rootsCommand = {
  name: "roots",
  summary: "List context/ roots with their layout and apps, and mark the nearest (read-only)",
  usage: [
    "specbound roots [--dir <path>] [--json]",
    "",
    "Searches from --dir, else from the nearest folder above the current one that has .git,",
    "else from the current folder. Skips node_modules, .git, dist, build, .next and coverage."
  ],
  options: { dir: { type: "string" } },
  run({ values, json, cwd }) {
    const dir = typeof values.dir === "string" ? values.dir : void 0;
    const { searchRoot, roots, warnings } = discover(cwd, dir);
    if (json) {
      printJson({ schema_version: SCHEMA_VERSION, command: "roots", search_root: searchRoot, roots, warnings });
      return EXIT_OK;
    }
    if (roots.length === 0) {
      printText(`No context roots found under ${printable(searchRoot)}. Run /sdd-init to create one.`);
    } else {
      const shown = roots.map((root) => ({ ...root, path: printable(root.path), apps: root.apps.map(printable) }));
      const pathWidth = Math.max(...shown.map((root) => root.path.length));
      const lines = shown.map((root) => {
        const parts = [root.path.padEnd(pathWidth), root.layout.padEnd(6)];
        if (root.layout === "legacy") parts.push(`apps: ${root.apps.length > 0 ? root.apps.join(", ") : "(none)"}`);
        if (root.nearest) parts.push("(nearest)");
        return parts.join("  ").trimEnd();
      });
      printText(lines.join("\n"));
    }
    for (const warning of warnings) printWarning(printable(`${warning.path}: ${warning.message}`));
    return EXIT_OK;
  }
};

// cli/src/commands/status.ts
import * as path6 from "node:path";

// cli/src/read.ts
import * as fs2 from "node:fs";
var Unreadable = class extends Error {
  /** The path as the caller named it. */
  file;
  constructor(file, reason) {
    super(`${file} ${reason}`);
    this.file = file;
  }
};
var UTF8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false });
function readText(file, shown = file) {
  let info;
  try {
    info = fs2.statSync(file, { throwIfNoEntry: false });
  } catch (error) {
    throw new Unreadable(shown, `cannot be read (${errorCode(error)})`);
  }
  if (info === void 0) throw new Unreadable(shown, "cannot be read (ENOENT)");
  if (!info.isFile()) throw new Unreadable(shown, "is not a regular file");
  let bytes;
  try {
    bytes = fs2.readFileSync(file);
  } catch (error) {
    throw new Unreadable(shown, `cannot be read (${errorCode(error)})`);
  }
  let text;
  try {
    text = UTF8.decode(bytes);
  } catch {
    throw new Unreadable(shown, "is not UTF-8");
  }
  return text.replace(/\r\n?/g, "\n");
}
function statOf(target) {
  try {
    return fs2.statSync(target, { throwIfNoEntry: false });
  } catch {
    return void 0;
  }
}
var isDir = (target) => statOf(target)?.isDirectory() === true;
var isFile = (target) => statOf(target)?.isFile() === true;
function listFolder(folder, shown) {
  try {
    return fs2.readdirSync(folder).sort(byteOrder);
  } catch (error) {
    throw new Unreadable(shown, `cannot be listed (${errorCode(error)})`);
  }
}
function errorCode(error) {
  const code = error.code;
  return typeof code === "string" ? code : error instanceof Error ? error.message : String(error);
}
function partition(text, sep7) {
  const at = text.indexOf(sep7);
  return at === -1 ? [text, false, ""] : [text.slice(0, at), true, text.slice(at + sep7.length)];
}
var KEEP_EMPTY = /* @__PURE__ */ new Set(["tracing", "requirements", "archived_at"]);
var KEY_LINE = /^([A-Za-z_][\p{L}\p{N}_-]*):(?:\s+([^\n]*))?$/u;
var QUOTED = /^(["'])([^\n]*?)\1\s*(?:\s#[^\n]*)?$/;
var COMMENT = /(?:^|\s+)#[^\n]*$/;
function parseKeys(lines) {
  const keys = /* @__PURE__ */ new Map();
  for (const line of lines) {
    const match = KEY_LINE.exec(line);
    if (match === null) continue;
    const name = match[1] ?? "";
    let value = (match[2] ?? "").trim();
    const quoted = QUOTED.exec(value);
    value = quoted !== null ? quoted[2] ?? "" : value.replace(COMMENT, "");
    const empty = value.trim() === "" || value === "null" && quoted === null;
    if (!keys.has(name)) keys.set(name, empty && !KEEP_EMPTY.has(name) ? null : value);
  }
  return keys;
}
function splitFrontmatter(text) {
  const lines = text.split("\n");
  if ((lines[0] ?? "").trimEnd() === "---") {
    for (let end = 1; end < lines.length; end += 1) {
      if ((lines[end] ?? "").trimEnd() === "---") {
        return {
          keys: parseKeys(lines.slice(1, end)),
          hasFrontmatter: true,
          body: lines.slice(end + 1).join("\n"),
          bodyLine: end + 1
        };
      }
    }
  }
  return { keys: /* @__PURE__ */ new Map(), hasFrontmatter: false, body: text, bodyLine: 0 };
}
var FENCE = /^\s*(?:(?:[-*+]|[0-9]+[.)])\s+)?(`{3,}(?=[^`]*$)|~{3,})/;
function commentStart(line, from) {
  let position = from;
  for (; ; ) {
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
function visibleLines(text) {
  const lines = [];
  let fence = null;
  let fenceAt = null;
  let rest = text;
  let offset = 0;
  let lineNumber = 1;
  let nextClose = 0;
  let nextOpen = 0;
  while (rest !== "") {
    const start = text.length - rest.length;
    for (let index = text.indexOf("\n", offset); index !== -1 && index < start; index = text.indexOf("\n", index + 1)) {
      lineNumber += 1;
    }
    offset = start;
    let line;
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
      const tail = line.slice(comment + 4);
      const inLine = tail.indexOf("-->");
      if (inLine !== -1) {
        if (!tail.slice(0, inLine).includes("<!--")) {
          line = line.slice(0, comment) + tail.slice(inLine + 3);
          comment = commentStart(line, comment);
        } else {
          comment = commentStart(line, comment + 4);
        }
        continue;
      }
      const restStart = text.length - rest.length;
      if (nextClose !== -1 && nextClose < restStart) nextClose = text.indexOf("-->", restStart);
      if (nextOpen !== -1 && nextOpen < restStart) nextOpen = text.indexOf("<!--", restStart);
      const closed = rest !== "" && nextClose !== -1;
      const opensFirst = tail.includes("<!--") || nextOpen !== -1 && nextOpen + 4 <= nextClose;
      if (closed && !opensFirst) {
        const afterStart = nextClose + 3;
        const lineEnd = text.indexOf("\n", afterStart);
        line = line.slice(0, comment) + text.slice(afterStart, lineEnd === -1 ? text.length : lineEnd);
        rest = lineEnd === -1 ? "" : text.slice(lineEnd + 1);
        comment = commentStart(line, comment);
      } else {
        comment = commentStart(line, comment + 4);
      }
    }
    lines.push(line);
  }
  return { lines, unclosedAt: fence === null ? null : fenceAt };
}
function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function section(lines, heading) {
  const result = [];
  let inside = false;
  for (const line of lines) {
    if (line.startsWith("## ")) inside = line.trimEnd() === heading;
    else if (inside) result.push(line);
  }
  return result;
}
var ID = "(?:FR-[0-9]{3}|US-[0-9]{2})";
var ID_EXACT = new RegExp(`^${ID}$`);
var ID_IN_TEXT = new RegExp(`(?<![\\p{L}\\p{N}-])${ID}(?![\\p{L}\\p{N}-])`, "gu");
function findIds(text) {
  return new Set(text.match(ID_IN_TEXT) ?? []);
}
function isDate(value) {
  const match = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(value ?? "");
  if (match === null) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  const leap = year % 4 === 0 && year % 100 !== 0 || year % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0;
  return day <= days;
}
var TABLE_DIVIDER = /^\s*\|?(?:\s*:?-+:?\s*\|)+(?:\s*:?-+:?)?\s*$/;
function tableCells(line) {
  let cells = line.trim().split(/(?<!\\)\|/).map((cell) => cell.trim());
  if (cells[0] === "") cells = cells.slice(1);
  if (cells.length > 0 && cells[cells.length - 1] === "") cells = cells.slice(0, -1);
  return cells;
}
function plainCell(cell) {
  const trimmed = stripChars(cell, "`*_ ");
  const link = /^\[([^\n]*)\]\([^)]*\)$/.exec(trimmed);
  return link === null ? trimmed : stripChars(link[1] ?? "", "`*_ ");
}
function stripChars(text, chars) {
  let start = 0;
  let end = text.length;
  while (start < end && chars.includes(text[start] ?? "")) start += 1;
  while (end > start && chars.includes(text[end - 1] ?? "")) end -= 1;
  return text.slice(start, end);
}
function firstTable(lines) {
  for (let start = 0; start + 1 < lines.length; start += 1) {
    const line = lines[start] ?? "";
    if (line.includes("|") && TABLE_DIVIDER.test(lines[start + 1] ?? "")) {
      const rows = [];
      for (const row of lines.slice(start + 2)) {
        if (!row.includes("|")) break;
        rows.push(tableCells(row));
      }
      return { names: tableCells(line).map(plainCell), rows };
    }
  }
  return null;
}

// cli/src/select.ts
import * as fs3 from "node:fs";
import * as path2 from "node:path";

// cli/src/checks/result.ts
function tsvLine(finding) {
  return `${finding.severity}	${finding.code}	${finding.file}	${finding.id ?? "-"}`;
}
var Findings = class {
  byKey = /* @__PURE__ */ new Map();
  check;
  codes;
  constructor(check, codes) {
    this.check = check;
    this.codes = codes;
  }
  add(severity, code, file, id, message, line) {
    const allowed = this.codes[code];
    if (allowed === void 0 || !allowed.split(" or ").includes(severity)) {
      throw new Error(`${code} can't have the severity ${severity}`);
    }
    const finding = { check: this.check, severity, code, file, id, message };
    if (line !== void 0) finding.line = line;
    const key = tsvLine(finding);
    if (!this.byKey.has(key)) this.byKey.set(key, finding);
  }
  hasError() {
    for (const finding of this.byKey.values()) if (finding.severity === "error") return true;
    return false;
  }
  sorted() {
    return [...this.byKey.entries()].sort(([a], [b]) => byteOrder(a, b)).map(([, finding]) => finding);
  }
};

// cli/src/select.ts
function realFolder(target) {
  try {
    const real = fs3.realpathSync.native(target);
    return fs3.statSync(real).isDirectory() ? real : void 0;
  } catch {
    return void 0;
  }
}
function hasEntry(target) {
  try {
    return fs3.lstatSync(target, { throwIfNoEntry: false }) !== void 0;
  } catch {
    return false;
  }
}
function shownPath(searchRoot, absolute) {
  if (!isSameOrInside(absolute, searchRoot)) return absolute;
  return path2.relative(searchRoot, absolute).split(path2.sep).join("/") || ".";
}
function nestedCheckout(searchRoot, root) {
  const parts = path2.relative(searchRoot, root).split(path2.sep).filter((part) => part !== "");
  for (let index = 1; index < parts.length; index += 1) {
    const folder = path2.join(searchRoot, ...parts.slice(0, index));
    if (hasEntry(path2.join(folder, ".git"))) return folder;
  }
  return void 0;
}
function changeFolders(root, changeId) {
  const bases = root.layout === "flat" ? [""] : root.apps.map((app) => `${app}/`);
  return bases.map((base) => `${base}changes/${changeId}/`).filter((folder) => isFile(path2.join(root.absolute, folder, "change.md")));
}
function isChangeId(value) {
  return value !== "" && value !== "." && value !== ".." && !/[/\\\0]/.test(value);
}
function rootProblem(root, warnings) {
  const marker = root.path === "." ? MARKER : `${root.path}/${MARKER}`;
  return warnings.find(
    (warning) => warning.code === "unreadable-folder" && warning.path === root.path || warning.code === "unreadable-marker" && warning.path === marker
  );
}
function selectRoots(cwd, dir, rootOption, changeId) {
  let searchRoot;
  const warnings = [];
  const candidates = [];
  if (rootOption !== void 0) {
    searchRoot = searchStart(cwd, dir);
    const absolute = rootOption === "" ? void 0 : realFolder(path2.resolve(cwd, rootOption));
    if (absolute === void 0 || !hasEntry(path2.join(absolute, MARKER))) {
      throw new CliError("bad-root", `--root '${rootOption}' is not a folder with a ${MARKER} marker`);
    }
    candidates.push({ root: rootAt(absolute, shownPath(searchRoot, absolute), warnings), absolute });
  } else {
    const discovery = discover(cwd, dir);
    searchRoot = discovery.searchRoot;
    warnings.push(...discovery.warnings);
    for (const root of discovery.roots) {
      const absolute = path2.join(searchRoot, root.path);
      const checkout = nestedCheckout(searchRoot, absolute);
      if (checkout === void 0) {
        candidates.push({ root, absolute });
      } else {
        warnings.push({
          code: "nested-checkout",
          path: root.path,
          message: `skipped: it is inside another git checkout (${shownPath(searchRoot, checkout)}); check it with --root`
        });
      }
    }
  }
  let selected = candidates;
  if (changeId !== null) {
    selected = isChangeId(changeId) ? candidates.filter(({ root, absolute }) => changeFolders({ absolute, layout: root.layout, apps: root.apps }, changeId).length > 0) : [];
    if (selected.length === 0) {
      throw new CliError("change-not-found", `no checked context root has a change '${changeId}' (changes/${changeId}/change.md)`);
    }
  }
  return { searchRoot, warnings, selected };
}

// cli/src/state.ts
import * as fs4 from "node:fs";
import * as path5 from "node:path";

// cli/src/checks/structure.ts
import * as path4 from "node:path";

// cli/src/checks/tracing.ts
import * as path3 from "node:path";
var TRACING_CODES = {
  "opt-in-invalid": "error",
  "id-duplicate": "error",
  "id-malformed": "error",
  "roadmap-gap": "error",
  "id-unknown": "error",
  "requirements-missing": "error",
  "project-invalid": "error",
  "waiver-malformed": "error",
  "waiver-unknown": "error",
  "waiver-duplicate": "error",
  "change-gap": "error or warning",
  "plan-gap": "error or warning",
  "priority-missing": "warning",
  "roadmap-outdated": "warning",
  "change-extra": "warning",
  "plan-extra": "warning",
  "code-block-unclosed": "warning",
  "folder-untraced": "info",
  "version-unsupported": "info",
  "project-untraced": "info",
  "project-no-roadmap": "info",
  "item-not-started": "info",
  "change-exempt": "info",
  "change-not-planned": "info",
  "change-no-behaviour": "info",
  "requirement-waived": "info",
  "requirement-checked": "info"
};
var FR_LINE = /^- (FR-[0-9]{3}): ([^\n]*)/;
var US_LINE = /^### (US-[0-9]{2}): /;
var LIKE_DEFINITION = /^\s*(?<marker>(?:[-*+]|[0-9]+[.)]|#+)\s+)?[`*_]*(?:\[[^\]]*\][`*_\s]*)*(?:\[[`*_]*)?(?<id>(?:FR|US)-[0-9][A-Za-z0-9]*)[`*_\]]*(?<colon>:)?/;
var PRIORITY = /Priority:(?![^\n]*Priority:) (?:([Mm]ust-have)|[Nn]ice-to-have)(?![\p{L}\p{N}_-])/u;
var LIST_ITEM = /^\s*(?:[-*+]|[0-9]+[.)])(?:\s|$)/;
var WAIVER = /^- (FR-[0-9]{3}|US-[0-9]{2}): (waived|checked) by (\S(?:[^\n]*?\S)?) on ([0-9]{4}-[0-9]{2}-[0-9]{2}): (\S[^\n]*)$/;
var Definitions = class {
  /** ID -> must-have, in document order. */
  mustHave = /* @__PURE__ */ new Map();
  duplicates = /* @__PURE__ */ new Set();
  malformed = /* @__PURE__ */ new Set();
  withoutPriority = /* @__PURE__ */ new Set();
  hasFr = false;
  constructor(lines, withStories) {
    const references = /* @__PURE__ */ new Set();
    for (const line of lines) {
      const fr = FR_LINE.exec(line);
      const us = withStories ? US_LINE.exec(line) : null;
      if (fr === null && us === null) {
        const like = LIKE_DEFINITION.exec(line);
        if (like !== null && (like.groups?.marker !== void 0 || like.groups?.colon !== void 0)) {
          (line.includes("Priority:") ? this.malformed : references).add(like.groups?.id ?? "");
        }
        continue;
      }
      const id = (fr ?? us)?.[1] ?? "";
      if (this.mustHave.has(id)) {
        this.duplicates.add(id);
        continue;
      }
      const priority = fr === null ? null : PRIORITY.exec(fr[2] ?? "");
      this.mustHave.set(id, us !== null || priority === null || priority[1] !== void 0);
      if (fr !== null) {
        this.hasFr = true;
        if (priority === null) this.withoutPriority.add(id);
      }
    }
    for (const id of references) if (!this.mustHave.has(id)) this.malformed.add(id);
  }
  severity(id) {
    return this.mustHave.get(id) === true ? "error" : "warning";
  }
};
function currentPrd(folder, shown) {
  if (!isDir(folder)) return null;
  let best = null;
  for (const name of listFolder(folder, shown)) {
    const match = /^prd-v([0-9]+)\.md$/.exec(name);
    if (match === null || !isFile(path3.join(folder, name))) continue;
    const version = BigInt(match[1] ?? "0");
    if (best === null || version > best.version || version === best.version && byteOrder(name, best.name) > 0) {
      best = { version, name };
    }
  }
  if (best !== null) return { file: path3.join(folder, best.name), version: best.version };
  const prd = path3.join(folder, "prd.md");
  return isFile(prd) ? { file: prd, version: 1n } : null;
}
function roadmapItems(lines) {
  const table = firstTable(section(lines, "## At a glance"));
  if (table === null) return [];
  const names = new Set(table.names);
  if (!["ID", "Change ID", "PRD refs", "Status"].every((name) => names.has(name))) return [];
  return table.rows.map((cells) => {
    const cell = (name) => {
      let value = "";
      table.names.forEach((columnName, index) => {
        if (columnName === name) value = cells[index] ?? "";
      });
      return value;
    };
    return {
      id: plainCell(cell("ID")),
      changeId: plainCell(cell("Change ID")),
      status: plainCell(cell("Status")),
      refs: findIds(cell("PRD refs"))
    };
  });
}
var Project = class {
  slug;
  prd;
  version;
  prdUnclosedAt;
  defs;
  traced;
  roadmap;
  hasRoadmap;
  prdVersion = null;
  items = [];
  roadmapUnclosedAt = null;
  constructor(folder, prd, shown) {
    this.slug = path3.basename(folder);
    this.prd = prd.file;
    this.version = prd.version;
    const document = splitFrontmatter(readText(prd.file, shown(prd.file)));
    const visible = visibleLines(document.body);
    this.prdUnclosedAt = bodyLine(document.bodyLine, visible.unclosedAt);
    this.defs = new Definitions(visible.lines, true);
    this.traced = this.defs.hasFr;
    this.roadmap = path3.join(folder, "roadmap.md");
    this.hasRoadmap = isFile(this.roadmap);
    if (this.hasRoadmap) {
      const roadmap = splitFrontmatter(readText(this.roadmap, shown(this.roadmap)));
      this.prdVersion = roadmap.keys.get("prd_version") ?? null;
      const lines = visibleLines(roadmap.body);
      this.roadmapUnclosedAt = bodyLine(roadmap.bodyLine, lines.unclosedAt);
      this.items = roadmapItems(lines.lines);
    }
  }
  hasChange(changeId) {
    return this.items.some((item) => item.changeId === changeId);
  }
};
function bodyLine(offset, line) {
  return line === null ? null : offset + line;
}
var Change = class {
  id;
  folder;
  file;
  keys;
  body;
  unclosedAt;
  slug;
  inRoadmaps;
  /** The project the change belongs to; null when that is not settled. */
  project;
  constructor(folder, projects, shown) {
    this.id = path3.basename(folder);
    this.folder = folder;
    this.file = path3.join(folder, "change.md");
    const document = splitFrontmatter(readText(this.file, shown(this.file)));
    this.keys = document.keys;
    this.body = document.body;
    this.unclosedAt = bodyLine(document.bodyLine, visibleLines(document.body).unclosedAt);
    this.slug = this.keys.get("project_slug") ?? null;
    this.inRoadmaps = [...projects.values()].filter((project) => project.hasChange(this.id));
    const named = this.slug === null ? void 0 : projects.get(this.slug);
    if (named !== void 0 && named.traced && !this.inRoadmaps.some((project) => project.traced)) {
      this.project = named;
    } else if (this.inRoadmaps.length === 1) {
      this.project = this.inRoadmaps[0] ?? null;
    } else if (this.inRoadmaps.length > 1) {
      this.project = this.inRoadmaps.find((project) => project.slug === this.slug) ?? null;
    } else {
      this.project = named ?? null;
    }
  }
  isUntraced() {
    const candidates = this.project !== null ? [this.project] : this.inRoadmaps;
    return candidates.length > 0 && !candidates.some((project) => project.traced);
  }
  hasValidProject(projects, fromPrd) {
    if (this.inRoadmaps.some((project) => project.traced)) {
      return this.inRoadmaps.some((project) => project.slug === this.slug);
    }
    return this.slug !== null ? projects.has(this.slug) : !fromPrd;
  }
};
var COUNT_NAMES = [
  "projects_traced",
  "projects_untraced",
  "roadmaps",
  "changes_checked",
  "changes_skipped",
  "changes_exempt",
  "plans"
];
var Check = class {
  findings = new Findings("tracing", TRACING_CODES);
  counts = Object.fromEntries(COUNT_NAMES.map((name) => [name, 0]));
  anythingChecked = false;
  since = "";
  folder;
  constructor(folder) {
    this.folder = folder;
  }
  /** A path relative to the context root, with `/` separators. */
  name = (file) => path3.relative(this.folder, file).split(path3.sep).join("/");
  report(severity, code, file, id, message, line) {
    this.findings.add(severity, code, this.name(file), id, message, line ?? void 0);
  }
  checkRoot(root) {
    const foundation = path3.join(root, "foundation");
    const loose = currentPrd(foundation, this.name(foundation));
    if (loose !== null) {
      this.report("info", "project-untraced", loose.file, null, "This PRD is directly in foundation/, so it belongs to no project and is not traced.");
    }
    const projects = /* @__PURE__ */ new Map();
    if (isDir(foundation)) {
      for (const name of listFolder(foundation, this.name(foundation))) {
        const folder = path3.join(foundation, name);
        const prd = currentPrd(folder, this.name(folder));
        if (prd !== null && name !== "archive") projects.set(name, new Project(folder, prd, this.name));
      }
    }
    const changes = [];
    const changesFolder = path3.join(root, "changes");
    if (isDir(changesFolder)) {
      for (const name of listFolder(changesFolder, this.name(changesFolder))) {
        const folder = path3.join(changesFolder, name);
        if (isFile(path3.join(folder, "change.md"))) changes.push(new Change(folder, projects, this.name));
      }
    }
    for (const project of projects.values()) this.checkProject(project, changes);
    for (const change of changes) this.checkChange(change, projects);
  }
  checkDefinitions(defs, file) {
    for (const id of defs.duplicates) {
      this.report("error", "id-duplicate", file, id, `${id} is defined more than once in this file; the first definition counts.`);
    }
    this.checkFormat(defs, file);
    for (const id of defs.withoutPriority) {
      this.report("warning", "priority-missing", file, id, `${id} has no valid priority, so it counts as a must-have.`);
    }
  }
  checkFormat(defs, file) {
    for (const id of defs.malformed) {
      this.report("error", "id-malformed", file, id, `A line looks like a definition of ${id} but doesn't have the exact format, so it defines nothing.`);
    }
  }
  unclosed(file, line) {
    if (line === null) return;
    this.report("warning", "code-block-unclosed", file, null, `The code block that starts on line ${line} is never closed, so the rest of the file is not read.`, line);
  }
  checkProject(project, changes) {
    this.unclosed(project.prd, project.prdUnclosedAt);
    if (!project.traced) {
      this.counts.projects_untraced = (this.counts.projects_untraced ?? 0) + 1;
      this.report("info", "project-untraced", project.prd, null, `Project ${project.slug} is not traced: its current PRD has no FR line.`);
      this.checkFormat(project.defs, project.prd);
      return;
    }
    this.counts.projects_traced = (this.counts.projects_traced ?? 0) + 1;
    this.anythingChecked = true;
    this.checkDefinitions(project.defs, project.prd);
    if (!project.hasRoadmap) {
      this.report("info", "project-no-roadmap", project.prd, null, `Project ${project.slug} has no roadmap.md yet, so roadmap coverage is not checked.`);
      return;
    }
    this.counts.roadmaps = (this.counts.roadmaps ?? 0) + 1;
    this.unclosed(project.roadmap, project.roadmapUnclosedAt);
    if (project.prdVersion !== project.version.toString()) {
      this.report(
        "warning",
        "roadmap-outdated",
        project.roadmap,
        null,
        `The roadmap's prd_version is ${project.prdVersion ?? "missing"}, but the current PRD is version ${project.version}.`
      );
    }
    const planned = /* @__PURE__ */ new Set();
    for (const item of project.items) {
      for (const id of item.refs) planned.add(id);
      if (item.status === "done") continue;
      for (const id of item.refs) {
        if (!project.defs.mustHave.has(id)) {
          this.report("error", "id-unknown", project.roadmap, id, `Roadmap item ${item.id} names ${id}, which the current PRD does not define.`);
        }
      }
      const started = changes.some(
        (change) => change.id === item.changeId && (change.project === project || change.project === null)
      );
      if (!started) {
        this.report("info", "item-not-started", project.roadmap, item.id, `Roadmap item ${item.id} has no active change yet.`);
      }
    }
    for (const [id, mustHave] of project.defs.mustHave) {
      if (mustHave && !planned.has(id)) {
        this.report("error", "roadmap-gap", project.roadmap, id, `Must-have ${id} is in no roadmap item.`);
      }
    }
  }
  checkChange(change, projects) {
    const { file, keys, project } = change;
    const form = keys.get("requirements") ?? null;
    if (change.isUntraced() && form !== "own") {
      this.counts.changes_skipped = (this.counts.changes_skipped ?? 0) + 1;
      return;
    }
    this.unclosed(file, change.unclosedAt);
    if (form === null) {
      const created = keys.get("created") ?? null;
      if (isDate(created) && created <= this.since) {
        this.counts.changes_exempt = (this.counts.changes_exempt ?? 0) + 1;
        this.report("info", "change-exempt", file, null, `Change ${change.id} has no requirements key and was created on or before the opt-in date.`);
      } else {
        this.counts.changes_checked = (this.counts.changes_checked ?? 0) + 1;
        this.report("error", "requirements-missing", file, null, `Change ${change.id} has no requirements key.`);
      }
      return;
    }
    this.counts.changes_checked = (this.counts.changes_checked ?? 0) + 1;
    let listed = /* @__PURE__ */ new Set();
    let own = null;
    let valid;
    if (form === "own") {
      own = new Definitions(section(visibleLines(change.body).lines, "## Requirements"), false);
      listed = new Set(own.mustHave.keys());
      valid = listed.size > 0;
    } else if (form === "none") {
      valid = (keys.get("requirements_reason") ?? null) !== null;
    } else {
      const list = /^\[([^\n]*)\]$/.exec(form);
      const entries = list === null ? [] : (list[1] ?? "").split(",").map((entry) => stripQuotes(entry.trim()));
      valid = entries.length > 0 && entries.every((entry) => ID_EXACT.test(entry));
      listed = new Set(entries);
    }
    if (!valid) {
      this.report("error", "requirements-missing", file, null, `The requirements value of change ${change.id} is not a valid form.`);
      return;
    }
    const fromPrd = form !== "own" && form !== "none";
    if (!change.hasValidProject(projects, fromPrd)) {
      this.report("error", "project-invalid", file, null, `project_slug of change ${change.id} is ${change.slug ?? "missing"}, which is not a valid project for it.`);
      return;
    }
    let defs = null;
    if (own !== null) {
      this.anythingChecked = true;
      this.checkDefinitions(own, file);
      defs = own;
    } else if (fromPrd) {
      if (project === null) throw new Error(`change ${change.id} has a list of IDs but no project`);
      defs = project.defs;
      for (const id of listed) {
        if (!defs.mustHave.has(id)) {
          this.report("error", "id-unknown", file, id, `Change ${change.id} lists ${id}, which the current PRD of ${project.slug} does not define.`);
        }
      }
    } else {
      this.report("info", "change-no-behaviour", file, null, `Change ${change.id} says it has no behaviour to trace: ${keys.get("requirements_reason") ?? ""}`);
    }
    if (project !== null && project.traced && change.inRoadmaps.includes(project)) {
      const refs = /* @__PURE__ */ new Set();
      for (const item of project.items) if (item.changeId === change.id) for (const id of item.refs) refs.add(id);
      const listedFromPrd = fromPrd ? listed : /* @__PURE__ */ new Set();
      for (const id of refs) {
        if (project.defs.mustHave.has(id) && !listedFromPrd.has(id)) {
          this.report(project.defs.severity(id), "change-gap", file, id, `The roadmap item of change ${change.id} has ${id}, which the change does not list.`);
        }
      }
      for (const id of listedFromPrd) {
        if (project.defs.mustHave.has(id) && !refs.has(id)) {
          this.report("warning", "change-extra", file, id, `Change ${change.id} lists ${id}, which its roadmap item does not have.`);
        }
      }
    }
    const waived = this.checkWaivers(change, listed);
    const plan = path3.join(change.folder, "plan.md");
    if (!isFile(plan)) {
      if (listed.size > 0) {
        this.report("info", "change-not-planned", file, null, `Change ${change.id} lists requirements but has no plan.md yet.`);
      }
      return;
    }
    this.counts.plans = (this.counts.plans ?? 0) + 1;
    const { covered, unclosedAt } = coveredIds(plan, this.name(plan));
    this.unclosed(plan, unclosedAt);
    for (const id of listed) {
      if (!covered.has(id) && defs !== null && defs.mustHave.has(id)) {
        const severity = waived.has(id) ? "warning" : defs.severity(id);
        const note = waived.has(id) ? " A person waived it in change.md." : "";
        this.report(severity, "plan-gap", plan, id, `No phase of the plan covers ${id}.${note}`);
      }
    }
    for (const id of covered) {
      if (!listed.has(id)) {
        this.report("warning", "plan-extra", plan, id, `A phase covers ${id}, which change ${change.id} does not list.`);
      }
    }
  }
  /**
   * The records under `## Waivers` in change.md, for a change at step 6. Reports each
   * malformed, unknown or duplicate record, and each valid one as info. Returns the IDs
   * with a valid `waived` record.
   */
  checkWaivers(change, listed) {
    const records = /* @__PURE__ */ new Map();
    for (const line of section(visibleLines(change.body).lines, "## Waivers")) {
      if (!LIST_ITEM.test(line)) continue;
      const record = WAIVER.exec(line);
      if (record === null || !isDate(record[4])) {
        const written = LIKE_DEFINITION.exec(line)?.groups?.id ?? null;
        this.report("error", "waiver-malformed", change.file, written, `A list item under ## Waivers is not a record in the format "- <ID>: waived|checked by <name> on <YYYY-MM-DD>: <reason>".`);
        continue;
      }
      const id = record[1] ?? "";
      if (!listed.has(id)) {
        this.report("error", "waiver-unknown", change.file, id, `A record under ## Waivers names ${id}, which change ${change.id} does not list.`);
        continue;
      }
      records.set(id, [...records.get(id) ?? [], record[2] ?? ""]);
    }
    const waived = /* @__PURE__ */ new Set();
    for (const [id, kinds] of records) {
      if (kinds.length > 1) {
        this.report("error", "waiver-duplicate", change.file, id, `${id} has ${kinds.length} records under ## Waivers, so none of them counts.`);
      } else if (kinds[0] === "waived") {
        waived.add(id);
        this.report("info", "requirement-waived", change.file, id, `A person waived ${id}.`);
      } else {
        this.report("info", "requirement-checked", change.file, id, `A person checked ${id} by hand.`);
      }
    }
    return waived;
  }
};
function stripQuotes(text) {
  return text.replace(/^["']+|["']+$/g, "");
}
function coveredIds(plan, shown) {
  const document = splitFrontmatter(readText(plan, shown));
  const visible = visibleLines(document.body);
  const covered = /* @__PURE__ */ new Set();
  let inPhaseHeader = false;
  for (const line of visible.lines) {
    if (/^###? /.test(line)) {
      inPhaseHeader = /^## Phase [0-9]+: /.test(line);
    } else if (inPhaseHeader && line.startsWith("**Covers**:")) {
      for (const id of findIds(line)) covered.add(id);
    }
  }
  return { covered, unclosedAt: bodyLine(document.bodyLine, visible.unclosedAt) };
}
function checkTracing(root) {
  const check = new Check(root.absolute);
  const marker = path3.join(root.absolute, MARKER);
  const keys = parseKeys(readText(marker, MARKER).split("\n"));
  const value = keys.get("tracing") ?? null;
  const since = keys.get("tracing_since") ?? null;
  let version = null;
  if (value === null) {
    check.report("info", "folder-untraced", marker, null, "This folder has not opted in to requirement tracing.");
  } else if (!/^0*[1-9][0-9]*$/.test(value)) {
    check.report("error", "opt-in-invalid", marker, null, `tracing is ${JSON.stringify(value)}, which is not a format version.`);
  } else if (value.replace(/^0+/, "") !== "1") {
    version = Number(value.replace(/^0+/, ""));
    check.report("info", "version-unsupported", marker, null, `This folder uses tracing format version ${value.replace(/^0+/, "")}, which this version of specbound does not know.`);
  } else if (!isDate(since)) {
    version = 1;
    check.report("error", "opt-in-invalid", marker, null, `tracing_since is ${since === null ? "missing" : JSON.stringify(since)}, which is not a valid YYYY-MM-DD date.`);
  } else {
    version = 1;
    check.since = since;
    const contextRoots = root.layout === "flat" ? [root.absolute] : root.apps.map((app) => path3.join(root.absolute, app));
    for (const contextRoot of contextRoots) check.checkRoot(contextRoot);
  }
  const result = check.findings.hasError() ? "fail" : check.anythingChecked ? "pass" : "not-checked";
  return {
    result,
    findings: check.findings.sorted(),
    counts: check.counts,
    version,
    since: version === 1 && isDate(since) ? since : null
  };
}

// cli/src/plan.ts
var PHASE_HEADING = /^## Phase ([0-9]+): (.*)$/;
var PROGRESS_PHASE = /^### Phase ([0-9]+): (.*)$/;
var CHECKBOX = /^\s*[-*+] \[.\]/u;
var NUMBER_AS_WRITTEN = /^\s*[-*+] \[.\] ([0-9]+)\.([0-9]+)(?![0-9])/u;
var STEP = /^- \[([ x])\] ([0-9]+)\.([0-9]+) (\S[^\n]*)$/;
function number(digits) {
  return digits.replace(/^0+(?=[0-9])/, "");
}
function readPlan(lines) {
  const plan = { phases: [], progressCount: 0, progressPhases: [], malformed: [], steps: [] };
  let phase = null;
  let inPhaseHeader = false;
  let inProgress = false;
  let progressPhase = null;
  let kind = "automated";
  const seen = /* @__PURE__ */ new Set();
  for (const line of lines) {
    if (line.trimEnd() === "## Progress") {
      plan.progressCount += 1;
      inProgress = plan.progressCount === 1;
      phase = null;
      inPhaseHeader = false;
      progressPhase = null;
      kind = "automated";
      continue;
    }
    if (line.startsWith("## ")) {
      inProgress = false;
      const heading = plan.progressCount === 0 ? PHASE_HEADING.exec(line.trimEnd()) : null;
      phase = heading === null ? null : { number: number(heading[1] ?? ""), name: heading[2] ?? "", dependsOn: [], hasCheckbox: false };
      if (phase !== null) plan.phases.push(phase);
      inPhaseHeader = phase !== null;
      continue;
    }
    if (inProgress) {
      if (line.startsWith("### ")) {
        const heading = PROGRESS_PHASE.exec(line.trimEnd());
        progressPhase = heading === null ? null : number(heading[1] ?? "");
        if (heading !== null) plan.progressPhases.push({ number: progressPhase ?? "", name: heading[2] ?? "" });
        kind = "automated";
        continue;
      }
      if (line.startsWith("#### ")) {
        kind = line.trimEnd() === "#### Manual" ? "manual" : "automated";
        continue;
      }
      if (!CHECKBOX.test(line)) continue;
      const written = NUMBER_AS_WRITTEN.exec(line);
      const id = written === null ? null : `${written[1] ?? ""}.${written[2] ?? ""}`;
      const step = STEP.exec(line);
      if (step === null || progressPhase === null || number(step[2] ?? "") !== progressPhase) {
        plan.malformed.push(id);
        continue;
      }
      const key = `${number(step[2] ?? "")}.${number(step[3] ?? "")}`;
      if (seen.has(key)) {
        plan.malformed.push(id);
        continue;
      }
      seen.add(key);
      plan.steps.push({ phase: progressPhase, id: key, title: (step[4] ?? "").trimEnd(), done: step[1] === "x", kind });
      continue;
    }
    if (phase === null) continue;
    if (line.startsWith("### ")) inPhaseHeader = false;
    if (inPhaseHeader && line.startsWith("**Depends on**:")) {
      for (const match of line.matchAll(/Phase ([0-9]+)/g)) phase.dependsOn.push(number(match[1] ?? ""));
    }
    if (CHECKBOX.test(line)) phase.hasCheckbox = true;
  }
  return plan;
}

// cli/src/checks/structure.ts
var STRUCTURE_CODES = {
  // change.md
  "change-id-invalid": "error",
  "status-invalid": "error",
  "created-invalid": "error",
  "status-archived-active": "error",
  "field-missing": "warning",
  "date-invalid": "warning",
  "app-mismatch": "warning",
  "verification-incomplete": "warning",
  "progress-drift": "warning",
  // plan.md
  "plan-no-phases": "error",
  "phase-duplicate": "error",
  "depends-invalid": "error",
  "progress-missing": "error",
  "progress-mismatch": "error",
  "step-malformed": "error",
  "progress-name-differs": "warning",
  "checkbox-outside-progress": "warning",
  // roadmap.md
  "roadmap-table-missing": "error",
  "item-duplicate": "error",
  "prerequisite-unknown": "error",
  "prerequisite-cycle": "error",
  "item-id-invalid": "warning",
  "item-status-invalid": "warning",
  // roadmap.md and the PRD
  "frontmatter-invalid": "warning",
  "section-order": "warning",
  // the PRD
  "prd-version-mismatch": "warning",
  // .sdd.yml
  "marker-layout-invalid": "warning",
  "marker-audience": "warning",
  "marker-key-unknown": "warning"
};
var MARKER_KEYS = /* @__PURE__ */ new Set(["layout", "tracing", "tracing_since", "audience"]);
var ITEM_ID = /^[FS]-[0-9]{2}$/;
var PREREQUISITE = /(?<![\p{L}\p{N}-])[FS]-[0-9]{2}(?![\p{L}\p{N}-])/gu;
var ITEM_STATUSES = /* @__PURE__ */ new Set(["proposed", "ready", "blocked", "planning", "in-progress", "done"]);
var WHOLE_NUMBER = /^0*[1-9][0-9]*$/;
var oneOf = (...values) => (value) => values.includes(value);
var wholeNumber = (value) => WHOLE_NUMBER.test(value);
var ROADMAP_KEYS = [
  { key: "project" },
  { key: "version", valid: wholeNumber },
  { key: "status", valid: oneOf("draft", "active", "locked", "archived") },
  { key: "created", valid: isDate },
  { key: "updated", valid: isDate },
  { key: "prd_version", valid: wholeNumber },
  { key: "main_goal", valid: oneOf("market-feedback", "quality", "low-complexity", "speed", "learn", "other") },
  { key: "top_blocker", valid: oneOf("skills", "capacity", "time", "decisions", "external", "motivation", "none") }
];
var PRD_KEYS = [
  { key: "project" },
  { key: "version" },
  { key: "status", valid: oneOf("draft", "reviewed", "locked") },
  { key: "created", valid: isDate },
  { key: "context_type", valid: oneOf("greenfield", "brownfield") },
  { key: "delivery_mode", valid: oneOf("mvp", "product-feature"), optional: true }
];
var ROADMAP_SECTIONS = [
  "Vision recap",
  "North star",
  "At a glance",
  "Baseline",
  "Foundations",
  "Slices",
  "Backlog Handoff",
  "Open Roadmap Questions",
  "Parked",
  "Done"
];
var PRD_SECTIONS = {
  greenfield: [
    "Vision & Problem Statement",
    "User & Persona",
    "Success Criteria",
    "User Stories",
    "Functional Requirements",
    "Non-Functional Requirements",
    "Business Logic",
    "Access Control",
    "Non-Goals",
    "Open Questions"
  ],
  brownfield: [
    "Current System Overview",
    "Problem Statement & Motivation",
    "User & Persona",
    "Success Criteria",
    "User Stories",
    "Scope of Change",
    "Constraints & Compatibility",
    "Business Logic Changes",
    "Access Control Changes",
    "Non-Goals",
    "Open Questions"
  ]
};
var STATUSES = /* @__PURE__ */ new Set([
  "new",
  "preparing",
  "planned",
  "plan_reviewed",
  "implementing",
  "implemented",
  "impl_reviewed",
  "archived"
]);
var CHANGE_ID = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
var UTC_TIME = /^([0-9]{4}-[0-9]{2}-[0-9]{2})T([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]Z$/;
var VERIFIED_SOURCE = /^(?:review:\S.*|factory-log:run-[0-9]+)$/;
var VERDICTS = /* @__PURE__ */ new Set(["APPROVED", "NEEDS ATTENTION", "REJECTED", "SKIPPED (trivial)", "SKIPPED (declined)"]);
var FINGERPRINT = /^sha256:[0-9a-fA-F]{64}$/;
function onCycles(edges) {
  const onCycle = /* @__PURE__ */ new Set();
  const index = /* @__PURE__ */ new Map();
  const low = /* @__PURE__ */ new Map();
  const stack = [];
  const onStack = /* @__PURE__ */ new Set();
  let next = 0;
  const visit = (node) => {
    index.set(node, next);
    low.set(node, next);
    next += 1;
    stack.push(node);
    onStack.add(node);
    for (const target of edges.get(node) ?? []) {
      if (!index.has(target)) {
        visit(target);
        low.set(node, Math.min(low.get(node) ?? 0, low.get(target) ?? 0));
      } else if (onStack.has(target)) {
        low.set(node, Math.min(low.get(node) ?? 0, index.get(target) ?? 0));
      }
    }
    if (low.get(node) !== index.get(node)) return;
    const component = [];
    for (; ; ) {
      const member = stack.pop() ?? node;
      onStack.delete(member);
      component.push(member);
      if (member === node) break;
    }
    if (component.length > 1 || edges.get(node)?.has(node) === true) for (const member of component) onCycle.add(member);
  };
  for (const node of edges.keys()) if (!index.has(node)) visit(node);
  return onCycle;
}
var Check2 = class {
  findings = new Findings("structure", STRUCTURE_CODES);
  folder;
  constructor(folder) {
    this.folder = folder;
  }
  /** A path relative to the context root, with `/` separators. */
  name = (file) => path4.relative(this.folder, file).split(path4.sep).join("/");
  report(severity, code, file, id, message) {
    this.findings.add(severity, code, this.name(file), id, message);
  }
  checkMarker(file) {
    const keys = parseKeys(readText(file, MARKER).split("\n"));
    const layout = keys.get("layout") ?? null;
    if (layout !== null && layout !== "flat") {
      this.report("warning", "marker-layout-invalid", file, null, `layout is ${JSON.stringify(layout)}; the only layout is flat.`);
    }
    if (keys.has("audience")) {
      this.report("warning", "marker-audience", file, null, "audience belongs in the gitignored .sdd.local.yml, not in .sdd.yml.");
    }
    for (const key of keys.keys()) {
      if (!MARKER_KEYS.has(key)) this.report("warning", "marker-key-unknown", file, key, `${key} is not a .sdd.yml key.`);
    }
  }
  /** One app's CONTEXT_ROOT, or the flat root; `app` is the app's folder name, or null. */
  checkContextRoot(contextRoot, app) {
    const foundation = path4.join(contextRoot, "foundation");
    if (isDir(foundation)) {
      for (const name of listFolder(foundation, this.name(foundation))) {
        const folder = path4.join(foundation, name);
        if (name === "archive" || !isDir(folder)) continue;
        const prd = currentPrd(folder, this.name(folder));
        if (prd !== null) this.checkPrd(prd.file, prd.version);
        const roadmap = path4.join(folder, "roadmap.md");
        if (isFile(roadmap)) this.checkRoadmap(roadmap);
      }
    }
    const changes = path4.join(contextRoot, "changes");
    if (!isDir(changes)) return;
    for (const name of listFolder(changes, this.name(changes))) {
      const folder = path4.join(changes, name);
      if (isFile(path4.join(folder, "change.md"))) this.checkChange(folder, app);
    }
  }
  checkKeys(file, keys, rules) {
    for (const rule of rules) {
      const value = keys.get(rule.key) ?? null;
      if (value === null) {
        if (rule.optional !== true) this.report("warning", "frontmatter-invalid", file, rule.key, `${rule.key} is missing from the frontmatter.`);
      } else if (rule.valid !== void 0 && !rule.valid(value)) {
        this.report("warning", "frontmatter-invalid", file, rule.key, `${rule.key} ${JSON.stringify(value)} is not one of its values.`);
      }
    }
  }
  checkSections(file, lines, required) {
    const position = /* @__PURE__ */ new Map();
    lines.forEach((line, index) => {
      if (!line.startsWith("## ")) return;
      const heading = line.slice(3).trim();
      if (!position.has(heading)) position.set(heading, index);
    });
    required.forEach((heading, order) => {
      const at = position.get(heading);
      if (at === void 0) {
        this.report("warning", "section-order", file, heading, `The section ## ${heading} is missing.`);
        return;
      }
      const before = required.slice(order + 1).find((later) => (position.get(later) ?? Infinity) < at);
      if (before !== void 0) {
        this.report("warning", "section-order", file, heading, `The section ## ${heading} comes after ## ${before}, which must follow it.`);
      }
    });
  }
  checkPrd(file, fileVersion) {
    const document = splitFrontmatter(readText(file, this.name(file)));
    const { keys } = document;
    this.checkKeys(file, keys, PRD_KEYS);
    const version = keys.get("version") ?? null;
    if (version !== null && !(WHOLE_NUMBER.test(version) && BigInt(version) === fileVersion)) {
      this.report("warning", "prd-version-mismatch", file, null, `version is ${JSON.stringify(version)}, but the file name says ${fileVersion}.`);
    }
    const sections = PRD_SECTIONS[keys.get("context_type") ?? ""];
    if (sections !== void 0) this.checkSections(file, visibleLines(document.body).lines, sections);
  }
  checkRoadmap(file) {
    const document = splitFrontmatter(readText(file, this.name(file)));
    this.checkKeys(file, document.keys, ROADMAP_KEYS);
    const lines = visibleLines(document.body).lines;
    this.checkSections(file, lines, ROADMAP_SECTIONS);
    const table = firstTable(section(lines, "## At a glance"));
    const columns = ["ID", "Change ID", "Prerequisites", "Status"];
    if (table === null || !columns.every((name) => table.names.includes(name))) {
      const missing = table === null ? "no table under ## At a glance" : `no ${columns.filter((name) => !table.names.includes(name)).join(", ")} column`;
      this.report("error", "roadmap-table-missing", file, null, `The roadmap has ${missing}, so skills can't read its items.`);
      return;
    }
    const cell = (cells, name) => cells[table.names.lastIndexOf(name)] ?? "";
    const edges = /* @__PURE__ */ new Map();
    const seen = /* @__PURE__ */ new Set();
    const rows = table.rows.map((cells) => ({
      id: plainCell(cell(cells, "ID")),
      status: plainCell(cell(cells, "Status")),
      prerequisites: cell(cells, "Prerequisites").match(PREREQUISITE) ?? []
    }));
    for (const row of rows) {
      const id = row.id === "" ? null : row.id;
      if (id !== null && seen.has(id)) this.report("error", "item-duplicate", file, id, `Two rows have the ID ${id}.`);
      if (id !== null) seen.add(id);
      if (id === null || !ITEM_ID.test(id)) {
        this.report("warning", "item-id-invalid", file, id, id === null ? "A row has no ID." : `${id} is not F-NN or S-NN.`);
      }
      if (!ITEM_STATUSES.has(row.status)) {
        this.report("warning", "item-status-invalid", file, id, `${id ?? "A row"} has the status ${JSON.stringify(row.status)}, which is not an item status.`);
      }
    }
    for (const row of rows) {
      if (row.id === "") continue;
      const targets = edges.get(row.id) ?? /* @__PURE__ */ new Set();
      edges.set(row.id, targets);
      for (const prerequisite of row.prerequisites) {
        if (seen.has(prerequisite)) {
          targets.add(prerequisite);
        } else {
          this.report("error", "prerequisite-unknown", file, prerequisite, `${row.id} needs ${prerequisite}, which is not an item of this roadmap.`);
        }
      }
    }
    for (const id of onCycles(edges)) {
      this.report("error", "prerequisite-cycle", file, id, `${id} is on a prerequisite cycle, so it can never start.`);
    }
  }
  checkChange(folder, app) {
    const id = path4.basename(folder);
    const file = path4.join(folder, "change.md");
    const keys = splitFrontmatter(readText(file, this.name(file))).keys;
    const value = (key) => {
      const found = keys.get(key) ?? null;
      return found === null || found.trim() === "" ? null : found;
    };
    const changeId = value("change_id");
    if (changeId === null) {
      this.report("error", "change-id-invalid", file, null, "change_id is missing.");
    } else if (!CHANGE_ID.test(changeId)) {
      this.report("error", "change-id-invalid", file, null, `change_id ${JSON.stringify(changeId)} is not kebab-case.`);
    } else if (changeId !== id) {
      this.report("error", "change-id-invalid", file, null, `change_id is ${changeId}, but the folder is ${id}.`);
    }
    const status = value("status");
    if (status === "archived") {
      this.report("error", "status-archived-active", file, null, "status is archived, but the folder is still in changes/. /sdd-archive stops on it.");
    } else if (status === null || !STATUSES.has(status)) {
      this.report("error", "status-invalid", file, null, status === null ? "status is missing." : `status ${JSON.stringify(status)} is not a change status.`);
    }
    const created = value("created");
    if (!isDate(created)) {
      this.report("error", "created-invalid", file, null, created === null ? "created is missing." : `created ${JSON.stringify(created)} is not a valid YYYY-MM-DD date.`);
    }
    for (const key of ["title", "updated", "archived_at"]) {
      if (value(key) === null) this.report("warning", "field-missing", file, key, `${key} is missing.`);
    }
    for (const key of ["updated", "verified_at"]) {
      const date = value(key);
      if (date !== null && !isDate(date)) {
        this.report("warning", "date-invalid", file, key, `${key} ${JSON.stringify(date)} is not a valid YYYY-MM-DD date.`);
      }
    }
    const archivedAt = value("archived_at");
    if (archivedAt !== null && archivedAt !== "null" && !isUtcTime(archivedAt)) {
      this.report("warning", "date-invalid", file, "archived_at", `archived_at ${JSON.stringify(archivedAt)} is neither null nor a UTC time such as 2026-12-14T10:00:00Z.`);
    }
    const appKey = value("app");
    if (app === null && appKey !== null) {
      this.report("warning", "app-mismatch", file, null, `app is ${appKey}, but this is a flat folder, which has no apps.`);
    } else if (app !== null && appKey !== app) {
      this.report("warning", "app-mismatch", file, null, appKey === null ? `app is missing; the change is in the app folder ${app}.` : `app is ${appKey}, but the change is in the app folder ${app}.`);
    }
    if (status === "impl_reviewed" && !isVerified(keys)) {
      this.report("warning", "verification-incomplete", file, null, "status is impl_reviewed, but the four verified_* fields are not all there in their formats, so the review counts as stale.");
    }
    const planFile = path4.join(folder, "plan.md");
    if (isFile(planFile)) this.checkPlan(planFile, status, file);
  }
  checkPlan(file, status, changeFile) {
    const document = splitFrontmatter(readText(file, this.name(file)));
    const plan = readPlan(visibleLines(document.body).lines);
    if (plan.phases.length === 0) {
      this.report("error", "plan-no-phases", file, null, "The plan has no `## Phase N: <name>` heading.");
    }
    const numbers = plan.phases.map((phase) => phase.number);
    const known = new Set(numbers);
    for (const phaseNumber of known) {
      if (numbers.filter((other) => other === phaseNumber).length > 1) {
        this.report("error", "phase-duplicate", file, `Phase ${phaseNumber}`, `Phase ${phaseNumber} is used for more than one phase.`);
      }
    }
    const edges = /* @__PURE__ */ new Map();
    for (const phaseNumber of known) edges.set(phaseNumber, /* @__PURE__ */ new Set());
    for (const phase of plan.phases) {
      const missing = [...new Set(phase.dependsOn.filter((target) => !known.has(target)))];
      if (missing.length > 0) {
        const names = missing.map((target) => `Phase ${target}`).join(", ");
        this.report("error", "depends-invalid", file, `Phase ${phase.number}`, `Phase ${phase.number} depends on ${names}, which this plan does not have.`);
      }
      for (const target of phase.dependsOn) if (known.has(target)) edges.get(phase.number)?.add(target);
    }
    for (const phaseNumber of onCycles(edges)) {
      this.report("error", "depends-invalid", file, `Phase ${phaseNumber}`, `Phase ${phaseNumber} is on a dependency cycle.`);
    }
    for (const phase of plan.phases) {
      if (phase.hasCheckbox) {
        this.report("warning", "checkbox-outside-progress", file, `Phase ${phase.number}`, `Phase ${phase.number} has a checkbox line; checkboxes belong only in ## Progress.`);
      }
    }
    if (plan.progressCount !== 1) {
      this.report("error", "progress-missing", file, null, plan.progressCount === 0 ? "The plan has no ## Progress section." : `The plan has ${plan.progressCount} ## Progress sections.`);
      return;
    }
    const progressNumbers = plan.progressPhases.map((phase) => phase.number);
    if (progressNumbers.join(",") !== numbers.join(",")) {
      const shown = (list) => list.length === 0 ? "none" : list.join(", ");
      this.report("error", "progress-mismatch", file, null, `Progress has the phases ${shown(progressNumbers)}, but the plan has ${shown(numbers)}.`);
    } else {
      plan.progressPhases.forEach((progressPhase, position) => {
        const phase = plan.phases[position];
        if (phase !== void 0 && progressPhase.name.trimEnd() !== phase.name.trimEnd()) {
          this.report("warning", "progress-name-differs", file, `Phase ${phase.number}`, `Progress calls Phase ${phase.number} "${progressPhase.name.trimEnd()}", but the plan calls it "${phase.name.trimEnd()}".`);
        }
      });
    }
    for (const id of plan.malformed) {
      this.report("error", "step-malformed", file, id, `A checkbox line in Progress${id === null ? "" : ` (${id})`} is not a step \`- [ ] N.M <title>\` under its own phase, or repeats a step's number.`);
    }
    const done = plan.steps.filter((step) => step.done).length;
    if (plan.steps.length === 0) return;
    if (status === "implementing" && done === 0) {
      this.report("warning", "progress-drift", changeFile, null, "status is implementing, but no step of the plan's Progress is done.");
    } else if (status === "implementing" && done === plan.steps.length) {
      this.report("warning", "progress-drift", changeFile, null, "status is implementing, but every step of the plan's Progress is done; it should be implemented.");
    } else if (status === "planned" && done > 0) {
      this.report("warning", "progress-drift", changeFile, null, "status is planned, but a step of the plan's Progress is done; it should be implementing.");
    }
  }
};
function isUtcTime(value) {
  const match = UTC_TIME.exec(value);
  return match !== null && isDate(match[1]);
}
function isVerified(keys) {
  const source = keys.get("verified_source") ?? null;
  const verdict = keys.get("verified_verdict") ?? null;
  const fingerprint = keys.get("verified_fingerprint") ?? null;
  return source !== null && VERIFIED_SOURCE.test(source) && verdict !== null && VERDICTS.has(verdict) && fingerprint !== null && FINGERPRINT.test(fingerprint) && isDate(keys.get("verified_at"));
}
function checkStructure(root) {
  const check = new Check2(root.absolute);
  check.checkMarker(path4.join(root.absolute, MARKER));
  if (root.layout === "flat") {
    check.checkContextRoot(root.absolute, null);
  } else {
    for (const app of root.apps) check.checkContextRoot(path4.join(root.absolute, app), app);
  }
  return { result: check.findings.hasError() ? "fail" : "pass", findings: check.findings.sorted(), counts: {} };
}

// cli/src/state.ts
var REASONS = {
  "automated-pending": "an Automated step is pending",
  "status-not-reviewed": "status is not impl_reviewed",
  "field-missing": "a verified_* field is missing",
  "field-invalid": "a verified_* field has an invalid value",
  "source-missing": "the record verified_source names does not exist",
  "verdict-mismatch": "the record's verdict differs from verified_verdict"
};
var NOTES = {
  "status-missing": "status is missing or not a change status",
  "archived-in-changes": "status is archived, but the folder is still in changes/",
  "status-ahead": "status claims more than the files show",
  "status-behind": "the files show more than status says"
};
var BEFORE_PLAN = /* @__PURE__ */ new Set(["new", "preparing"]);
var PLANNED = /* @__PURE__ */ new Set(["planned", "plan_reviewed"]);
var FINISHED = /* @__PURE__ */ new Set(["implemented", "impl_reviewed"]);
var POSITIVE = /* @__PURE__ */ new Set(["APPROVED", "SKIPPED (trivial)", "SKIPPED (declined)"]);
var VERDICT_LINE = /^- \*\*Verdict\*\*: (.*)$/;
var RUN_HEADING = /^## Run ([0-9]+) — /;
var VERIFICATION_LINE = "- **Verification**:";
var PENDING_DECISION = "- **Decision**: PENDING";
function exists(target) {
  try {
    return fs4.statSync(target, { throwIfNoEntry: false }) !== void 0;
  } catch {
    return false;
  }
}
function roadmapLinks(contextRoot, shown, skipped) {
  const links = /* @__PURE__ */ new Map();
  const foundation = path5.join(contextRoot, "foundation");
  if (!isDir(foundation)) return links;
  for (const slug of listFolder(foundation, shown(foundation))) {
    const roadmap = path5.join(foundation, slug, "roadmap.md");
    if (slug === "archive" || !isDir(path5.join(foundation, slug)) || !isFile(roadmap)) continue;
    let text;
    try {
      text = readText(roadmap, shown(roadmap));
    } catch (error) {
      if (!(error instanceof Unreadable)) throw error;
      skipped(error);
      continue;
    }
    const lines = visibleLines(splitFrontmatter(text).body).lines;
    const table = firstTable(section(lines, "## At a glance"));
    if (table === null || !table.names.includes("ID") || !table.names.includes("Change ID")) continue;
    const cell = (cells, name) => plainCell(cells[table.names.lastIndexOf(name)] ?? "");
    for (const cells of table.rows) {
      const changeId = cell(cells, "Change ID");
      const id = cell(cells, "ID");
      if (changeId === "" || id === "") continue;
      links.set(changeId, [...links.get(changeId) ?? [], { project: slug, id }]);
    }
  }
  return links;
}
function reviewRecord(file, shown) {
  const lines = visibleLines(splitFrontmatter(readText(file, shown)).body).lines;
  let verdict = null;
  for (const line of lines) {
    const match = VERDICT_LINE.exec(line.trimEnd());
    if (match !== null) {
      verdict = (match[1] ?? "").trim();
      break;
    }
  }
  const pendingDecisions = lines.filter((line) => line.trim() === PENDING_DECISION).length;
  return { kind: "review", verdict: verdict !== null && VERDICTS.has(verdict) ? verdict : null, pendingDecisions };
}
function factoryVerdict(value) {
  const rest = value.replace(/^(?:impl-review|reviewer): /, "");
  for (const verdict of VERDICTS) {
    if (rest === verdict || rest.startsWith(`${verdict} (`)) return verdict;
  }
  return null;
}
function factoryRecord(file, shown, run2) {
  const lines = visibleLines(splitFrontmatter(readText(file, shown)).body).lines;
  let inRun = false;
  let found = false;
  for (const line of lines) {
    if (line.startsWith("## ")) {
      if (found) break;
      const heading = RUN_HEADING.exec(line);
      inRun = heading !== null && BigInt(heading[1] ?? "0") === run2;
      if (inRun) found = true;
      continue;
    }
    if (inRun && line.startsWith(VERIFICATION_LINE)) {
      return { kind: "factory-log", verdict: factoryVerdict(line.slice(VERIFICATION_LINE.length).trim()), pendingDecisions: 0 };
    }
  }
  return null;
}
function changeState(input) {
  const shown = (file) => path5.relative(input.root, file).split(path5.sep).join("/");
  const id = path5.basename(input.folder);
  const base = {
    id,
    path: shown(input.folder),
    state: "unreadable",
    reason: null,
    status: null,
    progress: null,
    next_step: null,
    roadmap_items: input.roadmap.get(id) ?? [],
    verification: null,
    notes: [],
    next: ""
  };
  try {
    return derive(input, base, shown);
  } catch (error) {
    if (!(error instanceof Unreadable)) throw error;
    return { ...base, state: "unreadable", reason: error.message, next: `Fix ${error.file}` };
  }
}
function derive(input, base, shown) {
  const { folder } = input;
  const changeFile = path5.join(folder, "change.md");
  const keys = splitFrontmatter(readText(changeFile, shown(changeFile))).keys;
  const value = (key) => {
    const found = keys.get(key) ?? null;
    return found === null || found.trim() === "" ? null : found;
  };
  const status = value("status");
  const planFile = path5.join(folder, "plan.md");
  const hasPlan = exists(planFile);
  let plan = null;
  if (hasPlan) {
    const read = readPlan(visibleLines(splitFrontmatter(readText(planFile, shown(planFile))).body).lines);
    if (read.progressCount === 1 && read.malformed.length === 0 && read.steps.length > 0) plan = read;
  }
  const steps = plan?.steps ?? [];
  const automated = steps.filter((step) => step.kind === "automated");
  const manual = steps.filter((step) => step.kind === "manual");
  const firstPendingAutomated = automated.find((step) => !step.done);
  const firstPendingManual = manual.find((step) => !step.done);
  const anyDone = steps.some((step) => step.done);
  const verification = verify(input, value, status, plan === null || firstPendingAutomated !== void 0, shown);
  let state;
  let next;
  const implement = (step) => `/sdd-implement ${base.id} phase ${step.phase}`;
  if (!hasPlan) {
    state = "unplanned";
    next = `/sdd-plan ${base.id}`;
  } else if (plan === null) {
    state = "plan-invalid";
    next = `specbound validate --change ${base.id}`;
  } else if (firstPendingAutomated !== void 0) {
    state = anyDone ? "in-progress" : "ready";
    next = implement(firstPendingAutomated);
  } else if (verification.current !== null) {
    state = verification.current ? "verified" : "needs-triage";
    next = state === "verified" ? `/sdd-mr ${base.id}` : `/sdd-impl-review ${base.id}`;
  } else if (firstPendingManual !== void 0) {
    state = "manual-pending";
    next = implement(firstPendingManual);
  } else {
    state = "needs-verification";
    next = `/sdd-impl-review ${base.id}`;
  }
  const notes = [];
  if (status === null || !STATUSES.has(status)) {
    notes.push("status-missing");
  } else if (status === "archived") {
    notes.push("archived-in-changes");
  } else {
    const progressRead = plan !== null;
    const ahead = !hasPlan && !BEFORE_PLAN.has(status) || progressRead && firstPendingAutomated !== void 0 && FINISHED.has(status);
    const behind = progressRead && (BEFORE_PLAN.has(status) || anyDone && PLANNED.has(status) || firstPendingAutomated === void 0 && (PLANNED.has(status) || status === "implementing"));
    if (ahead) notes.push("status-ahead");
    if (behind) notes.push("status-behind");
  }
  const count = (list) => ({ done: list.filter((step) => step.done).length, total: list.length });
  const nextStep = firstPendingAutomated ?? firstPendingManual;
  return {
    ...base,
    state,
    status,
    progress: plan === null ? null : { automated: count(automated), manual: count(manual) },
    next_step: nextStep === void 0 ? null : `${nextStep.id} ${nextStep.title}`,
    verification: verification.result,
    notes,
    next
  };
}
function verify(input, value, status, automatedPending, shown) {
  const source = value("verified_source");
  const verdict = value("verified_verdict");
  const fingerprint = value("verified_fingerprint");
  const at = value("verified_at");
  const result = { result: "absent", verdict, source, fingerprint: "not-checked", reasons: [] };
  if (source === null && verdict === null && fingerprint === null && at === null) return { result, current: null };
  const reasons = [];
  if (automatedPending) reasons.push("automated-pending");
  if (status !== "impl_reviewed") reasons.push("status-not-reviewed");
  if (source === null || verdict === null || fingerprint === null || at === null) reasons.push("field-missing");
  const sourceValid = source !== null && VERIFIED_SOURCE.test(source);
  const verdictValid = verdict !== null && VERDICTS.has(verdict);
  if (source !== null && !sourceValid || verdict !== null && !verdictValid || fingerprint !== null && !FINGERPRINT.test(fingerprint) || at !== null && !isDate(at)) {
    reasons.push("field-invalid");
  }
  let record = null;
  if (sourceValid) {
    record = selectRecord(input, source, shown);
    if (record === null) reasons.push("source-missing");
    else if (verdictValid && record.verdict !== verdict) reasons.push("verdict-mismatch");
  }
  result.reasons = reasons;
  if (reasons.length > 0 || record === null) {
    result.result = "stale";
    return { result, current: null };
  }
  result.result = "current";
  const positive = POSITIVE.has(verdict ?? "") || verdict === "NEEDS ATTENTION" && record.kind === "review" && record.pendingDecisions === 0;
  return { result, current: positive };
}
function fileInside(base, file) {
  if (!isFile(file)) return false;
  try {
    const relative7 = path5.relative(fs4.realpathSync(base), fs4.realpathSync(file));
    return relative7 !== "" && relative7 !== ".." && !relative7.startsWith(`..${path5.sep}`) && !path5.isAbsolute(relative7);
  } catch {
    return false;
  }
}
function selectRecord(input, source, shown) {
  if (source.startsWith("review:")) {
    const relative7 = source.slice("review:".length).trim();
    if (path5.isAbsolute(relative7)) return null;
    for (const base of [input.repoRoot, input.folder]) {
      const candidate = path5.resolve(base, relative7);
      if (fileInside(base, candidate)) return reviewRecord(candidate, shownPath2(input, candidate, shown));
    }
    return null;
  }
  const run2 = BigInt(source.slice("factory-log:run-".length));
  const log = path5.join(input.folder, "factory-log.md");
  return fileInside(input.folder, log) ? factoryRecord(log, shown(log), run2) : null;
}
function shownPath2(input, file, shown) {
  const relative7 = path5.relative(input.root, file);
  return relative7.startsWith("..") || path5.isAbsolute(relative7) ? file : shown(file);
}
function changesOf(contextRoot, shown) {
  const changes = path5.join(contextRoot, "changes");
  if (!isDir(changes)) return [];
  return listFolder(changes, shown(changes)).map((name) => path5.join(changes, name)).filter((folder) => isFile(path5.join(folder, "change.md"))).sort(byteOrder);
}

// cli/src/commands/status.ts
var NOTE = "States are read from the documents. The code's fingerprint is not checked: /sdd-impl-review or /sdd-run rebuild it before they rely on a verified change.";
function readRoot(root, absolute, repoRoot, changeId, problem, warnings) {
  const report = { path: root.path, layout: root.layout, apps: root.apps, changes: [] };
  if (problem !== void 0) {
    report.error = { code: problem.code, message: `${problem.path}: ${problem.message}` };
    return report;
  }
  const shown = (file) => path6.relative(absolute, file).split(path6.sep).join("/");
  const contextRoots = root.layout === "flat" ? [absolute] : root.apps.map((app) => path6.join(absolute, app));
  try {
    for (const contextRoot of contextRoots) {
      const roadmap = roadmapLinks(contextRoot, shown, (error) => {
        warnings.push({ code: "unreadable-file", path: root.path, message: `${error.message}; its roadmap items are not linked` });
      });
      for (const folder of changesOf(contextRoot, shown)) {
        if (changeId !== null && path6.basename(folder) !== changeId) continue;
        report.changes.push(changeState({ root: absolute, folder, repoRoot, roadmap }));
      }
    }
  } catch (error) {
    if (!(error instanceof Unreadable)) throw error;
    report.changes = [];
    report.error = { code: "unreadable-file", message: error.message };
  }
  return report;
}
function progressText(change) {
  return change.progress === null ? "-" : `${change.progress.automated.done}/${change.progress.automated.total}`;
}
function rootText(report) {
  const lines = [`${printable(report.path)}  ${report.layout}${report.apps.length > 0 ? ` (apps: ${report.apps.map(printable).join(", ")})` : ""}`];
  if (report.error !== void 0) {
    lines.push(`  could not read: ${printable(report.error.message)}`);
    return lines;
  }
  if (report.changes.length === 0) {
    lines.push("  no active changes");
    return lines;
  }
  const name = (change) => printable(change.path.replace(/(^|\/)changes\//, "$1"));
  const nameWidth = Math.max(...report.changes.map((change) => name(change).length));
  const stateWidth = Math.max(...report.changes.map((change) => change.state.length));
  const progressWidth = Math.max(...report.changes.map((change) => progressText(change).length));
  for (const change of report.changes) {
    lines.push(`  ${name(change).padEnd(nameWidth)}  ${change.state.padEnd(stateWidth)}  ${progressText(change).padEnd(progressWidth)}  ${printable(change.next)}`);
    if (change.reason !== null) lines.push(`    ${printable(change.reason)}`);
    if (change.next_step !== null) lines.push(`    next step: ${printable(change.next_step)}`);
    if (change.verification?.result === "stale") {
      lines.push(`    verification: stale (${change.verification.reasons.map((reason) => `${reason}: ${REASONS[reason] ?? ""}`).join("; ")})`);
    }
    for (const note of change.notes) lines.push(`    note: ${note}: ${NOTES[note] ?? ""}`);
  }
  return lines;
}
var statusCommand = {
  name: "status",
  summary: "Show the state of each active change and the command to run next (read-only)",
  usage: [
    "specbound status [--root <path>] [--change <id>] [--dir <path>] [--json]",
    "",
    "Reads every context root that `specbound roots` finds, or only the one --root names.",
    "A root inside a nested git checkout (such as a worktree) is skipped unless --root names it.",
    "--change <id> shows only that change.",
    "A review: path in verified_source resolves against the repository you run from (or --dir), also with --root.",
    "States: unreadable, unplanned, plan-invalid, ready, in-progress, needs-triage, verified,",
    "manual-pending, needs-verification (skills/sdd-run/references/change-state.md).",
    "The text columns are: change, state, Automated steps done/total, next command.",
    "Exit codes: 0 it ran, 2 it did not run (a bad --root, an unknown --change, or a root that can't be read)."
  ],
  options: { root: { type: "string" }, change: { type: "string" }, dir: { type: "string" } },
  run({ values, json, cwd }) {
    const dir = typeof values.dir === "string" ? values.dir : void 0;
    const rootOption = typeof values.root === "string" ? values.root : void 0;
    const changeId = typeof values.change === "string" ? values.change : null;
    const { searchRoot, warnings, selected } = selectRoots(cwd, dir, rootOption, changeId);
    const reports = selected.map(({ root, absolute }) => readRoot(root, absolute, searchRoot, changeId, rootProblem(root, warnings), warnings));
    const exit = reports.some((report) => report.error !== void 0) ? EXIT_NOT_RUN : EXIT_OK;
    if (json) {
      printJson({ schema_version: SCHEMA_VERSION, command: "status", search_root: searchRoot, change: changeId, roots: reports, warnings, note: NOTE });
      return exit;
    }
    if (reports.length === 0) {
      printText(`No context roots found under ${printable(searchRoot)}. Run /sdd-init to create one.`);
    } else {
      const lines = [];
      for (const report of reports) lines.push(...rootText(report), "");
      lines.push(NOTE);
      printText(lines.join("\n"));
    }
    for (const warning of warnings) printWarning(printable(`${warning.path}: ${warning.message}`));
    return exit;
  }
};

// cli/src/commands/validate.ts
var NOTE2 = "A pass means no gaps were found in the documents. It never means that the code is built.";
var CHECKS = ["tracing", "structure"];
var SEVERITY_ORDER = ["error", "warning", "info"];
function checkRoot(root, absolute, changeId, warnings) {
  const resolved = { absolute, layout: root.layout, apps: root.apps };
  const report = {
    path: root.path,
    layout: root.layout,
    apps: root.apps,
    result: "error",
    tracing: { result: "error", version: null, since: null },
    structure: { result: "error" },
    checked: {},
    findings: []
  };
  const problem = rootProblem(root, warnings);
  if (problem !== void 0) {
    report.error = { code: problem.code, message: `${problem.path}: ${problem.message}` };
    return report;
  }
  let tracing;
  let structure;
  try {
    tracing = checkTracing(resolved);
    structure = checkStructure(resolved);
  } catch (error) {
    if (!(error instanceof Unreadable)) throw error;
    report.error = { code: "unreadable-file", message: error.message };
    return report;
  }
  let keep = (_finding) => true;
  if (changeId !== null) {
    const folders = changeFolders(resolved, changeId);
    keep = (finding) => finding.file === MARKER || folders.some((folder) => finding.file.startsWith(folder));
  }
  const tracingFindings = tracing.findings.filter(keep);
  const structureFindings = structure.findings.filter(keep);
  const hasError = (findings) => findings.some((finding) => finding.severity === "error");
  const tracingResult = hasError(tracingFindings) ? "fail" : tracing.result === "not-checked" ? "not-checked" : "pass";
  const structureResult = hasError(structureFindings) ? "fail" : "pass";
  report.tracing = { result: tracingResult, version: tracing.version, since: tracing.since };
  report.structure = { result: structureResult };
  report.checked = tracing.counts;
  report.findings = [...tracingFindings, ...structureFindings];
  report.result = combine([tracingResult, structureResult]);
  return report;
}
function combine(results) {
  for (const result of ["error", "fail", "pass"]) if (results.includes(result)) return result;
  return "not-checked";
}
function overall(reports) {
  return combine(reports.map((report) => report.result));
}
function plural(count, one, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}
function tracingText(report) {
  const { result, version, since } = report.tracing;
  if (result === "error") return "tracing: not run";
  const codes = new Set(report.findings.map((finding) => finding.code));
  if (codes.has("folder-untraced")) return `tracing: ${result} (not opted in)`;
  if (codes.has("version-unsupported")) return `tracing: ${result} (format v${version ?? "?"} is newer than this specbound)`;
  if (since !== null) return `tracing: ${result} (v${version ?? 1} since ${since})`;
  return `tracing: ${result}`;
}
function structureText(report) {
  return report.structure.result === "error" ? "structure: not run" : `structure: ${report.structure.result}`;
}
function rootText2(report) {
  const lines = [`${printable(report.path)}  ${report.layout}${report.apps.length > 0 ? ` (apps: ${report.apps.map(printable).join(", ")})` : ""}  ${tracingText(report)}  ${structureText(report)}`];
  if (report.error !== void 0) {
    lines.push(`  could not check: ${printable(report.error.message)}`);
    return lines;
  }
  const counts = report.checked;
  if (report.tracing.since !== null) {
    const count = (name) => counts[name] ?? 0;
    lines.push(
      `  read: ${plural(count("projects_traced"), "traced project")}, ${count("projects_untraced")} untraced, ${plural(count("roadmaps"), "roadmap")}, ${plural(count("changes_checked"), "change")} checked, ${count("changes_skipped")} skipped, ${count("changes_exempt")} exempt, ${plural(count("plans"), "plan")}`
    );
  }
  if (report.findings.length === 0) {
    lines.push("  no findings");
    return lines;
  }
  const severityWidth = Math.max(...report.findings.map((finding) => finding.severity.length));
  const codeWidth = Math.max(...report.findings.map((finding) => finding.code.length));
  const idWidth = Math.max(...report.findings.map((finding) => printable(finding.id ?? "").length));
  const files = [...new Set(report.findings.map((finding) => finding.file))].sort(byteOrder);
  const rank = (finding) => SEVERITY_ORDER.indexOf(finding.severity);
  for (const file of files) {
    lines.push(`  ${printable(file)}`);
    const inFile = report.findings.filter((entry) => entry.file === file);
    for (const finding of inFile.sort((a, b) => rank(a) - rank(b))) {
      const parts = [finding.severity.padEnd(severityWidth), finding.code.padEnd(codeWidth), printable(finding.id ?? "").padEnd(idWidth)];
      lines.push(`    ${parts.join("  ")}  ${printable(finding.message)}`.trimEnd());
    }
  }
  return lines;
}
var validateCommand = {
  name: "validate",
  summary: "Check context/ folders: requirement tracing gaps, stale IDs and file structure (read-only)",
  usage: [
    "specbound validate [--root <path>] [--change <id>] [--dir <path>] [--json]",
    "",
    "Checks every context root that `specbound roots` finds, or only the one --root names.",
    "A root inside a nested git checkout (such as a worktree) is skipped unless --root names it.",
    "--change <id> shows only the findings on that change's files and sets the exit code from them.",
    "Exit codes: 0 no errors, 1 at least one error, 2 a root could not be checked."
  ],
  options: { root: { type: "string" }, change: { type: "string" }, dir: { type: "string" } },
  run({ values, json, cwd }) {
    const dir = typeof values.dir === "string" ? values.dir : void 0;
    const rootOption = typeof values.root === "string" ? values.root : void 0;
    const changeId = typeof values.change === "string" ? values.change : null;
    const { searchRoot, warnings, selected } = selectRoots(cwd, dir, rootOption, changeId);
    const reports = selected.map(({ root, absolute }) => checkRoot(root, absolute, changeId, warnings));
    const result = overall(reports);
    const exit = result === "error" ? EXIT_NOT_RUN : result === "fail" ? EXIT_PROBLEMS : EXIT_OK;
    if (json) {
      printJson({
        schema_version: SCHEMA_VERSION,
        command: "validate",
        search_root: searchRoot,
        checks: CHECKS,
        change: changeId,
        result,
        roots: reports,
        warnings,
        note: NOTE2
      });
      return exit;
    }
    if (reports.length === 0) {
      printText(`No context roots found under ${printable(searchRoot)}. Run /sdd-init to create one.`);
    } else {
      const lines = [];
      if (changeId !== null) lines.push(`Findings for change ${printable(changeId)} only.`, "");
      for (const report of reports) lines.push(...rootText2(report), "");
      lines.push(NOTE2);
      printText(lines.join("\n"));
    }
    for (const warning of warnings) printWarning(printable(`${warning.path}: ${warning.message}`));
    return exit;
  }
};

// cli/src/version.ts
var VERSION = true ? "0.14.0" : "0.0.0-source";

// cli/src/main.ts
var MIN_NODE_MAJOR = 22;
var COMMANDS = [rootsCommand, statusCommand, validateCommand];
var GLOBAL_OPTIONS = {
  json: { type: "boolean" },
  help: { type: "boolean", short: "h" },
  version: { type: "boolean" }
};
var COMMAND_OPTIONS = {
  json: GLOBAL_OPTIONS.json,
  help: GLOBAL_OPTIONS.help
};
function nodeMajor() {
  return Number.parseInt(process.versions.node.split(".")[0] ?? "0", 10);
}
function helpText() {
  const width = Math.max(0, ...COMMANDS.map((command) => command.name.length));
  const commands = COMMANDS.length === 0 ? ["  (none yet)"] : COMMANDS.map((command) => `  ${command.name.padEnd(width)}  ${command.summary}`);
  return [
    `specbound ${VERSION} — command-line tool for the Specbound skill family`,
    "",
    "Usage:",
    "  specbound <command> [options]",
    "  specbound --version [--json]",
    "  specbound --help",
    "",
    "Commands:",
    ...commands,
    "",
    "Options:",
    "  --json      Print exactly one JSON document on stdout",
    "  --version   Print the version",
    "  -h, --help  Show help (also: specbound <command> --help)",
    "",
    "Exit codes: 0 ok, 1 a check found problems, 2 did not run (usage or environment error).",
    "Works offline. Sends nothing anywhere."
  ].join("\n");
}
function commandHelpText(command) {
  return [`specbound ${command.name} — ${command.summary}`, "", "Usage:", ...command.usage.map((line) => `  ${line}`)].join(
    "\n"
  );
}
function usageError(error) {
  const code = error.code;
  const full = error instanceof Error ? error.message : String(error);
  const message = (full.split("\n")[0] ?? full).replace(/\.$/, "");
  const quoted = /'([^']+)'/.exec(message)?.[1];
  const hint = "Run 'specbound --help' for usage.";
  if (code === "ERR_PARSE_ARGS_UNKNOWN_OPTION") {
    return new CliError("unknown-option", `unknown option '${quoted ?? "?"}'. ${hint}`);
  }
  if (code === "ERR_PARSE_ARGS_UNEXPECTED_POSITIONAL") {
    return new CliError("unexpected-argument", `unexpected argument '${quoted ?? "?"}'. ${hint}`);
  }
  if (code === "ERR_PARSE_ARGS_INVALID_OPTION_VALUE") {
    return new CliError("invalid-option-value", `${message}. ${hint}`);
  }
  return new CliError("usage", `${message}. ${hint}`);
}
var COMMAND_ONLY_OPTIONS = new Set(
  COMMANDS.flatMap((command) => Object.keys(command.options).map((name) => `--${name}`))
);
var VALUE_OPTIONS = new Set(
  COMMANDS.flatMap(
    (command) => Object.entries(command.options).filter(([, option]) => option.type === "string").flatMap(([name, option]) => [`--${name}`, ...option.short === void 0 ? [] : [`-${option.short}`]])
  )
);
function findCommand(argv) {
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index] ?? "";
    if (!arg.startsWith("-")) return index;
    if (VALUE_OPTIONS.has(arg)) index += 1;
  }
  return -1;
}
function main(argv) {
  const wantsJson = argv.includes("--json");
  if (nodeMajor() < MIN_NODE_MAJOR) {
    return reportError(
      wantsJson,
      null,
      new CliError(
        "node-too-old",
        `specbound needs Node.js ${MIN_NODE_MAJOR} or later (found ${process.versions.node})`
      )
    );
  }
  const commandIndex = findCommand(argv);
  const named = commandIndex === -1 ? void 0 : argv[commandIndex];
  const command = named === void 0 ? void 0 : COMMANDS.find((candidate) => candidate.name === named);
  if (named !== void 0 && command === void 0) {
    return reportError(
      wantsJson,
      null,
      new CliError("unknown-command", `unknown command '${named}'. Run 'specbound --help' for usage.`)
    );
  }
  if (command === void 0) {
    const orphan = argv.find((arg) => COMMAND_ONLY_OPTIONS.has(arg.split("=")[0] ?? ""));
    if (orphan !== void 0) {
      const name = orphan.split("=")[0] ?? orphan;
      const owner = COMMANDS.find((entry) => Object.keys(entry.options).some((key) => `--${key}` === name));
      return reportError(
        wantsJson,
        null,
        new CliError("usage", `'${name}' needs a command, as in 'specbound ${owner?.name ?? "<command>"} ${name} …'. Run 'specbound --help' for usage.`)
      );
    }
  }
  const options = command === void 0 ? GLOBAL_OPTIONS : { ...COMMAND_OPTIONS, ...command.options };
  let values;
  try {
    values = util.parseArgs({
      args: command === void 0 ? argv : argv.filter((_, index) => index !== commandIndex),
      options,
      strict: true,
      allowPositionals: false
    }).values;
  } catch (error) {
    return reportError(wantsJson, command?.name ?? null, usageError(error));
  }
  const json = values.json === true;
  if (command === void 0) {
    if (values.version === true) {
      if (json) printJson({ schema_version: SCHEMA_VERSION, version: VERSION });
      else printText(VERSION);
      return EXIT_OK;
    }
    if (json) {
      printJson({
        schema_version: SCHEMA_VERSION,
        command: null,
        version: VERSION,
        usage: helpText(),
        commands: COMMANDS.map((entry) => ({ name: entry.name, summary: entry.summary, usage: entry.usage }))
      });
    } else {
      printText(helpText());
    }
    return EXIT_OK;
  }
  if (values.help === true) {
    if (json) {
      printJson({ schema_version: SCHEMA_VERSION, command: command.name, usage: command.usage });
    } else {
      printText(commandHelpText(command));
    }
    return EXIT_OK;
  }
  let cwd;
  try {
    cwd = process.cwd();
  } catch {
    return reportError(json, command.name, new CliError("unreadable-start", "the current folder no longer exists"));
  }
  try {
    return command.run({ values, json, cwd });
  } catch (error) {
    if (error instanceof CliError) return reportError(json, command.name, error);
    const message = error instanceof Error ? error.message : String(error);
    return reportError(json, command.name, new CliError("internal-error", `internal error: ${message}`));
  }
}
function run(argv) {
  try {
    return main(argv);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return reportError(argv.includes("--json"), null, new CliError("internal-error", `internal error: ${message}`));
  }
}
guardOutput();
process.exitCode = run(process.argv.slice(2));
export {
  main
};
