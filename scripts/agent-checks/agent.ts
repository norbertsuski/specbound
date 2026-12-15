// Runs one isolated `claude -p` session in a prepared workspace.
//
// Isolation without --bare (which accepts only an API key): project-only setting
// sources, no MCP servers, auto-memory off, no saved session, and the
// plugin under test loaded with --plugin-dir. verifyIsolation then checks the agent's
// own startup event, so a future Claude Code that loads more never yields a false pass.
import * as childProcess from "node:child_process";
import * as fs from "node:fs";
import * as stringDecoder from "node:string_decoder";

export interface PluginInfo {
  name?: string;
  path?: string;
}

/** The fields of the `system`/`init` event the runner uses. */
export interface InitEvent {
  cwd?: string;
  plugins?: PluginInfo[];
  mcp_servers?: unknown[];
  memory_paths?: Record<string, unknown> | null;
  model?: string;
  claude_code_version?: string;
  apiKeySource?: string;
}

/** The fields of the final `result` event the runner uses. */
export interface ResultEvent {
  subtype?: string;
  is_error?: boolean;
  result?: string;
  errors?: string[];
  num_turns?: number;
  total_cost_usd?: number;
  duration_ms?: number;
  terminal_reason?: string;
  permission_denials?: unknown[];
}

export interface AgentOptions {
  claude: string;
  prompt: string;
  cwd: string;
  pluginDir: string;
  allowedTools: string[];
  maxTurns: number;
  maxBudgetUsd: number;
  model: string | undefined;
  timeoutSeconds: number;
  transcriptFile: string;
  stderrFile: string;
  /** Milliseconds from SIGINT to SIGTERM, and from SIGTERM to SIGKILL. */
  graceMs?: { term: number; kill: number };
  /** Milliseconds to wait for the output pipes to close after the agent exits. */
  drainMs?: number;
}

export interface AgentRun {
  init: InitEvent | undefined;
  result: ResultEvent | undefined;
  exitCode: number | null;
  signal: NodeJS.Signals | null;
  timedOut: boolean;
  durationMs: number;
  /** Set when the process could not be started at all. */
  spawnError: string | undefined;
  /** Set when the transcript or stderr could not be saved, so the evidence is incomplete. */
  ioError: string | undefined;
}

const DEFAULT_GRACE = { term: 15_000, kill: 5_000 };
/**
 * A tool the agent started can keep its stdout open after the agent itself has exited.
 * The run is over when the agent exits; this is how long its last output may still take.
 */
const DEFAULT_DRAIN_MS = 2_000;

/** The child processes still running, so an interrupted batch can stop them. */
const running = new Set<childProcess.ChildProcess>();
/** Agents that were told to stop, so whatever their tools left running is ended once they exit. */
const stopping = new WeakSet<childProcess.ChildProcess>();

/**
 * Signals the agent's whole process group: each agent is spawned detached as the leader of
 * its own group, so the tools it started (shells, test runs, servers) get the signal too.
 * A group with no member left is not an error.
 */
function signalGroup(child: childProcess.ChildProcess, signal: NodeJS.Signals): void {
  const pid = child.pid;
  if (pid === undefined) return;
  try {
    process.kill(-pid, signal);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ESRCH") return;
    try {
      child.kill(signal); // The group could not be signalled; at least stop the agent itself.
    } catch {
      // Already gone.
    }
  }
}

export function interruptAll(): void {
  for (const child of running) {
    stopping.add(child);
    signalGroup(child, "SIGINT");
  }
}

/** Ends every agent and its tools at once; for a forced quit, when there is no time to wait. */
export function killAll(): void {
  for (const child of running) {
    stopping.add(child);
    signalGroup(child, "SIGKILL");
  }
}

/** The exact command line; the isolation of every run depends on it. */
export function agentArgs(opts: Omit<AgentOptions, "claude" | "cwd" | "timeoutSeconds" | "transcriptFile" | "stderrFile">): string[] {
  const args = [
    "-p", opts.prompt,
    "--output-format", "stream-json",
    "--verbose",
    "--no-session-persistence",
    "--permission-prompts", "none",
    "--permission-mode", "dontAsk",
    "--allowedTools", opts.allowedTools.join(","),
    "--setting-sources", "project",
    "--strict-mcp-config",
    "--settings", JSON.stringify({ autoMemoryEnabled: false }),
    "--plugin-dir", opts.pluginDir,
    "--max-turns", String(opts.maxTurns),
    "--max-budget-usd", String(opts.maxBudgetUsd),
  ];
  if (opts.model !== undefined) args.push("--model", opts.model);
  return args;
}

