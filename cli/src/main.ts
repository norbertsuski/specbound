// Entry point of the specbound CLI: checks Node, parses arguments, routes to a command.
// Output and exit rules live in output.ts.
import * as util from "node:util";
import {
  type Command,
  CliError,
  EXIT_OK,
  SCHEMA_VERSION,
  guardOutput,
  printJson,
  printText,
  reportError,
} from "./output.ts";
import { rootsCommand } from "./commands/roots.ts";
import { statusCommand } from "./commands/status.ts";
import { validateCommand } from "./commands/validate.ts";
import { VERSION } from "./version.ts";

const MIN_NODE_MAJOR = 22;

const COMMANDS: Command[] = [rootsCommand, statusCommand, validateCommand];

const GLOBAL_OPTIONS = {
  json: { type: "boolean" },
  help: { type: "boolean", short: "h" },
  version: { type: "boolean" },
} as const satisfies util.ParseArgsOptionsConfig;

const COMMAND_OPTIONS = {
  json: GLOBAL_OPTIONS.json,
  help: GLOBAL_OPTIONS.help,
} as const satisfies util.ParseArgsOptionsConfig;

function nodeMajor(): number {
  return Number.parseInt(process.versions.node.split(".")[0] ?? "0", 10);
}

function helpText(): string {
  const width = Math.max(0, ...COMMANDS.map((command) => command.name.length));
  const commands =
    COMMANDS.length === 0
      ? ["  (none yet)"]
      : COMMANDS.map((command) => `  ${command.name.padEnd(width)}  ${command.summary}`);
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
    "Works offline. Sends nothing anywhere.",
  ].join("\n");
}

function commandHelpText(command: Command): string {
  return [`specbound ${command.name} — ${command.summary}`, "", "Usage:", ...command.usage.map((line) => `  ${line}`)].join(
    "\n",
  );
}

/** Turns a parseArgs error into a usage error with a short, one-line message. */
function usageError(error: unknown): CliError {
  const code = (error as { code?: unknown }).code;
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

/** `--name` forms of every command's own options, for a clear error when the command is missing. */
const COMMAND_ONLY_OPTIONS: ReadonlySet<string> = new Set(
  COMMANDS.flatMap((command) => Object.keys(command.options).map((name) => `--${name}`)),
);

/** `--name` and `-x` forms of every option, of any command, that takes a value. */
const VALUE_OPTIONS: ReadonlySet<string> = new Set(
  COMMANDS.flatMap((command) =>
    Object.entries(command.options)
      .filter(([, option]) => option.type === "string")
      .flatMap(([name, option]) => [`--${name}`, ...(option.short === undefined ? [] : [`-${option.short}`])]),
  ),
);

/**
 * The index of the command name: the first argument that is neither an option nor the
 * value of one (`specbound --json roots` and `specbound --dir x roots` both find `roots`).
 * -1 when there is none.
 */
function findCommand(argv: string[]): number {
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index] ?? "";
    if (!arg.startsWith("-")) return index;
    if (VALUE_OPTIONS.has(arg)) index += 1;
  }
  return -1;
}

export function main(argv: string[]): number {
  const wantsJson = argv.includes("--json");

  if (nodeMajor() < MIN_NODE_MAJOR) {
    return reportError(
      wantsJson,
      null,
      new CliError(
        "node-too-old",
        `specbound needs Node.js ${MIN_NODE_MAJOR} or later (found ${process.versions.node})`,
      ),
    );
  }

  const commandIndex = findCommand(argv);
  const named = commandIndex === -1 ? undefined : argv[commandIndex];
  const command = named === undefined ? undefined : COMMANDS.find((candidate) => candidate.name === named);
  if (named !== undefined && command === undefined) {
    return reportError(
      wantsJson,
      null,
      new CliError("unknown-command", `unknown command '${named}'. Run 'specbound --help' for usage.`),
    );
  }

  if (command === undefined) {
    const orphan = argv.find((arg) => COMMAND_ONLY_OPTIONS.has(arg.split("=")[0] ?? ""));
    if (orphan !== undefined) {
      const name = orphan.split("=")[0] ?? orphan;
      const owner = COMMANDS.find((entry) => Object.keys(entry.options).some((key) => `--${key}` === name));
      return reportError(
        wantsJson,
        null,
        new CliError("usage", `'${name}' needs a command, as in 'specbound ${owner?.name ?? "<command>"} ${name} …'. Run 'specbound --help' for usage.`),
      );
    }
  }

  // No command takes `multiple` options, so every value is a string, a boolean or absent.
  const options: util.ParseArgsOptionsConfig =
    command === undefined ? GLOBAL_OPTIONS : { ...COMMAND_OPTIONS, ...command.options };
  let values: Record<string, string | boolean | undefined>;
  try {
    values = util.parseArgs({
      args: command === undefined ? argv : argv.filter((_, index) => index !== commandIndex),
      options,
      strict: true,
      allowPositionals: false,
    }).values as Record<string, string | boolean | undefined>;
  } catch (error) {
    return reportError(wantsJson, command?.name ?? null, usageError(error));
  }
  const json = values.json === true;

  if (command === undefined) {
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
        commands: COMMANDS.map((entry) => ({ name: entry.name, summary: entry.summary, usage: entry.usage })),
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

  let cwd: string;
  try {
    cwd = process.cwd();
  } catch {
    return reportError(json, command.name, new CliError("unreadable-start", "the current folder no longer exists"));
  }

  try {
    return command.run({ values, json, cwd });
  } catch (error) {
    if (error instanceof CliError) return reportError(json, command.name, error);
    // An unexpected failure means the command did not run: exit 2, never 1.
    const message = error instanceof Error ? error.message : String(error);
    return reportError(json, command.name, new CliError("internal-error", `internal error: ${message}`));
  }
}

function run(argv: string[]): number {
  try {
    return main(argv);
  } catch (error) {
    // An unexpected failure means the command did not run: exit 2, never 1.
    const message = error instanceof Error ? error.message : String(error);
    return reportError(argv.includes("--json"), null, new CliError("internal-error", `internal error: ${message}`));
  }
}

guardOutput();
// exitCode, not process.exit(): stdout to a pipe is asynchronous on macOS, and exiting
// early could cut the JSON document short.
process.exitCode = run(process.argv.slice(2));
