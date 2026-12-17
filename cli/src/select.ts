// Which context roots a command reads: `--root`, else every root that discovery finds
// outside nested git checkouts, narrowed by `--change`. `validate` and `status` share it,
// so they always read the same roots and fail with the same error codes.
//
// node: builtins are imported as namespaces (see output.ts).
import * as fs from "node:fs";
import * as path from "node:path";
import { type ResolvedRoot } from "./checks/result.ts";
import { CliError } from "./output.ts";
import { isFile } from "./read.ts";
import { MARKER, type Root, type Warning, discover, isSameOrInside, rootAt, searchStart } from "./roots.ts";

export interface Candidate {
  root: Root;
  absolute: string;
}

export interface Selection {
  /** The folder the search starts from; repository-relative paths resolve against it. */
  searchRoot: string;
  warnings: Warning[];
  selected: Candidate[];
}

/** The real path of a folder, or undefined. */
function realFolder(target: string): string | undefined {
  try {
    const real = fs.realpathSync.native(target);
    return fs.statSync(real).isDirectory() ? real : undefined;
  } catch {
    return undefined;
  }
}

function hasEntry(target: string): boolean {
  try {
    return fs.lstatSync(target, { throwIfNoEntry: false }) !== undefined;
  } catch {
    return false;
  }
}

/** How a root is shown: relative to the search root when inside it, else absolute. */
function shownPath(searchRoot: string, absolute: string): string {
  if (!isSameOrInside(absolute, searchRoot)) return absolute;
  return path.relative(searchRoot, absolute).split(path.sep).join("/") || ".";
}

/**
 * The folder below the search root, holding its own `.git` (a worktree's file, a nested
 * clone's folder), that contains the root; undefined when there is none.
 */
function nestedCheckout(searchRoot: string, root: string): string | undefined {
  const parts = path.relative(searchRoot, root).split(path.sep).filter((part) => part !== "");
  for (let index = 1; index < parts.length; index += 1) {
    const folder = path.join(searchRoot, ...parts.slice(0, index));
    if (hasEntry(path.join(folder, ".git"))) return folder;
  }
  return undefined;
}

/** The change's folders relative to the root (`changes/<id>/`, or `<app>/changes/<id>/`). */
export function changeFolders(root: ResolvedRoot, changeId: string): string[] {
  const bases = root.layout === "flat" ? [""] : root.apps.map((app) => `${app}/`);
  return bases
    .map((base) => `${base}changes/${changeId}/`)
    .filter((folder) => isFile(path.join(root.absolute, folder, "change.md")));
}

function isChangeId(value: string): boolean {
  return value !== "" && value !== "." && value !== ".." && !/[/\\\0]/.test(value);
}

/**
 * A warning that means the root itself could not be read (its folder can't be listed, or
 * its marker can't be read): its checks would see nothing and pass, so the root is not run.
 */
export function rootProblem(root: Root, warnings: readonly Warning[]): Warning | undefined {
  const marker = root.path === "." ? MARKER : `${root.path}/${MARKER}`;
  return warnings.find(
    (warning) =>
      (warning.code === "unreadable-folder" && warning.path === root.path) ||
      (warning.code === "unreadable-marker" && warning.path === marker),
  );
}

/** Picks the roots to read. Throws CliError (`bad-root`, `change-not-found`) when it can't. */
export function selectRoots(cwd: string, dir: string | undefined, rootOption: string | undefined, changeId: string | null): Selection {
  let searchRoot: string;
  const warnings: Warning[] = [];
  const candidates: Candidate[] = [];
  if (rootOption !== undefined) {
    searchRoot = searchStart(cwd, dir);
    const absolute = rootOption === "" ? undefined : realFolder(path.resolve(cwd, rootOption));
    if (absolute === undefined || !hasEntry(path.join(absolute, MARKER))) {
      throw new CliError("bad-root", `--root '${rootOption}' is not a folder with a ${MARKER} marker`);
    }
    candidates.push({ root: rootAt(absolute, shownPath(searchRoot, absolute), warnings), absolute });
  } else {
    const discovery = discover(cwd, dir);
    searchRoot = discovery.searchRoot;
    warnings.push(...discovery.warnings);
    for (const root of discovery.roots) {
      const absolute = path.join(searchRoot, root.path);
      const checkout = nestedCheckout(searchRoot, absolute);
      if (checkout === undefined) {
        candidates.push({ root, absolute });
      } else {
        warnings.push({
          code: "nested-checkout",
          path: root.path,
          message: `skipped: it is inside another git checkout (${shownPath(searchRoot, checkout)}); check it with --root`,
        });
      }
    }
  }

  let selected = candidates;
  if (changeId !== null) {
    selected = isChangeId(changeId)
      ? candidates.filter(({ root, absolute }) => changeFolders({ absolute, layout: root.layout, apps: root.apps }, changeId).length > 0)
      : [];
    if (selected.length === 0) {
      throw new CliError("change-not-found", `no checked context root has a change '${changeId}' (changes/${changeId}/change.md)`);
    }
  }
  return { searchRoot, warnings, selected };
}
