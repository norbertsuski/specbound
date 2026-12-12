import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { after, test } from "node:test";
import { isWithin, listScenarios, loadScenario, requiredFor, ScenarioError } from "../scenario.ts";
import { cleanup, makeScenario, makeTree, validScenario } from "./helpers.ts";

after(cleanup);

function problemsOf(dir: string): string[] {
  try {
    loadScenario(dir);
  } catch (error) {
    assert.ok(error instanceof ScenarioError, `expected a ScenarioError, got ${String(error)}`);
    return error.problems;
  }
  assert.fail("expected the scenario to be rejected");
}

function assertProblem(dir: string, fragment: string): void {
  const problems = problemsOf(dir);
  assert.ok(
    problems.some((p) => p.includes(fragment)),
    `expected a problem containing ${JSON.stringify(fragment)}, got:\n${problems.join("\n")}`,
  );
}

test("a minimal valid scenario loads with its defaults", () => {
  const dir = makeScenario(validScenario());
  const scenario = loadScenario(dir);
  assert.equal(scenario.id, "test-scenario");
  assert.equal(scenario.workspace, path.join(dir, "workspace"));
  assert.equal(scenario.requiredPasses, "all");
  assert.equal(requiredFor(scenario, 3), 3);
  assert.equal(scenario.model, undefined);
  assert.equal(scenario.git, false);
  assert.deepEqual(scenario.hiddenFiles, []);
  assert.deepEqual(scenario.limits, { maxTurns: 30, timeoutSeconds: 600, maxBudgetUsd: 0.5, batchBudgetUsd: 1.5 });
  assert.deepEqual(scenario.checks, [{ type: "output", expect: "match", pattern: "ok", flags: "" }]);
});

test("every given field is kept", () => {
  const dir = makeScenario(
    validScenario({
      runs: 10,
      required_passes: 9,
      model: "sonnet",
      git: true,
      hidden_files: ["context/sdd.yml"],
      limits: { max_turns: 5, timeout_seconds: 60, max_budget_usd: 1, batch_budget_usd: 8 },
      checks: [
        { type: "output", expect: "no-match", pattern: "error", flags: "i" },
        { type: "file", path: "out/report.md", expect: "match", pattern: "^Verdict", flags: "m" },
        { type: "writes-within", paths: ["out/", "logs"] },
      ],
    }),
    { "context/sdd.yml": "layout: flat\n" },
  );
  const scenario = loadScenario(dir);
  assert.equal(scenario.runs, 10);
  assert.equal(requiredFor(scenario, 10), 9);
  assert.equal(scenario.model, "sonnet");
  assert.equal(scenario.git, true);
  assert.deepEqual(scenario.limits, { maxTurns: 5, timeoutSeconds: 60, maxBudgetUsd: 1, batchBudgetUsd: 8 });
  assert.deepEqual(scenario.checks[2], { type: "writes-within", paths: ["out", "logs"] });
});

for (const field of ["schema_version", "description", "prompt", "runs", "allowed_tools", "limits", "checks"]) {
  test(`a missing "${field}" is reported`, () => {
    const json = validScenario();
    delete json[field];
    assertProblem(makeScenario(json), field === "limits" ? `"limits"` : `"${field}"`);
  });
}

test("missing budgets are reported", () => {
  const dir = makeScenario(validScenario({ limits: {} }));
  assertProblem(dir, "limits.max_budget_usd");
  assertProblem(dir, "limits.batch_budget_usd");
});

test("every problem is reported at once", () => {
  const problems = problemsOf(makeScenario(validScenario({ runs: 0, prompt: "", allowed_tools: [] })));
  assert.equal(problems.length, 3, problems.join("\n"));
});

test("unknown keys are rejected at every level", () => {
  assertProblem(makeScenario(validScenario({ retries: 2 })), `unknown key "retries"`);
  assertProblem(makeScenario(validScenario({ limits: { max_budget_usd: 1, batch_budget_usd: 2, max_cost: 3 } })), `unknown key "max_cost"`);
  assertProblem(
    makeScenario(validScenario({ checks: [{ type: "output", expect: "match", pattern: "x", flag: "i" }] })),
    `unknown key "flag"`,
  );
});

test("an unknown check type is rejected", () => {
  assertProblem(makeScenario(validScenario({ checks: [{ type: "judge", rubric: "be nice" }] })), `unknown check type "judge"`);
});

test("a bad regex or flag is rejected", () => {
  assertProblem(makeScenario(validScenario({ checks: [{ type: "output", expect: "match", pattern: "(" }] })), "not a valid regular expression");
  assertProblem(makeScenario(validScenario({ checks: [{ type: "output", expect: "match", pattern: "x", flags: "g" }] })), `"flags"`);
  assertProblem(makeScenario(validScenario({ checks: [{ type: "output", expect: "maybe", pattern: "x" }] })), `"expect"`);
});

