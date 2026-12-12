# Review fixes queued for later — cli-base

From the final implementation-review pass (`reviews/impl-review.md`, 41ab7be, APPROVED). Both are cosmetic; neither blocks merge. Fix them in the next change that touches these files (S-02 or S-07).

- [ ] **P1** `skills/sdd-cli/SKILL.md` (Output and exit codes): add one sentence saying text-mode error messages are escaped like folder names (control characters as `\xNN`, a backslash as `\\`), while JSON messages are unchanged.
- [ ] **P2** `scripts/validate-structure.sh` section 15: after `json.load`, check `isinstance(pkg, dict)` (and that `scripts` is a dict) and print one line ("is not a JSON object") instead of a traceback.
