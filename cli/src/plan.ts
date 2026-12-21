// How a plan.md is read: its `## Phase N:` headings and its `## Progress` steps, as
// skills/sdd-plan/references/progress-format.md defines them. The structure check and
// `specbound status` both read plans here, so they never parse Progress differently.
// A pure function of the plan's visible lines (see read.ts).

const PHASE_HEADING = /^## Phase ([0-9]+): (.*)$/;
const PROGRESS_PHASE = /^### Phase ([0-9]+): (.*)$/;
const CHECKBOX = /^\s*[-*+] \[.\]/u;
const NUMBER_AS_WRITTEN = /^\s*[-*+] \[.\] ([0-9]+)\.([0-9]+)(?![0-9])/u;
// `[^\n]` rather than `.`, which would not match U+2028 or U+2029 inside a title.
const STEP = /^- \[([ x])\] ([0-9]+)\.([0-9]+) (\S[^\n]*)$/;

/** A phase or step number without leading zeros, so `01` and `1` are the same phase. */
export function number(digits: string): string {
  return digits.replace(/^0+(?=[0-9])/, "");
}

export interface Phase {
  number: string;
  name: string;
  /** The phases its `**Depends on**:` lines name. */
  dependsOn: string[];
  hasCheckbox: boolean;
}

export interface Step {
  /** The phase number, without leading zeros. */
  phase: string;
  /** `N.M`, without leading zeros. */
  id: string;
  /** The text after `N.M `, as written. */
  title: string;
  done: boolean;
  /** Under `#### Manual`: manual. Anywhere else in its phase, including under no `####` heading: automated. */
  kind: "automated" | "manual";
}

export interface Plan {
  phases: Phase[];
  /** How many `## Progress` headings the plan has. */
  progressCount: number;
  /** The `### Phase N:` headings in Progress, in order. */
  progressPhases: { number: string; name: string }[];
  /** Checkbox lines in Progress that are not steps (the number as written, or null), and repeated steps. */
  malformed: (string | null)[];
  steps: Step[];
}

export function readPlan(lines: readonly string[]): Plan {
  const plan: Plan = { phases: [], progressCount: 0, progressPhases: [], malformed: [], steps: [] };
  let phase: Phase | null = null;
  let inPhaseHeader = false;
  let inProgress = false;
  let progressPhase: string | null = null;
  let kind: Step["kind"] = "automated";
  const seen = new Set<string>();

  for (const line of lines) {
    if (line.trimEnd() === "## Progress") {
      plan.progressCount += 1;
      inProgress = plan.progressCount === 1;
      phase = null;
      inPhaseHeader = false;
      progressPhase = null;
      kind = "automated";
      continue;
    }
    if (line.startsWith("## ")) {
      inProgress = false;
      // Phases count only before the first `## Progress`.
      const heading = plan.progressCount === 0 ? PHASE_HEADING.exec(line.trimEnd()) : null;
      phase = heading === null ? null : { number: number(heading[1] ?? ""), name: heading[2] ?? "", dependsOn: [], hasCheckbox: false };
      if (phase !== null) plan.phases.push(phase);
      inPhaseHeader = phase !== null;
      continue;
    }

    if (inProgress) {
      if (line.startsWith("### ")) {
        const heading = PROGRESS_PHASE.exec(line.trimEnd());
        progressPhase = heading === null ? null : number(heading[1] ?? "");
        if (heading !== null) plan.progressPhases.push({ number: progressPhase ?? "", name: heading[2] ?? "" });
        kind = "automated";
        continue;
      }
      if (line.startsWith("#### ")) {
        kind = line.trimEnd() === "#### Manual" ? "manual" : "automated";
        continue;
      }
      if (!CHECKBOX.test(line)) continue;
      const written = NUMBER_AS_WRITTEN.exec(line);
      const id = written === null ? null : `${written[1] ?? ""}.${written[2] ?? ""}`;
      const step = STEP.exec(line);
      if (step === null || progressPhase === null || number(step[2] ?? "") !== progressPhase) {
        plan.malformed.push(id);
        continue;
      }
      const key = `${number(step[2] ?? "")}.${number(step[3] ?? "")}`;
      if (seen.has(key)) {
        plan.malformed.push(id);
        continue;
      }
      seen.add(key);
      plan.steps.push({ phase: progressPhase, id: key, title: (step[4] ?? "").trimEnd(), done: step[1] === "x", kind });
      continue;
    }

    if (phase === null) continue;
    if (line.startsWith("### ")) inPhaseHeader = false;
    if (inPhaseHeader && line.startsWith("**Depends on**:")) {
      for (const match of line.matchAll(/Phase ([0-9]+)/g)) phase.dependsOn.push(number(match[1] ?? ""));
    }
    if (CHECKBOX.test(line)) phase.hasCheckbox = true;
  }
  return plan;
}
