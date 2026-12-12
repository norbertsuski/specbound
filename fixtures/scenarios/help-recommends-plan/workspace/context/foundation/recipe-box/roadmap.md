---
project: 'Recipe Box'
version: 1
status: draft
created: 2026-11-03
updated: 2026-11-03
prd_version: 1
---

# Roadmap: Recipe Box

> Derived from `context/foundation/recipe-box/prd.md` (v1).

## North star

**S-01: user can save a recipe and see it in their list.** It is the smallest slice that shows the idea works.

## At a glance

| ID | Change ID | Outcome (user can …) | Prerequisites | PRD refs | Status |
| --- | --- | --- | --- | --- | --- |
| S-01 | save-recipes | save a recipe and see it in their list | — | FR-001, US-01 | ready |
| S-02 | share-recipes | share a saved recipe by link | S-01 | FR-002 | proposed |

## Slices

### S-01: Save recipes

- **Outcome:** user can save a recipe and see it in their list.
- **Change ID:** save-recipes
- **PRD refs:** FR-001, US-01
- **Prerequisites:** —
- **Status:** ready

### S-02: Share recipes

- **Outcome:** user can share a saved recipe by link.
- **Change ID:** share-recipes
- **PRD refs:** FR-002
- **Prerequisites:** S-01
- **Status:** proposed

## Backlog Handoff

| Roadmap ID | Change ID | Suggested issue title | Ready for `/sdd-plan` | Notes |
| --- | --- | --- | --- | --- |
| S-01 | save-recipes | Save recipes and list them | yes | Run `/sdd-plan save-recipes` |
| S-02 | share-recipes | Share a recipe by link | no | Needs S-01 |
