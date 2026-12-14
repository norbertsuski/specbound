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
function readLayout(root, relative4, warnings) {
  const marker = path.join(root, MARKER);
  const markerPath = relative4 === "." ? MARKER : `${relative4}/${MARKER}`;
  let text = "";
  let problem;
  const info = stat(marker);
  if (info === void 0 || !info.isFile()) {
    problem = info === void 0 ? "cannot read the marker" : "the marker is not a regular file";
  } else {
    try {
      text = fs.readFileSync(marker, "utf8");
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
function readApps(root, relative4, warnings) {
  let entries;
  try {
    entries = fs.readdirSync(root, { withFileTypes: true });
  } catch (error) {
    warnings.push({ code: "unreadable-folder", path: relative4, message: `cannot list apps (${errorText(error)})` });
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
function rootAt(folder, relative4, warnings) {
  const layout = readLayout(folder, relative4, warnings);
  return { path: relative4, layout, apps: layout === "legacy" ? readApps(folder, relative4, warnings) : [], nearest: false };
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
    const relative4 = path.relative(searchRoot, folder).split(path.sep).join("/") || ".";
    let entries;
    try {
      entries = fs.readdirSync(folder, { withFileTypes: true });
    } catch (error) {
      warnings.push({ code: "unreadable-folder", path: relative4, message: `skipped (${errorText(error)})` });
      continue;
    }
    for (const entry of entries) {
      if (entry.name === MARKER && !entry.isDirectory()) roots.push(rootAt(folder, relative4, warnings));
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

// cli/src/commands/validate.ts
import * as fs4 from "node:fs";
import * as path3 from "node:path";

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

// cli/src/checks/tracing.ts
import * as fs3 from "node:fs";
import * as path2 from "node:path";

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
function errorCode(error) {
  const code = error.code;
  return typeof code === "string" ? code : error instanceof Error ? error.message : String(error);
}
function partition(text, sep4) {
  const at = text.indexOf(sep4);
  return at === -1 ? [text, false, ""] : [text.slice(0, at), true, text.slice(at + sep4.length)];
}
var KEEP_EMPTY = /* @__PURE__ */ new Set(["tracing", "requirements"]);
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
      const [inside, closed, after] = partition(`${line.slice(comment + 4)}
${rest}`, "-->");
      if (closed && !inside.includes("<!--")) {
        [line, , rest] = partition(line.slice(0, comment) + after, "\n");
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

// cli/src/checks/tracing.ts
var TRACING_CODES = {
  "opt-in-invalid": "error",
  "id-duplicate": "error",
  "id-malformed": "error",
  "roadmap-gap": "error",
  "id-unknown": "error",
  "requirements-missing": "error",
  "project-invalid": "error",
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
  "change-no-behaviour": "info"
};
var MARKER2 = ".sdd.yml";
var FR_LINE = /^- (FR-[0-9]{3}): ([^\n]*)/;
var US_LINE = /^### (US-[0-9]{2}): /;
var LIKE_DEFINITION = /^\s*(?<marker>(?:[-*+]|[0-9]+[.)]|#+)\s+)?[`*_]*(?:\[[^\]]*\][`*_\s]*)*(?:\[[`*_]*)?(?<id>(?:FR|US)-[0-9][A-Za-z0-9]*)[`*_\]]*(?<colon>:)?/;
var PRIORITY = /Priority:(?![^\n]*Priority:) (?:([Mm]ust-have)|[Nn]ice-to-have)(?![\p{L}\p{N}_-])/u;
function statOf(target) {
  try {
    return fs3.statSync(target, { throwIfNoEntry: false });
  } catch {
    return void 0;
  }
}
var isDir = (target) => statOf(target)?.isDirectory() === true;
var isFile = (target) => statOf(target)?.isFile() === true;
function list(folder, shown) {
  try {
    return fs3.readdirSync(folder).sort(byteOrder);
  } catch (error) {
    const code = error.code;
    throw new Unreadable(shown, `cannot be listed (${typeof code === "string" ? code : "error"})`);
  }
}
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
  for (const name of list(folder, shown)) {
    const match = /^prd-v([0-9]+)\.md$/.exec(name);
    if (match === null || !isFile(path2.join(folder, name))) continue;
    const version = BigInt(match[1] ?? "0");
    if (best === null || version > best.version || version === best.version && byteOrder(name, best.name) > 0) {
      best = { version, name };
    }
  }
  if (best !== null) return { file: path2.join(folder, best.name), version: best.version };
  const prd = path2.join(folder, "prd.md");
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
    this.slug = path2.basename(folder);
    this.prd = prd.file;
    this.version = prd.version;
    const document = splitFrontmatter(readText(prd.file, shown(prd.file)));
    const visible = visibleLines(document.body);
    this.prdUnclosedAt = bodyLine(document.bodyLine, visible.unclosedAt);
    this.defs = new Definitions(visible.lines, true);
    this.traced = this.defs.hasFr;
    this.roadmap = path2.join(folder, "roadmap.md");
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
    this.id = path2.basename(folder);
    this.folder = folder;
    this.file = path2.join(folder, "change.md");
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
  name = (file) => path2.relative(this.folder, file).split(path2.sep).join("/");
  report(severity, code, file, id, message, line) {
    this.findings.add(severity, code, this.name(file), id, message, line ?? void 0);
  }
  checkRoot(root) {
    const foundation = path2.join(root, "foundation");
    const loose = currentPrd(foundation, this.name(foundation));
    if (loose !== null) {
      this.report("info", "project-untraced", loose.file, null, "This PRD is directly in foundation/, so it belongs to no project and is not traced.");
    }
    const projects = /* @__PURE__ */ new Map();
    if (isDir(foundation)) {
      for (const name of list(foundation, this.name(foundation))) {
        const folder = path2.join(foundation, name);
        const prd = currentPrd(folder, this.name(folder));
        if (prd !== null && name !== "archive") projects.set(name, new Project(folder, prd, this.name));
      }
    }
    const changes = [];
    const changesFolder = path2.join(root, "changes");
    if (isDir(changesFolder)) {
      for (const name of list(changesFolder, this.name(changesFolder))) {
        const folder = path2.join(changesFolder, name);
        if (isFile(path2.join(folder, "change.md"))) changes.push(new Change(folder, projects, this.name));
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
      const list2 = /^\[([^\n]*)\]$/.exec(form);
      const entries = list2 === null ? [] : (list2[1] ?? "").split(",").map((entry) => stripQuotes(entry.trim()));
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
    const plan = path2.join(change.folder, "plan.md");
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
        this.report(defs.severity(id), "plan-gap", plan, id, `No phase of the plan covers ${id}.`);
      }
    }
    for (const id of covered) {
      if (!listed.has(id)) {
        this.report("warning", "plan-extra", plan, id, `A phase covers ${id}, which change ${change.id} does not list.`);
      }
    }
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
  const marker = path2.join(root.absolute, MARKER2);
  const keys = parseKeys(readText(marker, MARKER2).split("\n"));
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
    const contextRoots = root.layout === "flat" ? [root.absolute] : root.apps.map((app) => path2.join(root.absolute, app));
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

// cli/src/commands/validate.ts
var NOTE = "A pass means no gaps were found in the documents. It never means that the code is built.";
var CHECKS = ["tracing"];
var SEVERITY_ORDER = ["error", "warning", "info"];
var MARKER3 = ".sdd.yml";
function realFolder(target) {
  try {
    const real = fs4.realpathSync.native(target);
    return fs4.statSync(real).isDirectory() ? real : void 0;
  } catch {
    return void 0;
  }
}
function hasEntry(target) {
  try {
    return fs4.lstatSync(target, { throwIfNoEntry: false }) !== void 0;
  } catch {
    return false;
  }
}
function isFile2(target) {
  try {
    return fs4.statSync(target, { throwIfNoEntry: false })?.isFile() === true;
  } catch {
    return false;
  }
}
function shownPath(searchRoot, absolute) {
  if (!isSameOrInside(absolute, searchRoot)) return absolute;
  return path3.relative(searchRoot, absolute).split(path3.sep).join("/") || ".";
}
function nestedCheckout(searchRoot, root) {
  const parts = path3.relative(searchRoot, root).split(path3.sep).filter((part) => part !== "");
  for (let index = 1; index < parts.length; index += 1) {
    const folder = path3.join(searchRoot, ...parts.slice(0, index));
    if (hasEntry(path3.join(folder, ".git"))) return folder;
  }
  return void 0;
}
function changeFolders(root, changeId) {
  const bases = root.layout === "flat" ? [""] : root.apps.map((app) => `${app}/`);
  return bases.map((base) => `${base}changes/${changeId}/`).filter((folder) => isFile2(path3.join(root.absolute, folder, "change.md")));
}
function isChangeId(value) {
  return value !== "" && value !== "." && value !== ".." && !/[/\\\0]/.test(value);
}
function checkRoot(root, absolute, changeId) {
  const resolved = { absolute, layout: root.layout, apps: root.apps };
  const report = {
    path: root.path,
    layout: root.layout,
    apps: root.apps,
    result: "error",
    tracing: { result: "error", version: null, since: null },
    checked: {},
    findings: []
  };
  let tracing;
  try {
    tracing = checkTracing(resolved);
  } catch (error) {
    if (!(error instanceof Unreadable)) throw error;
    report.error = { code: "unreadable-file", message: error.message };
    return report;
  }
  let findings = tracing.findings;
  let result = tracing.result;
  if (changeId !== null) {
    const folders = changeFolders(resolved, changeId);
    findings = findings.filter((finding) => finding.file === MARKER3 || folders.some((folder) => finding.file.startsWith(folder)));
    result = findings.some((finding) => finding.severity === "error") ? "fail" : tracing.result === "not-checked" ? "not-checked" : "pass";
  }
  report.tracing = { result, version: tracing.version, since: tracing.since };
  report.checked = tracing.counts;
  report.findings = findings;
  report.result = result;
  return report;
}
function overall(reports) {
  if (reports.some((report) => report.result === "error")) return "error";
  if (reports.some((report) => report.result === "fail")) return "fail";
  if (reports.some((report) => report.result === "pass")) return "pass";
  return "not-checked";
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
function rootText(report) {
  const lines = [`${printable(report.path)}  ${report.layout}${report.apps.length > 0 ? ` (apps: ${report.apps.map(printable).join(", ")})` : ""}  ${tracingText(report)}`];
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
  const idWidth = Math.max(...report.findings.map((finding) => (finding.id ?? "").length));
  const files = [...new Set(report.findings.map((finding) => finding.file))].sort(byteOrder);
  const rank = (finding) => SEVERITY_ORDER.indexOf(finding.severity);
  for (const file of files) {
    lines.push(`  ${printable(file)}`);
    const inFile = report.findings.filter((entry) => entry.file === file);
    for (const finding of inFile.sort((a, b) => rank(a) - rank(b))) {
      const parts = [finding.severity.padEnd(severityWidth), finding.code.padEnd(codeWidth), (finding.id ?? "").padEnd(idWidth)];
      lines.push(`    ${parts.join("  ")}  ${printable(finding.message)}`.trimEnd());
    }
  }
  return lines;
}
var validateCommand = {
  name: "validate",
  summary: "Check context/ folders: requirement tracing gaps and stale IDs (read-only)",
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
    let searchRoot;
    const warnings = [];
    const candidates = [];
    if (rootOption !== void 0) {
      searchRoot = searchStart(cwd, dir);
      const absolute = rootOption === "" ? void 0 : realFolder(path3.resolve(cwd, rootOption));
      if (absolute === void 0 || !hasEntry(path3.join(absolute, MARKER3))) {
        throw new CliError("bad-root", `--root '${rootOption}' is not a folder with a ${MARKER3} marker`);
      }
      candidates.push({ root: rootAt(absolute, shownPath(searchRoot, absolute), warnings), absolute });
    } else {
      const discovery = discover(cwd, dir);
      searchRoot = discovery.searchRoot;
      warnings.push(...discovery.warnings);
      for (const root of discovery.roots) {
        const absolute = path3.join(searchRoot, root.path);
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
    const reports = selected.map(({ root, absolute }) => checkRoot(root, absolute, changeId));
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
        note: NOTE
      });
      return exit;
    }
    if (reports.length === 0) {
      printText(`No context roots found under ${printable(searchRoot)}. Run /sdd-init to create one.`);
    } else {
      const lines = [];
      if (changeId !== null) lines.push(`Findings for change ${printable(changeId)} only.`, "");
      for (const report of reports) lines.push(...rootText(report), "");
      lines.push(NOTE);
      printText(lines.join("\n"));
    }
    for (const warning of warnings) printWarning(printable(`${warning.path}: ${warning.message}`));
    return exit;
  }
};

// cli/src/version.ts
var VERSION = true ? "0.9.1" : "0.0.0-source";

// cli/src/main.ts
var MIN_NODE_MAJOR = 22;
var COMMANDS = [rootsCommand, validateCommand];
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
