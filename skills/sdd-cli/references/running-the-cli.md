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

## Related

- Context-root discovery, which `specbound roots` implements: `../../sdd-shape/references/context-resolution.md`.
