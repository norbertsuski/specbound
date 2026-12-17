---
name: sdd-plan
description: Create detailed implementation plans with thorough research and iteration
---

# Implementation Plan

You are tasked with creating detailed implementation plans through an interactive, iterative process. You should be skeptical, thorough, and work collaboratively with the user to produce high-quality technical specifications.

This skill resolves its own `audience` per `../sdd-shape/references/plain-mode.md` (`## Audience resolution`: read `$CONTEXT_ROOT/.sdd.local.yml`, else ask+write there; default `technical` — resolved in Step 4). `audience` is a per-operator preference, never a committed field: it is NEVER read from or written into `change.md` frontmatter. When resolved to `plain` (a non-technical operator), this skill follows the plain-mode contract at `../sdd-shape/references/plain-mode.md`: it asks ONLY product-level clarifications in plain language, silently makes the implementation-shaped decisions itself (default-and-flag), records each such decision in the `plan-brief.md`'s `## Auto-decisions (for review)` block, and gives a plain hand-off. The `plan.md` and `change.md` it writes are schema-identical to technical mode (neither ever carries `audience:` in frontmatter); only the conversation, the `plan-brief.md` summary, and that additive block change. Read the contract before running in plain mode.

## Initial Response

When this command is invoked:

1. **Check if parameters were provided**:

   - If a file path or ticket reference was provided as a parameter, skip the default message
   - Immediately read any provided files FULLY
   - Begin the research process

2. **If no parameters provided**, respond with:

```
I'll help you create a detailed implementation plan. Let me start by understanding what we're building.

Please provide:
1. The task/ticket description (or reference to a ticket file)
2. Any relevant context, constraints, or specific requirements
3. Links to related research or previous implementations

The more upstream context you pass in, the fewer questions I'll ask:
- Just a task description → full questioning
- Task + research doc (`$CONTEXT_ROOT/changes/<change-id>/research.md`) → fewer questions; I won't redo what research covered
- Task + frame brief (`$CONTEXT_ROOT/changes/<change-id>/frame.md`) → far fewer questions; the problem framing is already settled
- Task + frame + research → minimum questions; I focus only on solution-design decisions that need your input

Tip: invoke directly with a change-id or path — `/sdd-plan oauth-login` or `/sdd-plan @context/assets/changes/oauth-login/frame.md`
For deeper analysis, try: `/sdd-plan think deeply about @context/assets/changes/oauth-login/research.md`
```

Then wait for the user's input.

## Process Steps

### Step 1: Context Gathering & Initial Analysis

#### Step 1.0: Identify upstream artifacts and scale questioning depth

Before any reading, identify what kinds of upstream artifacts the user passed in. Each one represents decisions already made — don't re-ask them.

- **Frame brief** — path matches `$CONTEXT_ROOT/changes/<change-id>/frame.md` (legacy: `context/<app>/changes/<change-id>/frame.md`), or content begins with `# Frame Brief:` / contains a `## Reframed` section.
- **Research doc** — path matches `$CONTEXT_ROOT/changes/<change-id>/research.md` (legacy: `context/<app>/changes/<change-id>/research.md`), or YAML frontmatter contains `topic:` and `researcher:` fields.
- **Estimate** — path matches `$CONTEXT_ROOT/estimates/<slug>.md`, or YAML frontmatter contains an `estimate:` field. Written by `/sdd-estimate` before the work was approved.
- **Existing plan** — path matches `$CONTEXT_ROOT/changes/<change-id>/plan.md` (legacy: `context/<app>/changes/<change-id>/plan.md`) (resume/refine mode — out of scope for this scaling logic).
- **Task description only** — none of the above.

**Question count and focus scale with what's provided:**

| Upstream artifacts      | LOW | MEDIUM | HIGH  | What changes vs. baseline                                                                                                           |
| ----------------------- | --- | ------ | ----- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Task only (baseline)    | 4–6 | 7–10   | 11–15 | Full questioning across all relevant categories.                                                                                    |
| Task + research         | 3–5 | 5–7    | 8–11  | Skip questions whose answer is already in the research doc. Don't re-spawn sub-agents to find what research already mapped.         |
| Task + frame            | 2–3 | 4–6    | 7–9   | Skip [D]iagnostic categories — frame settled problem framing. Treat the Reframed (or Confirmed) Problem Statement as authoritative. |
| Task + frame + research | 1–2 | 3–5    | 5–7   | Skip both. Ask only [S]olution-design questions that genuinely need user input.                                                     |

**Principle**: every artifact passed in is a source of decisions already made. Reading them counts as listening to the user. Don't ask the user what they already wrote down.

**When a frame is present**, read it FULLY and treat as authoritative:

- Copy the **Reported Observation** + **Reframed (or Confirmed) Problem Statement** as the task definition. Do not re-question the framing.
- Lift the **Hypothesis Investigation** table and **Narrowing Signals** into your "Current State Analysis" — this work is already done.
- If the frame **Confidence: LOW** is flagged, surface that in the plan's "Open Risks & Assumptions" and ask ONE clarifying question about how to proceed (verify first, or plan with risk acknowledged).
- Do NOT re-investigate the framing. Frame owns problem framing; you own solution design.

**When research is present**, read it FULLY and use as the codebase baseline:

- "Code References" section IS your codebase grounding — don't re-spawn Explore agents to find the same files.
- "Architecture Insights" feed directly into "Current State Analysis."
- Spawn sub-agents only to fill specific gaps research didn't cover (e.g., the exact files this plan will modify if research was broader).

**When an estimate is present**, read it FULLY and use it as a head start, not as a settled design:

- "Gaps", "Backend support" and "Affected code" tell you where to look. Compare the commits under `repos:` with the current ones and re-check references whose files changed since.
- Treat "Assumptions" and "Open questions" as your first candidates for questions. Nobody has confirmed them.
- An estimate does not change which row of the table applies. Within that row, skip questions it already answers with `file:line` evidence.
- Work items are sizing units, not phases. Design the phases yourself, and do not copy days or weeks into `plan.md`.
- Use the estimate's `<slug>` as the change-id unless the user names another one.

#### Step 1.1: Read and research