/**
 * Kept although they match the rules below: where the user's Claude login lives, and the
 * login itself when it comes from `claude setup-token`.
 */
const KEEP = new Set(["CLAUDE_CONFIG_DIR", "CLAUDE_CODE_OAUTH_TOKEN"]);
/**
 * Dropped by prefix:
 * - API keys and other model providers, so the run uses the user's Claude login and nothing else;
 * - a host Claude Code session (CLAUDECODE, CLAUDE_CODE_SESSION_ID, its messaging socket and
 *   tuning), so a run started inside Claude Code behaves like one started from a terminal;
 * - cloud credentials, git's repository overrides (GIT_DIR would point the agent's git at the
 *   parent repository) and the ssh agent.
 */
const DROP_PREFIXES = ["ANTHROPIC_", "CLAUDE", "AWS_", "AZURE_", "GOOGLE_", "GCLOUD_", "CLOUDSDK_", "GIT_", "SSH_"];
/** Names that hold a credential, wherever the word appears. */
const DROP_WORDS = /SECRET|TOKEN|PASSWORD|PASSWD|PASSPHRASE|CREDENTIAL|WEBHOOK/;
/** Names that hold a credential by their ending, including connection strings. */
const DROP_ENDINGS = /(_KEY|_PAT|_PWD|_AUTH|_DSN|AUTH_CONFIG|DATABASE_URL|REDIS_URL|MONGODB_URI)$/;

/**
 * The parent's environment without API keys, other model providers, a host Claude Code
 * session or anything named like a credential. A denylist cannot know every secret, so
 * scenarios should still allow as few tools as the skill needs.
 */
export function agentEnv(source: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(source)) {
    const name = key.toUpperCase();
    const drop =
      !KEEP.has(key) &&
      (DROP_PREFIXES.some((prefix) => name.startsWith(prefix)) || DROP_WORDS.test(name) || DROP_ENDINGS.test(name));
    if (!drop) env[key] = value;
  }
  return env;
}

function realpathOrSelf(value: string): string {
  try {
    return fs.realpathSync(value);
  } catch {
    return value;
  }
}

/** Null when the run was isolated; otherwise why not. */
export function verifyIsolation(init: InitEvent | undefined, cwd: string, pluginDir: string): string | null {
  if (init === undefined) return "no startup event, so isolation cannot be checked";
  const problems: string[] = [];
  const pluginReal = realpathOrSelf(pluginDir);
  let underTest = false;
  for (const plugin of init.plugins ?? []) {
    if (plugin.path === "builtin") continue;
    if (plugin.path !== undefined && realpathOrSelf(plugin.path) === pluginReal) {
      underTest = true;
      continue;
    }
    problems.push(`plugin ${plugin.name ?? "?"} from ${plugin.path ?? "?"} loaded`);
  }
  if (!underTest) problems.push("the plugin under test did not load");
  if (!Array.isArray(init.mcp_servers)) {
    problems.push("the startup event does not list its MCP servers");
  } else if (init.mcp_servers.length > 0) {
    const names = init.mcp_servers.map((s) => (typeof s === "object" && s !== null && "name" in s ? String(s.name) : "?"));
    problems.push(`MCP servers loaded: ${names.join(", ")}`);
  }
  const memory = init.memory_paths ? Object.keys(init.memory_paths) : [];
  if (memory.length > 0) problems.push(`memory loaded: ${memory.join(", ")}`);
  if (init.cwd === undefined || realpathOrSelf(init.cwd) !== realpathOrSelf(cwd)) {
    problems.push(`the agent ran in ${init.cwd ?? "an unknown folder"}, not the workspace`);
  }
  return problems.length === 0 ? null : problems.join("; ");
}

