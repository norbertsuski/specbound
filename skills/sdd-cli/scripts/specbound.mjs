#!/usr/bin/env node
// Generated from cli/src by cli/build.mjs. Do not edit: change cli/src and run `npm run bundle`.

// cli/src/main.ts
import * as util from "node:util";

// cli/src/output.ts
var SCHEMA_VERSION = 1;
var EXIT_OK = 0;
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
function readLayout(root, relative2, warnings) {
  const marker = path.join(root, MARKER);
  const markerPath = relative2 === "." ? MARKER : `${relative2}/${MARKER}`;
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
function readApps(root, relative2, warnings) {
  let entries;
  try {
    entries = fs.readdirSync(root, { withFileTypes: true });
  } catch (error) {
    warnings.push({ code: "unreadable-folder", path: relative2, message: `cannot list apps (${errorText(error)})` });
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
    const relative2 = path.relative(searchRoot, folder).split(path.sep).join("/") || ".";
    let entries;
    try {
      entries = fs.readdirSync(folder, { withFileTypes: true });
    } catch (error) {
      warnings.push({ code: "unreadable-folder", path: relative2, message: `skipped (${errorText(error)})` });
      continue;
    }
    for (const entry of entries) {
      if (entry.name === MARKER && !entry.isDirectory()) {
        const layout = readLayout(folder, relative2, warnings);
        roots.push({ path: relative2, layout, apps: layout === "legacy" ? readApps(folder, relative2, warnings) : [], nearest: false });
      }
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

// cli/src/version.ts
var VERSION = true ? "0.9.0" : "0.0.0-source";

// cli/src/main.ts
var MIN_NODE_MAJOR = 22;
var COMMANDS = [rootsCommand];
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
