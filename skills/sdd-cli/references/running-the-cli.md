# Running the specbound CLI from a skill

The one rule every `sdd-*` skill follows to find the `specbound` CLI, run it, and say so when it can't. The CLI and its commands are documented in `../SKILL.md`.

The CLI is optional (FR-016). Everything a skill did before the CLI existed still runs without it. Only checks that need the CLI are skipped, and the skill always says so.

## 1. Find the CLI

Try these in order and use the first that works:

1. **The bundle next to the calling skill.** From the calling skill's own folder (the folder its `SKILL.md` is in), the path is `../sdd-cli/scripts/specbound.mjs`. Run it as `node <that path> …`. This is the normal case: the Claude Code plugin and `sdd-*` folders copied into Codex or Cursor all carry it. Use the bundle that travels with the skills first, so the CLI and the skill come from the same release.
2. **`specbound` on PATH** (`command -v specbound`), from `npm install -g github:norbertsuski/specbound`.
3. **Neither:** the CLI is not available. Go to step 4.

Node check, for option 1: `node --version` must print `v22` or later. A missing `node`, or an older one, means option 1 is not available. Try option 2. The PATH command checks its own Node version and exits 2 with error code `node-too-old`.

Run the CLI from the user's project folder, never from the skill folder: commands such as `roots` search from the current folder. Build the bundle path from the calling skill's absolute folder instead. A shell sketch, run as **one** shell command (the `specbound` function lasts only for that shell):

```bash
# Single quotes keep $ and backticks in the path literal.
cli='<absolute-path-of-the-calling-skill-folder>/../sdd-cli/scripts/specbound.mjs'
if [ -f "$cli" ] && node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)' 2>/dev/null; then
  specbound() { node "$cli" "$@"; }
fi
if command -v specbound >/dev/null 2>&1; then
  specbound roots --json   # from the project folder
else
  echo "specbound CLI not available"   # go to step 4
fi
```

## 2. Check the version

Run `specbound --version --json` and read `version`. A skill that calls the CLI states the oldest release it works with (for example "needs specbound 0.9.0 or later"). If the version found is older, warn once and go on:

> The specbound CLI found is <found>, older than the <needed> this step expects. Results may be incomplete; update it (see the `sdd-cli` skill).

