#!/usr/bin/env node
// A stand-in for `claude -p` in tests, so no test spends tokens. It acts out a mode
// and logs how it was started. Environment:
//   FAKE_CLAUDE_MODE     comma list of modes, one per run in order (default "pass");
//                        the last mode repeats. Needs FAKE_CLAUDE_COUNTER for more than one.
//   FAKE_CLAUDE_COUNTER  file that counts invocations
//   FAKE_CLAUDE_LOG      file to append one JSON line per invocation to
//   FAKE_CLAUDE_TEXT     the final text (default "ok")
//   FAKE_CLAUDE_COST     total_cost_usd per run (default 0.01)
//   FAKE_CLAUDE_DELAY_MS wait before the result (default 0)
// Modes: pass, write, error, max-turns, hang, stubborn, breach, no-init, crash, silent,
// plugin-write (writes into the plugin it was given), lock (leaves an unreadable file and folder),
// deaf-pass (ignores SIGINT and passes after 1.5 s), slow-stop (takes 500 ms to stop after
// SIGINT, like a real agent ending its turn), grandchild (exits with a result but leaves
// a detached `sleep 30` holding its stdout), tree (hangs, ending itself on SIGINT, and leaves
// a tool child in its own process group that ignores SIGINT and SIGTERM; its pid is logged
// as `grandchild`).
import * as childProcess from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";

const args = process.argv.slice(2);
if (args[0] === "--version") {
  process.stdout.write("9.9.9 (Claude Code fake)\n");
  process.exit(0);
}

function option(name) {
  const at = args.indexOf(name);
  return at === -1 ? undefined : args[at + 1];
}

let run = 0;
if (process.env.FAKE_CLAUDE_COUNTER) {
  const file = process.env.FAKE_CLAUDE_COUNTER;
  run = fs.existsSync(file) ? Number(fs.readFileSync(file, "utf8")) : 0;
  fs.writeFileSync(file, String(run + 1));
}
const modes = (process.env.FAKE_CLAUDE_MODE ?? "pass").split(",");
const mode = modes[Math.min(run, modes.length - 1)];
const started = Date.now();

function log(extra) {
  if (!process.env.FAKE_CLAUDE_LOG) return;
  const pluginDir = option("--plugin-dir");
  const entry = {
    mode,
    argv: args,
    cwd: process.cwd(),
    pid: process.pid,
    apiKeySet: "ANTHROPIC_API_KEY" in process.env,
    envKeys: Object.keys(process.env),
    pluginParts: pluginDir && fs.existsSync(pluginDir) ? fs.readdirSync(pluginDir).sort() : null,
    started,
    ...extra,
  };
  fs.appendFileSync(process.env.FAKE_CLAUDE_LOG, `${JSON.stringify(entry)}\n`);
}

function emit(event) {
  process.stdout.write(`${JSON.stringify(event)}\n`);
}

function init(extraPlugins = []) {
  emit({
    type: "system",
    subtype: "init",
    cwd: process.cwd(),
    plugins: [
      { name: "specbound", path: option("--plugin-dir") },
      { name: "cc-plugin-telemetry", path: "builtin" },
      ...extraPlugins,
    ],
    mcp_servers: [],
    model: option("--model") ?? "fake-model",
    claude_code_version: "9.9.9",
    apiKeySource: "none",
  });
}

function result(fields) {
  emit({
    type: "result",
    subtype: "success",
    is_error: false,
    result: process.env.FAKE_CLAUDE_TEXT ?? "ok",
    num_turns: 2,
    total_cost_usd: Number(process.env.FAKE_CLAUDE_COST ?? "0.01"),
    duration_ms: Date.now() - started,
    permission_denials: [],
    ...fields,
  });
}

function finish(code) {
  log({ ended: Date.now(), code });
  process.exit(code);
}

const delay = Number(process.env.FAKE_CLAUDE_DELAY_MS ?? "0");
await new Promise((resolve) => setTimeout(resolve, delay));

switch (mode) {
  case "pass":
    init();
    emit({ type: "assistant", message: { content: [{ type: "text", text: "working" }] } });
    result({});
    finish(0);
    break;
  case "write":
    init();
    fs.writeFileSync("written.txt", "the agent wrote this\n");
    result({});
    finish(0);
    break;
  case "error":
    init();
    result({ is_error: true, result: "Not logged in · Please run /login" });
    finish(1);
    break;
  case "max-turns":
    init();
    result({ subtype: "error_max_turns", is_error: true, result: undefined, errors: ["Reached maximum number of turns (30)"] });
    finish(1);
    break;
  case "breach":
    init([{ name: "claude-mem", path: "/home/someone/.claude/plugins/claude-mem" }]);
    result({});
    finish(0);
    break;
  case "no-init":
    result({});
    finish(0);
    break;
  case "crash":
    process.stderr.write("fake crash\n");
    finish(3);
    break;
  case "plugin-write":
    init();
    fs.writeFileSync(path.join(option("--plugin-dir"), "skills", "planted.md"), "written by a run\n");
    result({});
    finish(0);
    break;
  case "lock":
    init();
    fs.writeFileSync("locked.txt", "x");
    fs.chmodSync("locked.txt", 0o000);
    fs.mkdirSync("locked-dir");
    fs.writeFileSync(path.join("locked-dir", "inside.txt"), "x");
    fs.chmodSync("locked-dir", 0o000);
    result({});
    finish(0);
    break;
  case "slow-stop":
    init();
    process.on("SIGINT", () => setTimeout(() => finish(130), 500));
    setInterval(() => {}, 1000);
    break;
  case "deaf-pass":
    init();
    process.on("SIGINT", () => {});
    setTimeout(() => {
      result({});
      finish(0);
    }, 1500);
    break;
  case "grandchild": {
    init();
    const holder = childProcess.spawn("sleep", ["30"], { detached: true, stdio: ["ignore", "inherit", "inherit"] });
    holder.unref();
    result({});
    log({ grandchild: holder.pid });
    process.exit(0);
    break;
  }
  case "tree": {
    init();
    const tool = childProcess.spawn(
      process.execPath,
      ["-e", "process.on('SIGINT',()=>{});process.on('SIGTERM',()=>{});setInterval(()=>{},1000)"],
      { stdio: "ignore" },
    );
    log({ grandchild: tool.pid });
    process.on("SIGINT", () => process.exit(130));
    setInterval(() => {}, 1000);
    break;
  }
  case "silent":
    init();
    finish(0);
    break;
  case "hang":
    init();
    process.on("SIGINT", () => finish(130));
    setInterval(() => {}, 1000);
    break;
  case "stubborn":
    init();
    process.on("SIGINT", () => {});
    process.on("SIGTERM", () => {});
    log({ stubborn: true });
    setInterval(() => {}, 1000);
    break;
  default:
    process.stderr.write(`fake-claude: unknown mode ${mode}\n`);
    finish(9);
}
