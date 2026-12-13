# Review fixes — repeatable-agent-checks

Deferred from the final implementation review (`reviews/impl-review.md`, 2026-12-12, NEEDS ATTENTION). The operator chose to record that verdict as-is. None of these affects the shipped scenarios, but S-03's must-have scenario will rely on the runner, so fix them before S-03 or in a small hardening change.

- [ ] F1 Reject a symlinked `workspace/` folder (`lstatSync`); test it. *Do first: data safety.*
- [ ] F2 Signal the agent's process group (detached spawn, SIGTERM then SIGKILL) so tool children die with it; fix the README's "no agent outlives the runner".
- [ ] F3 Run scenario regexes with a time limit (`vm` timeout or a Worker) and cap the text length.
- [ ] F4 Snapshot: skip only the root `.git`, record empty folders and file modes, and hash files by streaming.
- [ ] F5 Batch cap: start a run only if `spent + (active + 1) × perRun <= cap`; reject a cap below `max_budget_usd`; correct the README.
- [ ] F6 Give every `spawnSync` in `runner.test.ts` `timeout` and `killSignal: "SIGKILL"`.
- [ ] F7 `file` checks: require the realpath to lie inside the workspace.
- [ ] F8 Escape agent text with `printable()` before printing; consider reusing `guardOutput`.
- [ ] F9 Document exits 129/130/143 and the extra validations; complete the `agent-exit` and isolation lists; consider `incomplete` for an all-error batch.
- [ ] F10 Scope `Bash` in the shipped scenarios; fix the recipe-box PRD heading.