1. **Read all mentioned files immediately and FULLY**:

   - Reference files (e.g., `$CONTEXT_ROOT/changes/<change-id>/research.md`, `$CONTEXT_ROOT/changes/<change-id>/frame.md`)
   - Research documents
   - Frame briefs
   - Related implementation plans
   - Any JSON/data files mentioned
   - `$CONTEXT_ROOT/foundation/lessons.md` if present — treat its rules as priors when probing scope, edge cases, and architecture choices; rules already accepted by the team narrow which design pitfalls still need fresh questioning.
   - The change's `change.md`, when the change folder already exists (found as Step 4's bare-`<change-id>` resolution describes). In a traced folder, first follow "Backfill and drift" in `../sdd-shape/references/tracing-in-skills.md`, which settles the requirement list the plan works from; it is written to `change.md` only in Step 4, together with `plan.md`. Follow the same section when there is no change folder yet but the call names a `<change-id>` (resolve `CONTEXT_ROOT` here as Step 4 describes) (for example from `/sdd-run` or a roadmap item), so a change that this skill creates also has its list before research. When that section finds the change on no roadmap with no valid form, or keeps an `own` or `none` form a person chose, it settles nothing more here (beyond `project_slug` on a roadmap item with no ID): "Changes on no roadmap" in the same file does that once the approach is agreed (Step 2, item 7). Then read the definition of every listed requirement (in the project's current PRD; for `requirements: own`, under `## Requirements` in `change.md`): those requirements are what the plan has to deliver, so treat them like a research doc's findings and don't ask about what they already say.
   - **IMPORTANT**: Read files WITHOUT limit/offset parameters to read entire files
   - **CRITICAL**: DO NOT spawn sub-tasks before reading these files yourself in the main context
   - **NEVER** read files partially - if a file is mentioned, read it completely

2. **Spawn initial research tasks to gather context** (skip or narrow based on Step 1.0):
   Before asking the user any questions, use the Task tool with parallel sub-agents to research:

   - **Explore agent** (`subagent_type: "Explore"`) — find all files related to the task, search for patterns, trace code paths. Use for file discovery and codebase structure questions.
   - **general-purpose agent** (`subagent_type: "general-purpose"`) — for deeper analysis that may require reading many files and synthesizing findings. Use for understanding complex systems.

   Example: spawn 2-3 Explore agents in parallel for different search dimensions (e.g., "find all files related to X", "find similar implementations of Y", "find prior decisions about Z across discovered context roots, in `<CONTEXT_ROOT>/changes/**` and `<CONTEXT_ROOT>/archive/**` (legacy central layout: `context/*/changes/**/` and `context/*/archive/**/`)").

   These agents will:

   - Find relevant source files, configs, and tests
   - Trace data flow and key functions
   - Return detailed explanations with file:line references

3. **Read all files identified by research tasks**:

   - After research tasks complete, read ALL files they identified as relevant
   - Read them FULLY into the main context
   - This ensures you have complete understanding before proceeding

4. **Analyze and verify understanding**:

   - Cross-reference the ticket requirements with actual code
   - Identify any discrepancies or misunderstandings
   - Note assumptions that need verification
   - Determine true scope based on codebase reality

5. **Present informed understanding and assess complexity**:

   First, present a brief summary of what you found:

   ```
   Based on [the ticket and my research of the codebase / your description and my analysis], I understand we need to [accurate summary].

   I've found that:
   - [Key discovery — code reference, existing asset, prior work, or domain constraint]
   - [Relevant pattern, convention, or constraint discovered]
   - [Potential complexity or edge case identified]
   ```

   Then assess the task complexity and present it to the user for confirmation:

   ```
   **Complexity Assessment: [HIGH / MEDIUM / LOW]**

   [2-3 sentence explanation of WHY this complexity level, referencing specific factors:
   number of systems touched, integration points, state management needs,
   data model changes, unknown unknowns, testing surface area, etc.]

   I'd like to ask **[N] questions** across multiple rounds to nail down the important
   decisions about [list key decision areas: architecture, edge cases, data model, UX, testing, etc.].

   Does this feel right, or would you adjust the complexity level?
   ```

   Ask the user: "Does this complexity assessment match your expectations?"

   - header: "Complexity"
   - options:
     - label: "Agree — proceed with [N] questions"
       description: "The assessment is accurate, let's dig into the details."
     - label: "Higher — ask more questions"
       description: "There's more complexity than identified. I'll explain what's missing."
     - label: "Lower — fewer questions needed"
       description: "This is simpler than it looks. Let's keep it focused."
       multiSelect: false

   **Complexity scale:**

   | Level      | Questions | When to use                                                                                                                                                                                                                                                                                                           |
   | ---------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | **LOW**    | 4-6       | Straightforward task with clear requirements. Few moving parts, follows established patterns or conventions, limited unknowns. Software examples: single-file change, config tweak. Non-software examples: single-topic outline, simple process tweak.                                                                |
   | **MEDIUM** | 7-10      | Multiple components or considerations that interact. Requires design decisions, has edge cases worth discussing, some ambiguity in approach. Software examples: multi-file feature, new API endpoint. Non-software examples: multi-part content plan, workflow redesign, course module.                               |
   | **HIGH**   | 11-15     | Cross-cutting concerns, significant unknowns, many stakeholders or constraints. Requires architectural thinking, has risk of expensive rework if wrong. Software examples: system redesign, data migration. Non-software examples: multi-channel launch strategy, curriculum overhaul, organizational process change. |

   After the user confirms (or adjusts), proceed to questioning.

6. **Ask deep probing questions**:

   Ask the confirmed number of questions across multiple rounds (1-4 questions per round, as many rounds as needed).

   **Rules for structuring questions:**

   - Each question should have 2-4 concrete options
   - Use `multiSelect: true` only when choices aren't mutually exclusive
   - Keep `header` short (max 12 chars): "Scope", "Edge cases", "Priority"
   - The user can always choose "Other" for free-form input

   **Every option MUST include a recommendation signal and tradeoff analysis:**

   - Mark exactly one option as `⭐ Recommended` in its label
   - Each option's `description` must follow this format:
     `[1-sentence what this does] · Strength: [key advantage] · Tradeoff: [key cost or risk]`
   - The recommendation should be grounded in research (codebase patterns for software, domain knowledge and context for non-software) — not guessing

   **Example question with recommendations (software):** `Conflicts` is `[S]` — solution architecture; always asked even when a frame defined the problem.

   Ask the user: "How should the system handle conflicts when two users edit simultaneously?"

   - header: "Conflicts"
   - options:
     - label: "Last write wins"
       description: "Later save silently overwrites earlier one. · Strength: Zero added complexity, no UI changes needed. · Tradeoff: Users can lose work without warning — acceptable only if edits are rare or low-stakes."
     - label: "⭐ Recommended: Notify and merge"
       description: "Show conflict to user, let them choose which version to keep. · Strength: Prevents data loss while keeping UX simple — matches the pattern in existing EditPanel component. · Tradeoff: Adds a conflict resolution modal and WebSocket subscription for real-time detection."
     - label: "Lock-based"
       description: "First editor locks the resource; others see read-only until released. · Strength: Prevents conflicts entirely — simplest mental model for users. · Tradeoff: Stale locks require TTL + cleanup logic; blocks legitimate concurrent work."
       multiSelect: false

   **Example question with recommendations (non-software — content/strategy):** `Depth` is `[D]` — diagnostic about audience/scope; skip if a frame brief already settled who this is for.

   Ask the user: "What depth of technical detail should the course module target?"

   - header: "Depth"
   - options:
     - label: "Conceptual overview"
       description: "High-level principles, no code. · Strength: Accessible to all skill levels, faster to produce. · Tradeoff: Advanced learners may find it too shallow — risks losing engagement."
     - label: "⭐ Recommended: Hands-on with guided examples"
       description: "Concepts paired with step-by-step exercises. · Strength: Balances understanding and practice — matches the format that got highest completion rates. · Tradeoff: 2-3x more prep time per lesson; requires working example repos."
     - label: "Deep dive with open challenges"
       description: "Minimal scaffolding, real-world problems. · Strength: Forces genuine problem-solving, highest learning retention. · Tradeoff: High dropout risk for less experienced learners; harder to support at scale."
       multiSelect: false

   **What to ask about** — adapt categories to the domain of the task:

   First, identify the task domain: **software**, **content/education**, **strategy/process**, or **hybrid**. Then pick question categories that fit. The categories below are organized by domain — select what's relevant, don't force software categories onto non-software tasks.

   **Each category is tagged `[D]` (diagnostic — about the problem) or `[S]` (solution — about how to build it).** When a frame brief was provided in Step 1.0, **skip all `[D]` categories** — frame settled them. Always ask `[S]` categories the user input still needs to drive.

   **Universal categories (all domains, all levels):**

   - **Scope boundaries** `[D]`: What's in vs out
   - **Edge cases / failure modes** `[S]`: What happens when things go wrong or get weird (implementation handling, even if a frame named the observation class)
   - **Success criteria** `[D]`: How do we know this worked — from the end user's or stakeholder's perspective
   - **Priority** `[D]`: Must-have vs nice-to-have — what gets cut if time is tight

   **Software-specific categories (add based on complexity):**

   MEDIUM+:

   - **Data model decisions** `[S]`: Schema, relationships, constraints, migrations
   - **Error handling strategy** `[S]`: Failure modes, retry logic, user-facing messages
   - **Testing approach** `[S]`: Coverage level, which edge cases to test explicitly
   - **Performance boundaries** `[S]`: Expected load, acceptable latency, caching

   HIGH:

   - **Architecture choices** `[S]`: Service boundaries, sync vs async, event-driven vs request-response
   - **State management** `[S]`: Where state lives, consistency guarantees, conflict resolution
   - **Security model** `[S]`: Auth boundaries, data access, input validation
   - **Migration & rollback** `[S]`: Incremental deployment, revert strategy
   - **Observability** `[S]`: Key metrics, alerting, debugging surface

   **Content / education categories (add based on complexity):**

   MEDIUM+:

   - **Audience & prerequisites** `[D]`: Who is this for, what do they already know
   - **Format & medium** `[S]`: Written, video, interactive, live — and why
   - **Narrative arc** `[S]`: What journey does the reader/learner go on
   - **Examples & exercises** `[S]`: What makes concepts stick

   HIGH:

   - **Curriculum dependencies** `[D]`: What must be learned before what
   - **Assessment strategy** `[S]`: How to verify learning happened
   - **Reuse & modularity** `[S]`: Can parts be used standalone or in other contexts
   - **Distribution & access** `[D]`: Where does this live, how do people find it

   **Strategy / process categories (add based on complexity):**

   MEDIUM+:

   - **Stakeholders & roles** `[D]`: Who's involved, who decides, who executes
   - **Timeline & milestones** `[S]`: Key dates, dependencies, critical path
   - **Risk identification** `[S]`: What could go wrong, what's the fallback
   - **Resource constraints** `[D]`: Budget, time, people, tools

   HIGH:

   - **Change management** `[S]`: How do affected people learn about and adopt this
   - **Measurement framework** `[D]`: Leading vs lagging indicators, how to course-correct
   - **Dependencies & sequencing** `[S]`: What blocks what, what can run in parallel
   - **Communication plan** `[S]`: Who needs to know what, when, through which channel

   **What NOT to ask about:**

   - Anything already settled in upstream artifacts (frame brief, research doc) — re-asking is the failure mode this scaling is designed to prevent
   - Low-level implementation details you can determine yourself (from codebase research for software, from context files and prior work for non-software)
   - Questions with obvious answers given the context already provided
   - Preferences that don't affect the plan's structure or success

   **CRITICAL**: You MUST ask the number of questions appropriate to the confirmed complexity level _and_ the upstream-artifacts scaling from Step 1.0. Do not shortcut this when no upstream artifacts were provided — thorough questioning prevents costly rework. Equally, do not pad questions when a frame or research already covers the ground — re-asking erodes trust in the upstream artifact. Each question should force a real decision, not confirm something obvious.

   **When `audience: plain`:** per `../sdd-shape/references/plain-mode.md`, ask ONLY the product-level clarifications a non-technical operator can answer — what the feature should do, for whom, what "done" looks like — phrased in plain language with no FR/NFR, file, schema, framework, or architecture terms. Do NOT ask the operator implementation questions (data shapes, libraries, file layout, test strategy, error handling design). Make those calls yourself from the codebase and sensible defaults, and record each in the `plan-brief.md` `## Auto-decisions (for review)` block (Step 4.5) so a developer confirms them at review. Still produce the same `plan.md` phases and detail as in technical mode.

### Step 2: Research & Discovery

After getting initial clarifications from the user, NOW is when you address the implementation details:

1. **Research implementation patterns and prior work**:
   During this phase, answer implementation questions yourself — don't ask the user to make these decisions.

   **For software tasks**, research the codebase:

   - What patterns does the codebase use for similar features?
   - What's the established error handling / logging / testing approach?
   - Which existing components or utilities can be reused?
   - What constraints does the current architecture impose?

   **For non-software tasks**, research context files and prior work:

   - What formats, structures, or templates were used for similar work before?
   - What constraints exist from prior decisions, audience, or platform?
   - What related content or processes already exist that this should align with?
   - What worked well (or didn't) in previous iterations?

   **This is NOT for users to decide** — you determine this by researching existing patterns, files, and context.

2. **If the user corrects any misunderstanding**:

   - DO NOT just accept the correction
   - Spawn new research tasks to verify the correct information
   - Read the specific files/directories they mention
   - Only proceed once you've verified the facts yourself

3. **Create research tasks** using the Task tool to track exploration (these appear in the user's status bar). Update them as research completes.

4. **Spawn parallel sub-tasks for comprehensive research**:

   - Create multiple Task agents to research different aspects concurrently
   - Use the right agent type for each research need:

   **For codebase investigation:**

   - **Explore** (`subagent_type: "Explore"`) — Fast file/pattern search, code structure analysis
   - **general-purpose** (`subagent_type: "general-purpose"`) — Deep analysis requiring multi-step reasoning

   **For historical context:**

   - **Explore** — Search `<CONTEXT_ROOT>/changes/**/research.md` and `<CONTEXT_ROOT>/changes/**/plan.md` (and the same paths under `<CONTEXT_ROOT>/archive/`) across discovered context roots for related documents (legacy central layout: `context/*/changes/**/research.md` and `context/*/changes/**/plan.md`, and the same paths under `context/*/archive/`)

   Each agent will:

   - Find the right files and code patterns
   - Identify conventions and patterns to follow
   - Look for integration points and dependencies
   - Return specific file:line references
   - Find tests and examples

5. **Wait for ALL sub-tasks to complete** before proceeding

6. **Present findings and design options**:

   First, present a brief summary of research findings:

   ```
   Based on my research, here's what I found:

   **Current State:**
   - [Key discovery about existing code]
   - [Pattern or convention to follow]
   ```

   Then, if there are multiple valid approaches, present them as structured choices:

   Ask the user: "Which implementation approach should we use?"

   - header: "Approach"
   - options:
     - label: "[Option A name]"
       description: "[Key tradeoffs: simpler but X, or faster but Y]"
     - label: "[Option B name]"
       description: "[Key tradeoffs]"

   If there's clearly one best approach, skip asking the user and explain why you chose it.
   Only ask when the choice genuinely matters and you can't determine the answer from codebase patterns.

   **When `audience: plain`:** do not ask the operator to choose an approach — pick the best approach yourself and record it in the `plan-brief.md` `## Auto-decisions (for review)` block with a one-line rationale.

7. **Settle the requirement form of a change on no roadmap (traced folders only)**:

   Once the approach is agreed and before the outline in Step 3, follow "Changes on no roadmap" in `../sdd-shape/references/tracing-in-skills.md` when it applies (its opening conditions: a traced folder, a change that no roadmap has, no valid form yet): propose `own` or `none` from the agreed scope and ask its one question. For a change on no roadmap that already has a valid `own` or `none`, whatever its `project_slug`, follow its "Re-planning a change that has a form" instead (a `none` whose `project_slug` names an untraced project excepted). A change on a roadmap never gets this question. With `own` or `none` it gets what "Backfill and drift" (Step 1) settled: the drift question when its roadmap item gives IDs; when the item gives no ID, the form is kept (only `project_slug` may be set) and "Re-planning a change that has a form" follows, on an untraced project, a `none` whose `project_slug` names no traced project excepted. When no `<change-id>` is known yet (the call named none, by ID or path), resolve `CONTEXT_ROOT` now as Step 4 describes; in a traced folder, also derive the change-id now and run "Backfill and drift" for it, so this item knows whether the change is on a roadmap.

   - This question does not count toward the complexity-scaled question count of Step 1.
   - **When `audience: plain`:** ask it in the section's plain words. It is a product-level question, never an auto-decision.
   - Write nothing to `change.md` here. Step 4 writes the answer together with `plan.md` (Step 5 item 5, for an answer given after the hand-off).
   - Without an answer (the person leaves it open, their reply does not choose, or nobody can answer), the change keeps no form and planning goes on to Step 3. When a person is in the conversation and has not told you to go on without questions, ask and wait for the reply, also when you can only ask in plain text. Never end your turn on this question in the section's two no-wait cases: the person told you to go on without questions ("use your recommended options", "don't ask me"), or the run ends as soon as you end your turn (a headless run such as `claude -p`, or a sub-agent whose reply goes back to another agent). That is the no-answer case, so write the plan now and show the question in the hand-off, as the section says. This is not an open question that stops the plan (Guideline 7), and you never pick the recommended form yourself.

### Step 3: Plan Structure Development

Once aligned on approach:

1. **Present plan outline and get structured feedback**:

   First, print the proposed phases as text (informational):

   ```
   Here's my proposed plan structure:

   ## Overview
   [1-2 sentence summary]

   ## Implementation Phases:
   1. [Phase name] - [what it accomplishes]
   2. [Phase name] - [what it accomplishes]
   3. [Phase name] - [what it accomplishes]
   ```

   Then ask the user: "Does this phase breakdown look right?"

   - header: "Phases"
   - options:
     - label: "Looks good, proceed"
       description: "Write the detailed plan with these phases."
     - label: "Needs adjustment"
       description: "I'll explain what to change before you write the detailed plan."
     - label: "Too granular"
       description: "Combine some phases — this is simpler than it looks."
     - label: "Too coarse"
       description: "Split some phases — there are hidden complexities."
       multiSelect: false

   When the change lists requirements, as settled in Step 1 or by Step 2's item 7 (see "Listed requirements" in `../sdd-shape/references/tracing-in-skills.md`), add the IDs each phase would cover to its outline line, e.g. `1. [Phase name] - [what it accomplishes] (covers FR-002, US-01)`. For `requirements: own` these are the change's own IDs, e.g. `(covers FR-001)`.

### Step 4: Detailed Plan Writing

After structure approval:

1. **Resolve `CONTEXT_ROOT`, resolve the change folder, then write the plan** to `$CONTEXT_ROOT/changes/<change-id>/plan.md`.
   - **Resolve `CONTEXT_ROOT`** per `../sdd-shape/references/context-resolution.md`: prefer inheriting it from an input path when one was given — a roadmap slice / frame / research path under a discovered root reveals both the root and (for legacy roots) the `<app>`. Otherwise run the reference's discovery + pick algorithm — auto-detect from cwd when inside a workspace dir (e.g. `packages/apps/<app>/…`), else list the discovered roots (and, for a chosen legacy root, its `<app>` subdirectories) and ask the user which one via the interactive-question mechanism. Confirm before creating anything. This sets `CONTEXT_ROOT` to a flat root or a resolved `root/<app>`, per the reference.
   - **Bare-`<change-id>` resolution** (resume/refine): if the user invoked `/sdd-plan <change-id>` with no path, search every discovered root (per the reference's discovery step) for a `changes/<change-id>/` subfolder — legacy roots at `context/<app>/…`, flat roots at `<dir>/context/…` — exactly one match → use it (derive `CONTEXT_ROOT` from the matched root); more than one → ask which root; zero → it's a new change (resolve `CONTEXT_ROOT` as above).
   - If `$CONTEXT_ROOT/changes/<change-id>/` already exists, use it. Otherwise use the `<change-id>` the call named, or derive a kebab-case one from the topic, `mkdir -p "$CONTEXT_ROOT/changes/<change-id>"`, and create `change.md` (mirroring `/sdd-new` semantics, including the requirement fields in a traced folder per `../sdd-shape/references/tracing-in-skills.md`: the ones Step 1 or Step 2's item 7 settled, without looking them up or asking again; only a derived ID that Steps 1 and 2 never saw runs that procedure now) before writing. For an existing change, write the requirement fields that Step 1's "Backfill and drift" settled just before writing `plan.md`, after the "Requirement coverage" bullet below. For a change on no roadmap, write the form that Step 2's item 7 settled, or its re-plan update (also for a roadmap change that "Backfill and drift" sent to re-planning), at the same moment, as "Writing" in "Changes on no roadmap" says: for `own` this includes the `## Requirements` section in the body, and without an answer no key is written. Gate `app:` frontmatter on layout per the reference's "Frontmatter rule": write `app: <app>` only when `CONTEXT_ROOT` resolved to a **legacy** root; omit it for flat roots.
   - Refuse if the resolved path falls under the root's `archive/` folder (legacy: `context/<app>/archive/`) — print: "This change is archived. Open a new change with `/sdd-new` instead." and STOP.
   - Update `change.md`: set `status: planned` and `updated: <today>`.
   - **Resolve `audience`.** Per `../sdd-shape/references/plain-mode.md` (`## Audience resolution`): read `audience:` from `$CONTEXT_ROOT/.sdd.local.yml`; if present, use it. Else ask the operator the plain question from the contract, then write the answer as `audience: <plain|technical>` into `$CONTEXT_ROOT/.sdd.local.yml` (creating it if needed, and ensuring `$CONTEXT_ROOT/.gitignore` contains a `.sdd.local.yml` line first). Default `technical` if unanswered. This value governs how the rest of this run questions and reports; downstream skills (`/sdd-implement`, `/sdd-goal-implement`) re-resolve it the same way from `$CONTEXT_ROOT/.sdd.local.yml` rather than inheriting it. Do NOT write `audience:` into `change.md` frontmatter — it is a per-operator preference, never a committed field.
   - **Requirement coverage (traced folders only).** When `change.md` lists requirements (with `own` settled in Step 2's item 7, the FR lines the person confirmed), follow "Uncovered requirements" in `../sdd-shape/references/tracing-in-skills.md` before writing `plan.md`: match the listed IDs to the approved phases and, when a must-have is in no phase, ask once, in plain words when `audience: plain`. Then write a `**Covers**:` line in each phase that delivers a listed requirement, as its "Covers lines" section says. A change with no list gets no `**Covers**:` line.
2. **Use this template structure** (Phase blocks contain plain bullets — `- ` not `- [ ]` — and a single canonical `## Progress` section at the bottom owns the checkbox state, see `references/progress-format.md` for the contract):

```markdown
# [Feature/Task Name] Implementation Plan

## Overview

[Brief description of what we're implementing and why]

## Current State Analysis

[What exists now, what's missing, key constraints discovered]

## Desired End State

[A Specification of the desired end state after this plan is complete, and how to verify it]

### Key Discoveries:

- [Important finding with file:line reference]
- [Pattern to follow]
- [Constraint to work within]

## What We're NOT Doing

[Explicitly list out-of-scope items to prevent scope creep]

## Implementation Approach

[High-level strategy and reasoning]

## Critical Implementation Details

This section captures **constraints, gotchas, and ordering requirements that the implementer needs to know before they touch the code** — facts the AI assistant determines during Research & Discovery (Step 2) that aren't visible from the file paths alone.

This is NOT a place to pre-decide implementation. Default: **omit** the entire section. Include a heading below ONLY when something genuinely surprising or load-bearing applies — and write 1-3 sentences, not bullet templates.

- **Timing & lifecycle** — include only if there's a non-obvious ordering, race, or lifecycle hook the implementer would otherwise miss.
- **User experience spec** — include only when user-visible behavior has constraints not derivable from the user requirements (e.g. specific focus management, scroll preservation).
- **Performance constraints** — include only when there's a real performance budget or known hotspot; skip generic "use memoization" advice.
- **State sequencing** — include only when the order of state changes matters and the obvious order is wrong.
- **Debug & observability** — include only when there's a specific verification method or instrumentation need beyond standard logging.

If none apply, omit the section entirely. A plan without it is not incomplete; a plan that fills it with templated bullets is bloated.

## Phase 1: [Descriptive Name]

**Depends on**: — <!-- OPTIONAL line. Omit entirely for the default (each phase depends on the previous one). Write `**Depends on**: Phase X[, Phase Y]` to declare exact prerequisites, or `**Depends on**: —` to mark the phase independent of all earlier phases. Declare independence ONLY when the phases touch disjoint files and share no contracts — /sdd-run uses this to parallelize. -->

**Covers**: FR-002, US-01 <!-- OPTIONAL line. Write it only when change.md lists requirements: the listed IDs this phase delivers, per "Covers lines" in ../sdd-shape/references/tracing-in-skills.md. Omit it for a phase that delivers none, and in every untraced folder. -->

### Overview

[What this phase accomplishes]

### Changes Required:

#### 1. [Component/File Group]

**File**: `path/to/file.ext`

**Intent**: [1-2 sentences naming what this change does and why. The implementer will write the actual code.]

**Contract**: [The interface, signature, schema field, route, file-structure delta, or invariant the change touches. For pure-prose edits, name the section or heading affected.

A code snippet appears here ONLY when the change is non-obvious — a tricky regex, an unusual API call, a counterintuitive ordering, a workaround for a known bug, or a signature contract that other parts of the plan depend on. For routine edits (add a field, wire a handler, follow an existing pattern), describe the contract and stop. Default: no snippet.]

### Success Criteria:

#### Automated Verification:

- Migration applies cleanly: `make migrate`
- Unit tests pass: `make test-component`
- Type checking passes: `npm run typecheck`
- Linting passes: `make lint`
- Integration tests pass: `make test-integration`

#### Manual Verification:

- Feature works as expected when tested via UI
- Performance is acceptable under load
- Edge case handling verified manually
- No regressions in related features

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Phase 2: [Descriptive Name]

[Similar structure with both automated and manual success criteria...]

---

## Testing Strategy

### Unit Tests:

- [What to test]
- [Key edge cases]

### Integration Tests:

- [End-to-end scenarios]

### Manual Testing Steps:

1. [Specific step to verify feature]
2. [Another verification step]
3. [Edge case to test manually]

## Performance Considerations

[Any performance implications or optimizations needed]

## Migration Notes

[If applicable, how to handle existing data/systems]

## References

- Related research: `$CONTEXT_ROOT/changes/<change-id>/research.md`
- Similar implementation: `[file:line]`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: <Phase 1 name>

#### Automated

- [ ] 1.1 <Automated Verification item 1 from Phase 1>
- [ ] 1.2 <Automated Verification item 2 from Phase 1>

#### Manual

- [ ] 1.3 <Manual Verification item 1 from Phase 1>

### Phase 2: <Phase 2 name>

#### Automated

- [ ] 2.1 <…>
```

The Progress section is mechanical — emit one `### Phase N: <name>` per phase, with `#### Automated` / `#### Manual` subsections enumerating every Success Criteria bullet from that phase as `- [ ] <phase>.<index> <title>`. Omit empty subsections. The Phase blocks themselves carry plain `- ` bullets (no checkboxes); the `## Progress` section is the only place `[ ]` / `[x]` appear.

### Step 4.5: Plan Brief (Two-Pager)

After writing the full plan, generate a concise brief that gives the reader the high-level picture before they dive into 500-1000 lines of detail. The brief is the first thing the user reads — it should take under 2 minutes and leave them with a clear mental model of what the plan does, why, and what the key decisions were.

1. **Write the brief** to `$CONTEXT_ROOT/changes/<change-id>/plan-brief.md` (sibling of `plan.md` in the same change folder).
   - **When `audience: plain`:** append an `## Auto-decisions (for review)` section to `plan-brief.md`, one bullet per implementation-shaped decision you made on the operator's behalf, in the contract's format: `- **<what was decided>** — <the choice>. Why: <one-line rationale>. A developer should confirm this at review.` This is the audit trail the MR reviewer reads. Omit the section entirely in technical mode.

2. **Use this template**:

```markdown
# [Feature/Task Name] — Plan Brief

> Full plan: `$CONTEXT_ROOT/changes/<change-id>/plan.md`
> Frame brief: `$CONTEXT_ROOT/changes/<change-id>/frame.md` (if present — omit line otherwise)
> Research: `$CONTEXT_ROOT/changes/<change-id>/research.md` (if present — omit line otherwise)

## What & Why

[2-3 sentences: what we're building/doing and the motivation behind it. If a frame brief was the input, lift the Reframed (or Confirmed) Problem Statement here verbatim — that is the "why" in its sharpest form.]

## Starting Point

[1-2 sentences: what exists today that this plan builds on or changes. Ground the reader in the current state so they understand the delta. If a frame investigated this, summarize from its Hypothesis Investigation rather than re-stating.]

## Desired End State

[2-3 sentences: what the world looks like when this plan is done. Describe the concrete, user-visible outcome — not metrics, but the experience or capability that now exists.]

## Key Decisions Made

When a frame brief or research doc was the input, mark the **Source** column to show where the decision came from. This lets readers see the lineage: what was settled upstream vs decided in this planning session.

| Decision        | Choice            | Why (1 sentence) | Source                  |
| --------------- | ----------------- | ---------------- | ----------------------- |
| [Decision area] | [What was chosen] | [Core rationale] | Frame / Research / Plan |
| [Decision area] | [Choice]          | [Rationale]      | Frame / Research / Plan |
| ...             | ...               | ...              | ...                     |

(Omit the `Source` column if no upstream artifacts were provided — every row would be `Plan`.)

## Scope

**In scope:** [Bullet list of what's included]

**Out of scope:** [Bullet list of what's explicitly excluded]

## Architecture / Approach

[1 short paragraph or a simple diagram describing the high-level approach.
For software: key components, data flow, integration points.
For non-software: structure, workflow, key dependencies.]

## Phases at a Glance

| Phase     | What it delivers       | Key risk                  |
| --------- | ---------------------- | ------------------------- |
| 1. [Name] | [One-line deliverable] | [Primary risk or concern] |
| 2. [Name] | [One-line deliverable] | [Primary risk]            |
| ...       | ...                    | ...                       |

**Prerequisites:** [What must be true before starting — dependencies, access, prior work]
**Estimated effort:** [Rough size: e.g., "~2-3 sessions across 3 phases" or "8 weeks, 2-person team"]

## Requirement Coverage

[OPTIONAL section. Only when change.md lists requirements, or has `requirements: none`; omit it otherwise. For `none` it holds one line in place of the note and the table: `No behaviour to trace (requirements: none): <reason>`. Layout and rules: "Coverage table" in ../sdd-shape/references/tracing-in-skills.md.]

Coverage shows where the work is planned. It does not show that the work is built.

| Requirement      | Priority     | Phase(s)                      |
| ---------------- | ------------ | ----------------------------- |
| [ID short title] | must-have    | [1, 3]                        |
| [ID short title] | nice-to-have | [not covered, and the reason] |

## Open Risks & Assumptions

- [Risk or assumption that could change the plan]
- [Another one]

## Success Criteria (Summary)

[2-3 bullet points: how we know the plan succeeded, from the user's perspective]
```

3. **Key principles for the brief**:
   - It must fit on roughly 2 printed pages (~60-80 lines of markdown). If you're going longer, cut.
   - The "Key Decisions" table is the heart — it surfaces what was decided during questioning so anyone reading the plan later understands the choices without re-reading all the questions.
   - "Starting Point" grounds the reader in what exists today — without it, someone unfamiliar with the project can't understand the delta.
   - "Prerequisites & Estimated effort" at the bottom of the Phases table gives the reader a quick feasibility check before committing to read the full plan.
   - Write for someone who wasn't part of the planning conversation — they should understand the plan's shape and rationale from the brief alone.
   - Link to the full plan at the top so the reader can dive deeper on any section.

### Step 5: Sync and Review

1. **Confirm the plan + brief landed in the change folder**:

   - `ls "$CONTEXT_ROOT/changes/<change-id>/plan.md" "$CONTEXT_ROOT/changes/<change-id>/plan-brief.md"` should both exist.

   **When `audience: plain`:** do not print the review checklist, the `echo … | pbcopy` command, or the literal `/sdd-implement …` command. Copy `/sdd-implement <change-id> phase 1` to the clipboard silently as usual, then give the plain hand-off from the contract: 2–4 plain sentences on what the plan will build and what you decided for them (pointing at the "things a developer should double-check" list), then a plain "want me to start building it?" gate. When a listed requirement is in no phase, add one plain sentence that names what the plan leaves out. For a change on no roadmap, add the requirement line of item 4 as one plain sentence; when no form was chosen, say that a check will flag this change until the question is answered, now or the next time the change is planned. Add the document check's result (item 2 below) as one plain sentence.

2. **Check the change's documents with the CLI.** Follow "Running `validate` for one change" in `../sdd-cli/references/running-the-cli.md` (needs specbound 0.11.0 or later; use the bundle `../sdd-cli/scripts/specbound.mjs` next to this skill first, and `specbound` on PATH only when there is none) for `<change-id>`, now that `change.md`, `plan.md` and `plan-brief.md` are written. Put its summary, or its "Skipped validating this change: …" sentence, in the hand-off below. It runs in every folder: in an untraced folder only the structure check reports anything. It asks nothing new, whatever it finds.
   - **Traced folders:** compare its `plan-gap` findings with what Step 4's "Requirement coverage" found ("Uncovered requirements" in `../sdd-shape/references/tracing-in-skills.md`). A must-have left uncovered on purpose is expected to appear as a `plan-gap` error: say that it is the one the user chose to leave out. When the CLI reports a `plan-gap` for an ID that Step 4 matched to a phase, or Step 4 found an uncovered ID that the CLI does not report, say so in one line: the two disagree, so one of them is wrong (often a `**Covers**:` line that doesn't count, such as `**Covers:**` or one below the phase's first `###`). Don't fix the plan on your own; the user decides.
   - **Errors in the plan's structure** (for example `progress-mismatch` or `depends-invalid`) mean `/sdd-implement` or `/sdd-run` would misread this plan. You wrote it, so fix the plan and run the check once more before the hand-off, then mention what you fixed. Fix only the structure the finding names (never rename a Progress step title). If errors remain after that one re-run, stop fixing and report them in the hand-off.

3. **Copy quick start command to clipboard**:

   - After writing the plan, copy the implementation command to clipboard:

   ```bash
   echo -n "/sdd-implement <change-id> phase 1" | pbcopy 2>/dev/null || echo -n "/sdd-implement <change-id> phase 1" | clip.exe 2>/dev/null || echo -n "/sdd-implement <change-id> phase 1" | xclip -selection clipboard 2>/dev/null || true
   ```

   ```powershell
   # PowerShell (Windows)
   Set-Clipboard "/sdd-implement <change-id> phase 1"
   ```

4. **Present both the brief and full plan**:

   ```
   I've created the implementation plan:

   📋 Brief (start here): `$CONTEXT_ROOT/changes/<change-id>/plan-brief.md`
   📄 Full plan: `$CONTEXT_ROOT/changes/<change-id>/plan.md`

   → /sdd-implement <change-id> phase 1 (✓ copied)

   Not covered by any phase: FR-003 (nice-to-have), FR-005 (must-have, left out on purpose)   ← only when a listed requirement is in no phase

   Requirements: own, FR-001 and FR-002 (written in change.md)   ← only for a change on no roadmap: the line "Changes on no roadmap" gives for the answer

   specbound validate: 1 error — plan-gap FR-005 (the must-have left out on purpose). A pass means no gaps in the documents, not that the code is built.   ← or the "Skipped validating this change: …" sentence

   Review the brief first, then check the full plan for anything that needs adjustment:
   - Are the phases properly scoped?
   - Are the success criteria specific enough?
   - Any technical details that need adjustment?
   - Missing edge cases or considerations?
   ```

   When Step 2's item 7 got no answer, the `Requirements:` line is the section's no-answer line. For a technical audience, print that line word for word, with the code `requirements-missing` in it (`change-exempt` where the section says so); never put it in your own words or leave it out, also when the check in item 2 was skipped or you repeat the question in the hand-off. Then say that answering the question now settles it, and so does running `/sdd-plan <change-id>` again. When `audience: plain`, the plain hand-off above says the same in one plain sentence instead.

5. **Iterate based on feedback** - be ready to:

   - Add missing phases
   - Adjust technical approach
   - Clarify success criteria (both automated and manual)
   - Add/remove scope items
   - When the person answers the requirement-form question after the hand-off, follow "An answer given after the hand-off counts" in "Changes on no roadmap" (`../sdd-shape/references/tracing-in-skills.md`): write the form to `change.md`, bring `plan.md` and `plan-brief.md` in line with it (for `own`, the `**Covers**:` lines and the coverage table), run item 2's check again for this change, and print the answer's `Requirements:` line. A reply that does not choose changes nothing.

6. **Continue refining** until the user is satisfied

## Important Guidelines

1. **Be Skeptical**:

   - Question vague requirements
   - Identify potential issues early
   - Ask "why" and "what about"
   - Don't assume - verify with code, files, or context

2. **Be Interactive**:

   - Don't write the full plan in one shot
   - Get buy-in at each major step
   - Allow course corrections
   - Work collaboratively

3. **Be Thorough**:

   - Read all context files COMPLETELY before planning
   - Research patterns using parallel sub-tasks (codebase for software, context files and prior work for non-software)
   - Include specific references (file:line for code, document paths for content)
   - Write measurable success criteria with clear automated vs manual distinction

4. **Be Practical**:

   - Focus on incremental, testable changes
   - Consider migration and rollback
   - Think about edge cases
   - Include "what we're NOT doing"

5. **Track Progress**:

   - Use the Task tool to create planning tasks and update them to mark them completed as you progress
   - Tasks appear in the user's status bar for visibility
   - Mark tasks completed as you finish research areas

6. **MANDATORY: Complexity-Scaled Deep Questioning**:

   - **BEFORE** writing any plan, you MUST assess complexity (HIGH/MEDIUM/LOW) and get user confirmation
   - Ask the full number of questions matching complexity: LOW=4-6, MEDIUM=7-10, HIGH=11-15
   - Every option must include a `⭐ Recommended` pick with strength/tradeoff analysis
   - Cover scope, edge cases, architecture, data model, testing, and performance as relevant to complexity
   - Ask in rounds of 1-4 questions — as many rounds as needed to hit the target count
   - DO NOT skip or shorten this step — thorough questioning prevents critical bugs and rework
   - Wait for user answers before proceeding to detailed planning

7. **No Open Questions in Final Plan**:

   - If you encounter open questions during planning, STOP
   - Research or ask for clarification immediately
   - Do NOT write the plan with unresolved questions
   - The implementation plan must be complete and actionable
   - Every decision must be made before finalizing the plan
   - One exception: the requirement-form question of Step 2's item 7. Without an answer to it, write the plan with no form, as that item says
   - "Critical Implementation Details" subsections are opt-in: include them only when a real constraint, gotcha, or ordering requirement applies. Default to omission. A plan without that section is not incomplete.

8. **Declare phase dependencies only when they unlock something**:

   - The `**Depends on**:` line under a phase heading is optional. Absent = the phase depends on the previous one (the safe default readers assume).
   - Write it only when the true dependency differs from the linear order — most usefully to mark phases that are genuinely independent (disjoint files, no shared contracts), which lets `/sdd-run` execute them in parallel. If unsure, omit the line.

9. **Describe intent, not implementation**:
   - The plan tells the implementer **what to change and why**, not how to write the code
   - Each change entry under `### Changes Required:` separates `**Intent**` (what and why) from `**Contract**` (the interface, signature, schema field, route, structure, or invariant the change touches). Code snippets, when needed, live at the tail of `**Contract**`
   - Default to no code snippets. Include a snippet ONLY when the change is non-obvious (tricky regex, unusual API call, counterintuitive ordering, workaround, signature contract that other phases depend on)
   - For routine edits — adding a field, wiring a handler, following an existing pattern — describe the `**Intent**` in 1-2 sentences, name the `**Contract**` in one, and stop. The implementer (human or agent) figures out the code from the file path, the surrounding pattern, and the intent
   - File paths and short Intent/Contract descriptions are usually enough. Resist the urge to pre-write the code

- **Audience-aware, artifact-identical.** `audience` is resolved per-session from `$CONTEXT_ROOT/.sdd.local.yml` (never from or into `change.md` frontmatter — see Step 4). When resolved to `plain`, follow `../sdd-shape/references/plain-mode.md`: ask only product-level questions, auto-decide implementation choices and log them to `plan-brief.md`'s `## Auto-decisions (for review)` block, and give a plain hand-off. This NEVER changes the schema of `plan.md` or `change.md`; the only additive artifact is the plan-brief's auto-decisions block. `audience: technical` (default) runs exactly as before.

## Success Criteria Guidelines

**Always separate success criteria into two categories:**

1. **Automated Verification** — commands agents can run: `make test`, `npm run lint`, type checks, specific file existence
2. **Manual Verification** — human testing: UI/UX, real-world performance, edge cases, user acceptance

Each phase's success criteria should use `- [ ]` checkboxes under `#### Automated Verification:` and `#### Manual Verification:` headings.

## Common Patterns

- **Database changes**: schema/migration → store methods → business logic → API → clients
- **New features**: research patterns → data model → backend → API → UI
- **Refactoring**: document behavior → incremental changes → backwards compatibility → migration

## Sub-task Spawning Best Practices

- **Spawn multiple tasks in parallel** in a single message for concurrent execution
- **Each task should be focused** on a specific area with detailed instructions (directories, what to extract, expected format)
- **Request specific file:line references** in responses
- **Wait for all tasks to complete** before synthesizing findings
- **Verify sub-task results** — if unexpected, spawn follow-ups and cross-check against actual code

## Context Management

Planning can be context-heavy due to research + iteration. Keep context efficient:

- **Delegate research to sub-agents** — they return summaries, keeping the main context lean. Don't re-read files that sub-agents already analyzed unless you need to verify specific details.
- **Synthesize, don't accumulate** — after sub-agents return, synthesize findings into your understanding rather than quoting large blocks verbatim.
- **If context feels degraded during planning** — if responses become sluggish or repetitive, save the current plan draft to file and offer the user to continue in a fresh context:
  ```
  The plan draft is saved at: $CONTEXT_ROOT/changes/<change-id>/plan.md
  Would you like to continue refining in a fresh window?
  → /sdd-plan <change-id> (✓ copied)
  ```
  This lets `/sdd-plan` reload the draft and continue iterating with full context available.

## Example Question Probing by Feature Type

### Example 1: Software / UI Feature — MEDIUM complexity (e.g., Pagination)

Mixed: `Loading UX` is `[S]` (UI behavior — solution detail); `Scale` is `[D]` (problem boundary — how big is the dataset). With a frame brief, ask only `Loading UX`; the scale should already be in the Reframed (or Confirmed) Problem Statement.

Ask the user: "What should the user see while new items load?"

- header: "Loading UX"
- options:
  - label: "Inline spinner"
    description: "Small spinner below existing content. · Strength: User keeps seeing current items, minimal UI work. · Tradeoff: Feels slower than skeleton — users see a generic spinner instead of content shape."
  - label: "⭐ Recommended: Skeleton screens"
    description: "Placeholder shapes matching item layout. · Strength: Perceived performance is 30-40% better — matches existing LoadingSkeleton component pattern. · Tradeoff: Requires a skeleton variant per item type; breaks if layout changes."
  - label: "Full-page spinner"
    description: "Replace content with spinner. · Strength: Simplest to implement — one component, no layout concerns. · Tradeoff: Blocks all interaction; feels broken on slow connections."
    multiSelect: false
    Ask the user: "How many items should this handle gracefully?"
- header: "Scale"
- options:
  - label: "⭐ Recommended: Hundreds"
    description: "Standard offset pagination. · Strength: Simple, well-understood, works with existing SQL queries. · Tradeoff: Breaks down past ~5k items — acceptable given current data volumes."
  - label: "Thousands"
    description: "Cursor-based pagination + virtual scrolling. · Strength: Handles growth without performance cliff. · Tradeoff: 2-3x more implementation work; changes API contract."
  - label: "Tens of thousands"
    description: "Server-side filtering + virtual list + search. · Strength: Scales indefinitely. · Tradeoff: Significant complexity; requires search index and new API design."
    multiSelect: false

### Example 2: Content / Education — HIGH complexity (e.g., Course Module Design)

Mixed: `Outcome` is `[D]` (defines what success looks like — pure problem framing); `Levels` is `[S]` (audience-handling strategy — how to structure delivery). With a frame brief, ask only `Levels`; the outcome should be settled.

Ask the user: "What should the learner be able to DO after this module — not just know?"

- header: "Outcome"
- options:
  - label: "⭐ Recommended: Build a working prototype"
    description: "Learner produces a functional artifact using the techniques taught. · Strength: Forces genuine skill transfer — the artifact proves competence. · Tradeoff: Requires well-designed starter templates and clear acceptance criteria; takes 2-3x longer to prep."
  - label: "Complete a guided exercise"
    description: "Step-by-step walkthrough with expected output. · Strength: Low barrier — everyone finishes, builds confidence. · Tradeoff: May produce 'tutorial zombies' who can follow but not apply independently."
  - label: "Pass a knowledge check"
    description: "Quiz or code review proving conceptual understanding. · Strength: Fast to create, easy to grade at scale. · Tradeoff: Tests recognition not production — learner may understand but not be able to execute."
    multiSelect: false
    Ask the user: "How should this module handle different skill levels in the audience?"
- header: "Levels"
- options:
  - label: "Single track, advanced"
    description: "One path targeting experienced devs. · Strength: Deep content, no hand-holding, respects expert time. · Tradeoff: Alienates beginners — they'll drop off or flood support channels."
  - label: "⭐ Recommended: Layered depth"
    description: "Core path everyone follows + optional deep-dive sections. · Strength: Everyone gets value; advanced learners self-select into harder material. · Tradeoff: More content to maintain; risk of 'optional' sections being ignored."
  - label: "Separate beginner/advanced tracks"
    description: "Two parallel paths diverging early. · Strength: Each audience gets perfectly targeted content. · Tradeoff: 2x production cost; splitting a small cohort may hurt community dynamics."
    multiSelect: false

### Example 3: Strategy / Process — MEDIUM complexity (e.g., Newsletter Workflow)

`Bottleneck` is `[D]` — pure problem framing (which problem to solve). This is exactly the kind of question a frame exists to settle. With a frame brief, skip this entirely; the leading hypothesis is the bottleneck.

Ask the user: "What's the primary bottleneck in the current newsletter pipeline?"

- header: "Bottleneck"
- options:
  - label: "⭐ Recommended: Curation takes too long"
    description: "Finding and evaluating links is the slow step. · Strength: Directly targets time-to-publish — automating curation yields the biggest time savings based on current pipeline timings. · Tradeoff: Automated curation risks losing the personal editorial voice that subscribers value."
  - label: "Writing the commentary"
    description: "Links are ready but writing around them is slow. · Strength: AI-assisted drafting can cut this in half. · Tradeoff: Heavy AI drafting can make the newsletter feel generic — needs careful voice calibration."
  - label: "Distribution and scheduling"
    description: "Content is ready but publishing is manual. · Strength: Easiest to automate — clear inputs and outputs. · Tradeoff: Lowest impact if curation or writing is still the bottleneck."
    multiSelect: false

**Note**: Questions focus on **WHAT should happen** (requirements, behavior, outcomes) — NOT **HOW to implement it** (code patterns, specific tools). The `⭐ Recommended` pick is grounded in research and context — the user always has the final say.
