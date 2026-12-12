// Offline guard: the shipped bundle must not be able to reach the network or start
// other processes (PRD: works offline, no usage data leaves the machine).
//
//   node cli/check-offline.mjs [file]   default: skills/sdd-cli/scripts/specbound.mjs
//
// Fails on an import, export-from, dynamic import or require (including esbuild's
// __require shim) of a networking, process or module-loading module, with or without
// the node: prefix; on createRequire, process.getBuiltinModule, process.binding and
// process.dlopen, which load modules past these rules; and on fetch( or WebSocket.
// A later change that genuinely needs one of these (for example child_process to
// call git) edits this list in its own plan.
import * as fs from "node:fs";
import * as path from "node:path";
import * as url from "node:url";

const repo = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const target = path.resolve(process.argv[2] ?? path.join(repo, "skills/sdd-cli/scripts/specbound.mjs"));

const BANNED_MODULES = [
  // networking
  "http", "https", "http2", "net", "tls", "dgram", "dns",
  // other processes, or a debugger port
  "child_process", "cluster", "worker_threads", "inspector",
  // loads modules past the import rules (createRequire)
  "module",
];
const moduleList = BANNED_MODULES.join("|");
const RULES = [
  {
    what: "imports a networking or process module",
    // A lookbehind rather than \b, so esbuild's `__require("https")` matches too.
    pattern: new RegExp(`(?<![\\w$])(?:__)?(?:from|import|require)\\s*\\(?\\s*["'](?:node:)?(?:${moduleList})(?:/[^"']*)?["']`),
  },
  { what: "loads modules past the import rules", pattern: /\bcreateRequire\b|\bgetBuiltinModule\b|\bprocess\s*\.\s*(?:binding|_linkedBinding|dlopen)\b/ },
  { what: "calls fetch()", pattern: /\bfetch\s*\(/ },
  { what: "uses WebSocket", pattern: /\bWebSocket\b/ },
];

const lines = fs.readFileSync(target, "utf8").split("\n");
const display = path.relative(repo, target) || target;
let problems = 0;
lines.forEach((line, index) => {
  for (const rule of RULES) {
    if (rule.pattern.test(line)) {
      console.error(`check:offline: ${display}:${index + 1} ${rule.what}: ${line.trim()}`);
      problems += 1;
    }
  }
});

if (problems > 0) {
  console.error(`check:offline: ${problems} problem(s). The CLI must work offline and send nothing anywhere.`);
  process.exitCode = 1;
} else {
  console.log(`check:offline: ${display} has no network or process access.`);
}