An older CLI may lack a command: it exits 2 (`unknown-command`), which step 3 already treats as "did not run". A newer CLI is expected (the plugin's own bundle moves ahead of the release a skill names), so it gets no warning; if its JSON changed shape, step 3's `schema_version` rule catches it. The version check never fails the step on its own.

## 3. Call it and read the result

- Always pass `--json` and parse stdout as one JSON document. Options may go before or after the command (`specbound roots --json` and `specbound --json roots` are the same).
- Check `schema_version` first. This contract reads schema `1`. Any other value: treat the result as exit 2, with the reason `the CLI's JSON schema <n> is not the 1 this skill reads`.
- **Exit 0:** use the document.
- **Exit 1:** the check ran and found problems. Report them from the document.
- **Exit 2:** the check did **not** run. Report it as skipped, with `error.message`, exactly as in step 4. Never read exit 2 as a pass.
- Anything else (a crash, a signal, or stdout that is not one JSON document): treat it as exit 2.

## 4. When it is not available, or did not run

Print this sentence, filled in, and continue with the rest of the step as it worked before the CLI:

> Skipped <the check, in a few words>: the specbound CLI is not available (<reason>). To enable it, install Node.js 22 or later and keep the `sdd-cli` skill next to this one (reinstall the plugin, or copy the `sdd-*` folders again), or run `npm install -g github:norbertsuski/specbound`.

`<reason>` is one of: `node not found`, `node <version> is older than 22`, `sdd-cli not found next to this skill and specbound not on PATH`, or the CLI's own `error.message` when it exited 2.

Never stop a step that worked before the CLI just because the CLI is missing. Never claim a skipped check passed.

## 5. Running `validate` for one change

`/sdd-plan`, `/sdd-plan-review` and `/sdd-impl-review` all check the change they work on the same way. Each one says where in its own steps it runs this and where the result goes.

1. **Needs specbound 0.11.0 or later.** Waiver and requirement-status findings (`waiver-*`, `requirement-waived`, `requirement-checked`) exist only from 0.11.0. Find the CLI as step 1 says, in its order: **first the bundle next to the calling skill**, `<calling-skill-folder>/../sdd-cli/scripts/specbound.mjs` run with `node`, and only then `specbound` on PATH. The bundle is the normal case; `specbound` missing from PATH does **not** mean the CLI is missing. Then check its version as step 2 says.
2. **Run it** from the user's project folder, as one shell command:

   ```bash
   cli='<absolute-path-of-the-calling-skill-folder>/../sdd-cli/scripts/specbound.mjs'
   if [ -f "$cli" ] && node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)' 2>/dev/null; then
     specbound() { node "$cli" "$@"; }
   fi
   if command -v specbound >/dev/null 2>&1; then
     specbound --version --json
     specbound validate --root '<root>' --change '<change-id>' --json
   else
     echo "specbound CLI not available"
   fi
   ```

   `<root>` is the folder that holds `.sdd.yml`: `CONTEXT_ROOT` itself for a flat root, or its parent `R` when `CONTEXT_ROOT` is `R/<app>` in a per-app root (`../../sdd-shape/references/context-resolution.md`). The checks read the whole root, and the findings shown are only the change's own files and `.sdd.yml`.
3. **Read the result** as step 3 says. Exit 0 and exit 1 both mean the check ran. Use the one root in `roots`:
   - its `tracing.result` (`pass`, `fail` or `not-checked`) and `structure.result`;
   - its `findings`, each with `check`, `severity`, `code`, `file`, `id` and `message`;
   - the document's `note`.
4. **Summarise it** in a few lines: errors first, then warnings, each as `<code> <id>: <message>` and grouped by file when there are several files. Mention infos only when the user asks, with one exception: always mention `change-no-behaviour` with its message, which holds the reason, because it is a person's statement that the change has no behaviour to trace and a reader must see it (the review skills show it as `Requirements: none — <reason>`). It is never counted as a problem. End with the `note`, in your own words if you like, but keep its meaning: a pass is about the documents, never about the code. With no findings, one line is enough, for example `specbound validate: no problems found in this change's documents (tracing: pass, structure: pass).` When `audience: plain` (`../../sdd-shape/references/plain-mode.md`), say it in one or two plain sentences without codes, for example "An automatic check found that the plan doesn't cover <requirement>."
5. **Never ask a new question because of a finding.** Report it. What the calling skill already asks (for example `/sdd-plan`'s one question about an uncovered must-have) stays as it is.
6. **When it did not run**, print the step 4 sentence word for word, with the check named `validating this change`, `<reason>` filled in from step 4's list, and the install hint kept:

   > Skipped validating this change: the specbound CLI is not available (<reason>). To enable it, install Node.js 22 or later and keep the `sdd-cli` skill next to this one (reinstall the plugin, or copy the `sdd-*` folders again), or run `npm install -g github:norbertsuski/specbound`.

   On exit 2 the `<reason>` is the document's `error.message`, or, when the root itself could not be checked, the root's `error.code` and `error.message`, which name the file that can't be read or isn't UTF-8 (or the root folder that can't be listed). One such file anywhere in the root stops the check, so naming it is how the user finds and fixes it. Then go on with the rest of the calling step as it worked before the CLI.

## 6. Running `status`

`/sdd-help` reports where changes stand this way. The states, their next commands and the reasons a review counts as stale are defined once, in `../../sdd-run/references/change-state.md`; the CLI applies them, and a skill without the CLI applies them by hand.

1. **Needs specbound 0.14.0 or later**, the first release with `status`. Find the CLI as step 1 says (the bundle next to the calling skill first, then `specbound` on PATH) and check its version as step 2 says. An older CLI exits 2 with `unknown-command`, which counts as "did not run".
2. **Run it** from the user's project folder, as one shell command, with the same `cli=` lines as section 5:

   ```bash
   cli='<absolute-path-of-the-calling-skill-folder>/../sdd-cli/scripts/specbound.mjs'
   if [ -f "$cli" ] && node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)' 2>/dev/null; then
     specbound() { node "$cli" "$@"; }
   fi
   if command -v specbound >/dev/null 2>&1; then
     specbound --version --json
     specbound status --json   # or: status --root '<root>' --change '<change-id>' --json
   else
     echo "specbound CLI not available"
   fi
   ```

3. **Read the result** as step 3 says. Exit 0 means it ran for every root; exit 2 with a `roots` list means it ran, but at least one root has an `error`. For each root in `roots`, each entry of `changes` gives the change's `state`, `next` (the command to run next), `next_step`, `progress`, `verification` (with its stale `reasons`) and `notes`. A root with an `error` could not be read: name it and its `error.message`, report the other roots as the CLI gives them, and apply `change-state.md` by hand only to the failed root's changes.
4. **Report what it says.** Name each change's state and its `next` command as the CLI gives them; never derive a different state for a change the CLI reported. Mention stale reasons and notes when they explain the next command (for example a `status-behind` note). Keep the meaning of the document's `note`: `verified` comes from the documents, and the code's fingerprint was not checked.
5. **When it did not run** (no CLI, an older one, or exit 2 with no `roots` list for a reason other than `change-not-found`), apply `change-state.md` to the change folders by hand, and print this sentence word for word, with `<reason>` from step 4's list:

   > Change states read from the documents by hand (the specbound CLI is not available: <reason>).

   Unlike step 4's sentence, this one does not say the check was skipped: the same rules were applied, only without the CLI. Never stop the report because the CLI is missing.

## Related

- Context-root discovery, which `specbound roots` implements: `../../sdd-shape/references/context-resolution.md`.