function parseLine(line: string, run: AgentRun): void {
  let event: unknown;
  try {
    event = JSON.parse(line);
  } catch {
    return; // Not every line has to be JSON; the transcript keeps it anyway.
  }
  if (typeof event !== "object" || event === null) return;
  const record = event as Record<string, unknown>;
  if (record.type === "system" && record.subtype === "init" && run.init === undefined) {
    run.init = record as InitEvent;
  } else if (record.type === "result") {
    run.result = record as ResultEvent;
  }
}

/** Starts the agent, saves its transcript and stderr, and enforces the timeout. */
export function runAgent(opts: AgentOptions): Promise<AgentRun> {
  const grace = opts.graceMs ?? DEFAULT_GRACE;
  const started = Date.now();
  const run: AgentRun = {
    init: undefined,
    result: undefined,
    exitCode: null,
    signal: null,
    timedOut: false,
    durationMs: 0,
    spawnError: undefined,
    ioError: undefined,
  };
  // A failed write (a full disk, a removed results folder) marks the run, never crashes the batch.
  const transcript = fs.createWriteStream(opts.transcriptFile);
  const stderr = fs.createWriteStream(opts.stderrFile);
  transcript.on("error", (error) => (run.ioError ??= `transcript: ${error.message}`));
  stderr.on("error", (error) => (run.ioError ??= `stderr: ${error.message}`));

  return new Promise((resolve) => {
    const child = childProcess.spawn(opts.claude, agentArgs(opts), {
      cwd: opts.cwd,
      env: agentEnv(),
      stdio: ["ignore", "pipe", "pipe"],
      // Its own process group, so a timeout or Ctrl-C can end the agent's tools with it.
      detached: true,
    });
    running.add(child);

    let settled = false;
    let drain: NodeJS.Timeout | undefined;
    const decoder = new stringDecoder.StringDecoder("utf8");
    let pending = "";
    child.stdout.on("data", (chunk: Buffer) => {
      if (!settled) transcript.write(chunk);
      pending += decoder.write(chunk);
      let newline = pending.indexOf("\n");
      while (newline !== -1) {
        parseLine(pending.slice(0, newline), run);
        pending = pending.slice(newline + 1);
        newline = pending.indexOf("\n");
      }
    });
    child.stderr.pipe(stderr, { end: false });

    const timers: NodeJS.Timeout[] = [];
    timers.push(
      setTimeout(() => {
        run.timedOut = true;
        stopping.add(child);
        signalGroup(child, "SIGINT");
        timers.push(
          setTimeout(() => {
            signalGroup(child, "SIGTERM");
            timers.push(setTimeout(() => signalGroup(child, "SIGKILL"), grace.kill));
          }, grace.term),
        );
      }, opts.timeoutSeconds * 1000),
    );

    const finish = (): void => {
      if (settled) return;
      settled = true;
      for (const timer of timers) clearTimeout(timer);
      if (drain !== undefined) clearTimeout(drain);
      running.delete(child);
      pending += decoder.end();
      if (pending.trim() !== "") parseLine(pending, run);
      run.durationMs = Date.now() - started;
      child.stderr.unpipe(stderr);
      let open = 2;
      const done = (): void => {
        open -= 1;
        if (open === 0) resolve(run);
      };
      // 'close' follows both a clean finish and an error, so the run always resolves.
      for (const stream of [transcript, stderr]) {
        if (stream.closed) done();
        else {
          stream.once("close", done);
          stream.end();
        }
      }
    };

    child.on("error", (error) => {
      run.spawnError = error.message;
      finish();
    });
    // The agent's exit ends the run: stop the timeout, then give its output a moment to
    // arrive. If something it started still holds the pipes, close them and finish anyway.
    child.on("exit", (code, signal) => {
      run.exitCode = code;
      run.signal = signal;
      for (const timer of timers) clearTimeout(timer);
      // The agent ended after a stop signal; its tools may not have. Nothing it started
      // may outlive the run, so end whatever is left in its group.
      if (run.timedOut || stopping.has(child)) signalGroup(child, "SIGKILL");
      drain = setTimeout(() => {
        child.stdout.destroy();
        child.stderr.destroy();
        finish();
      }, opts.drainMs ?? DEFAULT_DRAIN_MS);
    });
    child.on("close", (code, signal) => {
      run.exitCode = code ?? run.exitCode;
      run.signal = signal ?? run.signal;
      finish();
    });
  });
}