test("required_passes above runs is rejected", () => {
  assertProblem(makeScenario(validScenario({ runs: 3, required_passes: 4 })), `"required_passes"`);
  assertProblem(makeScenario(validScenario({ required_passes: "most" })), `"required_passes"`);
});

test("runs must be a whole number from 1 to 50", () => {
  assertProblem(makeScenario(validScenario({ runs: 51 })), `"runs"`);
  assertProblem(makeScenario(validScenario({ runs: 2.5 })), `"runs"`);
});

test("a comma inside a tool name is rejected", () => {
  assertProblem(makeScenario(validScenario({ allowed_tools: ["Read,Write"] })), `"allowed_tools"`);
});

test("hidden files must exist and be stored without a dot", () => {
  assertProblem(makeScenario(validScenario({ hidden_files: ["context/sdd.yml"] })), "is not a file");
  assertProblem(
    makeScenario(validScenario({ hidden_files: ["context/.sdd.yml"] }), { "context/.sdd.yml": "x" }),
    "already starts with a dot",
  );
  assertProblem(
    makeScenario(validScenario({ hidden_files: ["sdd.yml"] }), { "sdd.yml": "a", ".sdd.yml": "b" }),
    "would replace an existing file",
  );
});

test("paths that leave the workspace are rejected", () => {
  assertProblem(
    makeScenario(validScenario({ checks: [{ type: "file", path: "../secret", expect: "match", pattern: "x" }] })),
    `"path"`,
  );
  assertProblem(makeScenario(validScenario({ checks: [{ type: "writes-within", paths: ["/etc"] }] })), "must be relative");
  assertProblem(makeScenario(validScenario({ hidden_files: ["a/../b"] })), "hidden_files");
});

test("a symlink in the workspace is rejected", () => {
  const dir = makeScenario(validScenario());
  fs.symlinkSync("/etc/hosts", path.join(dir, "workspace", "hosts"));
  assertProblem(dir, "is a symlink");
});

test("a missing workspace or scenario.json is reported", () => {
  const dir = makeScenario(validScenario());
  fs.rmSync(path.join(dir, "workspace"), { recursive: true });
  assertProblem(dir, "workspace/ folder is missing");
  assertProblem(makeScenario(null), "scenario.json is missing");
  assertProblem(makeScenario("{not json"), "cannot be read as JSON");
});

test("no-writes and writes-within together are a contradiction", () => {
  assertProblem(
    makeScenario(validScenario({ checks: [{ type: "no-writes" }, { type: "writes-within", paths: ["a"] }] })),
    "contradict",
  );
});

test("the folder name must be kebab-case", () => {
  assertProblem(makeScenario(validScenario(), undefined, "Bad_Name"), "kebab-case");
});

test("listScenarios returns folders only, sorted", () => {
  const base = makeTree({ "b-two/": "", "a-one/": "", "README.md": "x" });
  assert.deepEqual(listScenarios(base), [path.join(base, "a-one"), path.join(base, "b-two")]);
  assert.deepEqual(listScenarios(path.join(base, "nope")), []);
});

test("isWithin matches whole path segments only", () => {
  assert.ok(isWithin("a/b", "a/b"));
  assert.ok(isWithin("a/b/c.md", "a/b"));
  assert.ok(!isWithin("a/bc", "a/b"));
  assert.ok(!isWithin("a", "a/b"));
});

test("inputs that would break a live run are rejected before anything starts", () => {
  assertProblem(makeScenario(validScenario({ prompt: "--version" })), `"prompt" must not start with "-"`);
  assertProblem(
    makeScenario(validScenario({ limits: { max_budget_usd: 0.5, batch_budget_usd: 1.5, timeout_seconds: 3601 } })),
    `"limits.timeout_seconds" must be a whole number from 1 to 3600`,
  );
  assertProblem(
    makeScenario(validScenario({ hidden_files: ["sdd.yml", "sdd.yml"] }), { "sdd.yml": "layout: flat\n" }),
    `hidden_files: "sdd.yml" is listed twice`,
  );
  assertProblem(makeScenario(validScenario({ prompt: "/x\u0000y" })), `"prompt" must not contain a NUL byte`);
  assertProblem(makeScenario(validScenario({ model: "son\u0000net" })), `"model" must be a non-empty string without a NUL byte`);
  assertProblem(makeScenario(validScenario({ allowed_tools: ["Re\u0000ad"] })), `none containing a comma or a NUL byte`);
});

test("the scenario file is hashed when it is loaded", () => {
  const dir = makeScenario(validScenario());
  const scenario = loadScenario(dir);
  fs.appendFileSync(path.join(dir, "scenario.json"), "\n");
  assert.match(scenario.fileSha256, /^[0-9a-f]{64}$/);
  assert.notEqual(scenario.fileSha256, loadScenario(dir).fileSha256, "a later edit is not attributed to an earlier load");
});
