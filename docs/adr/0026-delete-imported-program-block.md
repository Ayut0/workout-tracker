# 0026. Delete an imported program block

- Status: accepted
- Date: 2026-12-08

## Context

A program import (ADR-0019) creates one template per week and day, so a
four-week, five-day block adds 20. Removing one by one through the template
editor is tedious, and the import refuses a block that is already imported
("delete its templates first"), so a bad import needs a way out. Deleting
templates in bulk is a destructive write, an Escalation path (AGENTS.md).

## Decision

- **Unit: one block of one program** (`programId` + `block`), the same unit the
  import refuses duplicates on. Nothing coarser or finer.
- **Only templates with that exact program link are deleted.** Hand-made
  templates have no link and are never touched, nor are exercises added by
  the import (the library may be in use).
- **Workouts are untouched.** They hold their own copies and a snapshot of the
  source (ADR-0018), so history is unchanged.
- **One transaction on `templates` only**; it either deletes all or none.
- **Confirmed first** with the count, in Settings → Training program. There is
  no undo; a backup (ADR-0011) is the safety net.
- Deleting a block lets the same file be imported again.

## Consequences

- No schema change, so no IndexedDB version bump.
- To keep only some weeks, delete the block and import a file holding just
  those weeks.
