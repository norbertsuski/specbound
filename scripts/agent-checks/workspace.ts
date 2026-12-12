// Prepares a run's working folder from a scenario's fixture, and lists what a run changed.
import * as childProcess from "node:child_process";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { Scenario } from "./scenario.ts";

export const WORKSPACE_PREFIX = "agent-check-";

export interface PreparedWorkspace {
  /** The temporary folder that holds the workspace; remove it with removeWorkspace. */
  root: string;
  /** The run's working folder (a real path, so it compares with what the agent reports). */
  cwd: string;
}

export interface Changes {
  added: string[];
  modified: string[];
  deleted: string[];
}

/** Every changed path as "A path", "M path" or "D path", sorted by path. */
export function describeChanges(changes: Changes): string[] {
  const lines = [
    ...changes.added.map((p) => ({ p, line: `A\t${p}` })),
    ...changes.modified.map((p) => ({ p, line: `M\t${p}` })),
    ...changes.deleted.map((p) => ({ p, line: `D\t${p}` })),
  ];
  return lines.sort((a, b) => (a.p < b.p ? -1 : a.p > b.p ? 1 : 0)).map((entry) => entry.line);
}

export function changedPaths(changes: Changes): string[] {
  return [...changes.added, ...changes.modified, ...changes.deleted].sort();
}

/**
 * Git with none of the user's or the system's configuration, so a global signing key,
 * hook path or template can neither prompt nor change the fixture.
 */
function git(cwd: string, args: string[]): void {
  const env: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (!key.startsWith("GIT_")) env[key] = value;
  }
  env.GIT_CONFIG_GLOBAL = "/dev/null";
  env.GIT_CONFIG_NOSYSTEM = "1";
  env.GIT_AUTHOR_DATE = "2026-01-01T00:00:00Z";
  env.GIT_COMMITTER_DATE = "2026-01-01T00:00:00Z";
  const result = childProcess.spawnSync("git", args, { cwd, env, encoding: "utf8" });
  if (result.error) throw new Error(`git ${args[0] ?? ""} could not start: ${result.error.message}`);
  if (result.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${result.stderr.trim()}`);
}

function initGit(cwd: string): void {
  git(cwd, ["-c", "init.defaultBranch=main", "init", "-q"]);
  git(cwd, ["add", "-A"]);
  git(cwd, [
    "-c", "user.name=agent-checks",
    "-c", "user.email=agent-checks@example.invalid",
    "-c", "commit.gpgsign=false",
    "-c", "core.hooksPath=/dev/null",
    "commit", "-q", "-m", "fixture",
  ]);
}

/** Copies the scenario's fixture into a new temporary folder, ready for one run. */
export function prepareWorkspace(scenario: Scenario): PreparedWorkspace {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), WORKSPACE_PREFIX)));
  const cwd = path.join(root, "workspace");
  try {
    fs.cpSync(scenario.workspace, cwd, { recursive: true });
    for (const hidden of scenario.hiddenFiles) {
      const source = path.join(cwd, hidden);
      fs.renameSync(source, path.join(path.dirname(source), `.${path.basename(source)}`));
    }
    if (scenario.git) initGit(cwd);
  } catch (error) {
    removeWorkspace(root);
    throw error;
  }
  return { root, cwd };
}

/** Removes a folder made by prepareWorkspace; refuses anything else. */
export function removeWorkspace(root: string): void {
  if (!path.basename(root).startsWith(WORKSPACE_PREFIX)) {
    throw new Error(`refusing to remove ${root}: not a workspace made by prepareWorkspace`);
  }
  fs.rmSync(root, { recursive: true, force: true });
}

/** Maps every file under `cwd` (outside .git folders) to a digest of its content. */
export function snapshot(cwd: string): Map<string, string> {
  const files = new Map<string, string>();
  const walk = (dir: string): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      const relative = path.relative(cwd, full).split(path.sep).join("/");
      if (entry.isDirectory()) {
        if (entry.name !== ".git") walk(full);
      } else if (entry.isSymbolicLink()) {
        files.set(relative, `link:${fs.readlinkSync(full)}`);
      } else if (entry.isFile()) {
        files.set(relative, crypto.createHash("sha256").update(fs.readFileSync(full)).digest("hex"));
      } else {
        files.set(relative, "special");
      }
    }
  };
  walk(cwd);
  return files;
}

export function diffSnapshots(before: Map<string, string>, after: Map<string, string>): Changes {
  const added: string[] = [];
  const modified: string[] = [];
  const deleted: string[] = [];
  for (const [file, digest] of after) {
    const old = before.get(file);
    if (old === undefined) added.push(file);
    else if (old !== digest) modified.push(file);
  }
  for (const file of before.keys()) {
    if (!after.has(file)) deleted.push(file);
  }
  return { added: added.sort(), modified: modified.sort(), deleted: deleted.sort() };
}
