// The output and exit-code contract every specbound command follows.
//
// - Exit 0: success. Exit 1: a check found problems (no command returns it yet).
//   Exit 2: the command did not run (usage or environment error).
// - Text mode: results on stdout, errors and warnings on stderr.
// - --json mode: exactly one JSON document on stdout, errors included.
//   Every document carries schema_version; an error document has an "error" member.
//
// node: builtins are imported as namespaces so an old Node never fails to link the
// bundle before main.ts gets to its version check.
import type * as util from "node:util";

export const SCHEMA_VERSION = 1;

export const EXIT_OK = 0;
export const EXIT_PROBLEMS = 1;
export const EXIT_NOT_RUN = 2;

/** An error that stops a command before it produces a result (exit 2). */
export class CliError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export interface CommandContext {
  /** Parsed option values (the command's own options plus --json and --help). */
  values: Record<string, string | boolean | undefined>;
  json: boolean;
  /** The folder the command was run from. */
  cwd: string;
}

export interface Command {
  name: string;
  /** One line for `specbound --help`. */
  summary: string;
  /** Usage lines for `specbound <command> --help`. */
  usage: string[];
  /** Options beyond --json and --help. */
  options: util.ParseArgsOptionsConfig;
  /** Prints the result and returns the exit code. Throws CliError when it cannot run. */
  run(context: CommandContext): number;
}

export function printJson(document: Record<string, unknown>): void {
  process.stdout.write(`${JSON.stringify(document, null, 2)}\n`);
}

export function printText(text: string): void {
  process.stdout.write(text.endsWith("\n") ? text : `${text}\n`);
}

export function printWarning(message: string): void {
  process.stderr.write(`specbound: warning: ${message}\n`);
}

/** Reports an error in the right mode and returns exit code 2. */
export function reportError(json: boolean, command: string | null, error: CliError): number {
  if (json) {
    printJson({
      schema_version: SCHEMA_VERSION,
      command,
      error: { code: error.code, message: error.message },
    });
  } else {
    // Messages can echo user input (a --dir value, a command name): escape it for the terminal.
    const text = printable(error.message);
    process.stderr.write(`${text.startsWith("specbound ") ? text : `specbound: ${text}`}\n`);
  }
  return EXIT_NOT_RUN;
}

/**
 * Error codes that mean the reader went away. A pipe gives EPIPE; on macOS a Node parent's
 * stdio is a socketpair, which can give ENOTCONN or ECONNRESET instead.
 */
const READER_GONE: ReadonlySet<string> = new Set(["EPIPE", "ENOTCONN", "ECONNRESET"]);

/**
 * Keeps a closed reader from turning into a crash, on stdout and stderr alike. When the
 * reader goes away (`specbound roots --json | head -c 10`, or `2>&1 | head`), the result
 * was produced, so keep the command's exit code and stop quietly. Any other output
 * failure means the output did not arrive: exit 2.
 */
export function guardOutput(): void {
  for (const stream of [process.stdout, process.stderr]) {
    stream.on("error", (error: NodeJS.ErrnoException) => {
      if (!READER_GONE.has(error.code ?? "")) process.exitCode = EXIT_NOT_RUN;
    });
  }
}

/**
 * Makes a name safe for a terminal (text mode only): control characters become \xNN and
 * a backslash becomes \\, so an escaped character never looks like a literal one.
 */
export function printable(text: string): string {
  return text.replace(/[\\\u0000-\u001f\u007f-\u009f]/g, (char) =>
    char === "\\" ? "\\\\" : `\\x${char.charCodeAt(0).toString(16).padStart(2, "0")}`,
  );
}
