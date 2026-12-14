// Context-root discovery, as skills/sdd-shape/references/context-resolution.md defines it.
// Read-only: this module only lists folders, stats paths and reads .sdd.yml markers.
import * as fs from "node:fs";
import * as path from "node:path";
import { CliError } from "./output.ts";

/** The marker file that makes a folder a context root. */
export const MARKER = ".sdd.yml";

/** Folder names the reference's `find` command skips, at any depth. */
export const EXCLUDED_FOLDERS: ReadonlySet<string> = new Set(["node_modules", ".git", "dist", "build", ".next", "coverage"]);

/** The layout rule of context-resolution.md: any line starting `layout:` + blanks + `flat`. */
const FLAT_LINE = /^layout:[ \t]*flat/m;

export type Layout = "flat" | "legacy";

export interface Root {
  /** Relative to the search root, with `/` separators; `.` is the search root itself. */
  path: string;
  layout: Layout;
  /** A legacy root's app folders, sorted; always empty for a flat root. */
  apps: string[];
  nearest: boolean;
}

export interface Warning {
  code: string;
  path: string;
  message: string;
}

export interface Discovery {
  /** Absolute real path of the folder the walk started from. */
  searchRoot: string;
  roots: Root[];
  warnings: Warning[];
}

/** Byte order of the UTF-8 encoding, so sorting is identical on every platform and locale. */
export function byteOrder(a: string, b: string): number {
  return Buffer.compare(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));
}

// Stat helpers never throw: a missing path, a symlink loop (ELOOP) or a folder we may not
// search (EACCES) all read as "not there", so one bad entry never stops the whole walk.
function lstat(target: string): fs.Stats | undefined {
  try {
    return fs.lstatSync(target, { throwIfNoEntry: false });
  } catch {
    return undefined;
  }
}

function stat(target: string): fs.Stats | undefined {
  try {
    return fs.statSync(target, { throwIfNoEntry: false });
  } catch {
    return undefined;
  }
}

function isFolder(target: string): boolean {
  return stat(target)?.isDirectory() === true;
}

/** Like isFolder, but "unknown" when the answer is hidden (EACCES and the like). */
function probeFolder(target: string): "yes" | "no" | "unknown" {
  try {
    return fs.statSync(target, { throwIfNoEntry: false })?.isDirectory() === true ? "yes" : "no";
  } catch (error) {
    const code = (error as { code?: unknown }).code;
    return code === "ELOOP" || code === "ENOTDIR" || code === "ENAMETOOLONG" ? "no" : "unknown";
  }
}

/** Real path with the case the file system stores (macOS is case-insensitive). */
function realPath(target: string): string {
  return fs.realpathSync.native(target);
}

export function isSameOrInside(child: string, parent: string): boolean {
  if (child === parent) return true;
  const prefix = parent.endsWith(path.sep) ? parent : parent + path.sep;
  return child.startsWith(prefix);
}

function depth(folder: string): number {
  return folder.split(path.sep).filter((part) => part !== "").length;
}

function errorText(error: unknown): string {
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" ? code : error instanceof Error ? error.message : String(error);
}

/**
 * The folder the walk starts from: `--dir` when given, else the nearest ancestor of cwd
 * that contains `.git` (a folder, or a file in a worktree), else cwd. Returned as a real path.
 */
export function searchStart(cwd: string, dir: string | undefined): string {
  if (dir !== undefined) {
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
  for (;;) {
    if (lstat(path.join(folder, ".git")) !== undefined) return realPath(folder);
    const parent = path.dirname(folder);
    if (parent === folder) return realPath(cwd);
    folder = parent;
  }
}

function readLayout(root: string, relative: string, warnings: Warning[]): Layout {
  const marker = path.join(root, MARKER);
  const markerPath = relative === "." ? MARKER : `${relative}/${MARKER}`;
  let text = "";
  let problem: string | undefined;
  const info = stat(marker);
  // Only a regular file is read: a FIFO named .sdd.yml would block the read forever.
  if (info === undefined || !info.isFile()) {
    problem = info === undefined ? "cannot read the marker" : "the marker is not a regular file";
  } else {
    try {
      // A leading byte order mark would hide a first-line `layout: flat`.
      text = fs.readFileSync(marker, "utf8").replace(/^\uFEFF/, "");
    } catch (error) {
      problem = `cannot read the marker (${errorText(error)})`;
    }
  }
  const foundation = probeFolder(path.join(root, "foundation"));
  const layout: Layout = FLAT_LINE.test(text) || foundation === "yes" ? "flat" : "legacy";
  if (problem !== undefined) {
    warnings.push({
      code: "unreadable-marker",
      path: markerPath,
      message:
        foundation === "unknown"
          ? `${problem}, and the folder cannot be searched; the layout reported (${layout}) may be wrong`
          : `${problem}; layout decided by folder structure`,
    });
  }
  return layout;
}

/** What the shell glob `R/*\/` lists: non-hidden entries that are folders (or links to folders). */
function readApps(root: string, relative: string, warnings: Warning[]): string[] {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(root, { withFileTypes: true });
  } catch (error) {
    warnings.push({ code: "unreadable-folder", path: relative, message: `cannot list apps (${errorText(error)})` });
    return [];
  }
  return entries
    .filter((entry) => !entry.name.startsWith("."))
    .filter((entry) => entry.isDirectory() || (entry.isSymbolicLink() && isFolder(path.join(root, entry.name))))
    .map((entry) => entry.name)
    .sort(byteOrder);
}

/**
 * Marks the nearest root: the deepest root whose parent folder is cwd or one of its
 * ancestors. A root that contains cwd counts at its own depth, so it beats a sibling
 * with the same parent. A tie between different roots marks none.
 */
function markNearest(roots: Root[], searchRoot: string, cwd: string): void {
  let best: Root | undefined;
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
  if (best !== undefined && !tied) best.nearest = true;
}

/** Describes the root in `folder` (shown as `relative`): its layout and, when legacy, its apps. */
export function rootAt(folder: string, relative: string, warnings: Warning[]): Root {
  const layout = readLayout(folder, relative, warnings);
  return { path: relative, layout, apps: layout === "legacy" ? readApps(folder, relative, warnings) : [], nearest: false };
}

/** Finds every context root under the search start. Never writes anything. */
export function discover(cwd: string, dir: string | undefined): Discovery {
  // Resolve cwd first: once it resolves, so do its ancestors in searchStart.
  let realCwd: string;
  try {
    realCwd = realPath(cwd);
  } catch (error) {
    throw new CliError("unreadable-start", `cannot resolve the current folder (${errorText(error)})`);
  }
  const searchRoot = searchStart(cwd, dir);
  const roots: Root[] = [];
  const warnings: Warning[] = [];

  try {
    fs.readdirSync(searchRoot);
  } catch (error) {
    throw new CliError("unreadable-start", `cannot read the search folder ${searchRoot} (${errorText(error)})`);
  }

  const pending: string[] = [searchRoot];
  for (let folder = pending.pop(); folder !== undefined; folder = pending.pop()) {
    const relative = path.relative(searchRoot, folder).split(path.sep).join("/") || ".";
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(folder, { withFileTypes: true });
    } catch (error) {
      warnings.push({ code: "unreadable-folder", path: relative, message: `skipped (${errorText(error)})` });
      continue;
    }
    for (const entry of entries) {
      if (entry.name === MARKER && !entry.isDirectory()) roots.push(rootAt(folder, relative, warnings));
      // Dirent does not follow links: a symlinked folder is a link here and is never entered.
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
