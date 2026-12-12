// Test helpers for the agent-check runner. Scenarios are built in temporary folders,
// never under fixtures/, so no test fixture can be mistaken for a real scenario.
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const made: string[] = [];

/** Writes files (keys ending in "/" are folders) under a fresh temporary folder. */
export function makeTree(spec: Record<string, string>, prefix = "agent-checks-test-"): string {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
  made.push(base);
  for (const [relative, content] of Object.entries(spec)) {
    const target = path.join(base, relative);
    if (relative.endsWith("/")) {
      fs.mkdirSync(target, { recursive: true });
    } else {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, content);
    }
  }
  return base;
}

/** A scenario.json body that passes validation; override fields per test. */
export function validScenario(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schema_version: 1,
    description: "A test scenario",
    prompt: "/specbound:sdd-help",
    runs: 3,
    allowed_tools: ["Read", "Glob"],
    limits: { max_budget_usd: 0.5, batch_budget_usd: 1.5 },
    checks: [{ type: "output", expect: "match", pattern: "ok" }],
    ...overrides,
  };
}

/**
 * Builds `<tmp>/scenarios/<id>/` with scenario.json and the given workspace files, and
 * returns the scenario folder. Pass `json: null` to leave scenario.json out.
 */
export function makeScenario(
  json: Record<string, unknown> | string | null,
  workspace: Record<string, string> = { "README.md": "fixture\n" },
  id = "test-scenario",
): string {
  const spec: Record<string, string> = { [`scenarios/${id}/workspace/`]: "" };
  for (const [relative, content] of Object.entries(workspace)) spec[`scenarios/${id}/workspace/${relative}`] = content;
  if (json !== null) {
    spec[`scenarios/${id}/scenario.json`] = typeof json === "string" ? json : `${JSON.stringify(json, null, 2)}\n`;
  }
  return path.join(makeTree(spec), "scenarios", id);
}

export function cleanup(): void {
  for (const base of made.splice(0)) fs.rmSync(base, { recursive: true, force: true });
}
