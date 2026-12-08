# 0021. Exercise animations: a pictogram per exercise, imported from a file

- Status: accepted; superseded in part by ADR-0022
- Date: 2026-11-29

> Superseded in part by [ADR-0022](0022-bundled-exercise-animations.md): the
> app now also ships one animation file (14 exercises), imported from Settings
> through the same preview and rules below. Importing from a file stays.

## Context

The lifter wants to see how an exercise moves while logging it: a small
looping stick figure, drawn from pose data made outside the app (a tool turns
the lifter's own screen recordings into keyframes). The feature lands in five
PRs: the file format and its checks (#109), this record's storage and backup
change (#110), the drawing logic (#111), the import in Settings (#112), and
the library view (#113). This record
covers what they all rely on: where the data lives, what is stored, how the
import treats the library, and how a backup carries it. It touches an IndexedDB
schema version and the backup format, so it is an Escalation area (AGENTS.md).

## Decision

- **Imported from a file, not bundled.** The app ships no animation, as it
  ships no instructions (ADR-0020): no exercise wording or movement data in
  the repo. The lifter imports a file they made, and it stays on their phone.
  (ADR-0022 supersedes this in part: the app now ships one file as well.)
- **A store keyed by `exerciseId`:** `exerciseAnimations`, Dexie version 4,
  schema `exerciseAnimations: "exerciseId"`, no other index. Version 4 only
  adds a store, so it needs no upgrade step, and versions 1 to 3 are not
  edited.
  - Keyed by id, not name, so a rename (ADR-0005) never detaches it.
  - **Deleted with the exercise, kept on archive.** `removeExercise` deletes
    the animation in the same transaction as the exercise when it deletes,
    and leaves it alone when it archives (a restored exercise still has it).
  - **Kept off the `Exercise` record.** One animation is about 8 KB of frames;
    on the exercise it would weigh down every list, the picker and every read
    of the library. `findExerciseAnimation(exerciseId)` reads one on demand.
- **Stored fields:** `durationMs`, `box`, `ground`, `joints`, `farSide`,
  `frames`, `props` and `layers?`, plus `exerciseId` (`ExerciseAnimation`).
  What the file says about the exercise itself (`info`) goes to the exercise,
  not here. `method`, `adjust` and `polish` record how the generating tool
  made the data; they are dropped, and can be added later without a data
  loss for the fields above.
- **Import rules** (the import lands in #112; they also decide what a restore
  must be able to hold):
  - Each file entry is matched to an exercise by `normalizeExerciseName`
    (case and spacing ignored), **archived exercises included**, as in
    ADR-0019.
  - A match **replaces** that exercise's animation.
  - The exercise's info fields are filled **only where empty, field by
    field**: the lifter's own text, link, muscles or attributes are never
    overwritten. `primaryMuscles` and `secondaryMuscles` are separate fields,
    each judged on its own: a field that is already set is never touched.
    When `primaryMuscles` is filled while `secondaryMuscles` is already set,
    the muscles already in that secondary are left out of the filled primary;
    if nothing is left, primary stays unset and is not reported as filled.
    When `secondaryMuscles` is filled, the muscles in primary (already set,
    or just filled) are left out. Muscles keep vocabulary order, and an empty
    list is stored as no field. ADR-0016 keeps a muscle in only one of the two
    lists, and the lifter's own data wins.
  - A name that matches no exercise is **skipped and listed**, never
    created: a created exercise would get the default measure, which may be
    wrong (ADR-0012), and the lifter would not see it was a guess.
  - All writes are **one transaction**, and importing the same file twice
    leaves the same data (idempotent).
- **Backups (extends ADR-0011):**
  - `exerciseAnimations` is a backed-up store, so a restore returns
    everything. `BACKUP_SCHEMA_VERSION` becomes 4, and migration `3 → 4`
    adds an empty `exerciseAnimations`, so older files still restore, with no
    animations (see Consequences).
  - A restore accepts what the app can store: each record passes
    `checkAnimation`, the same validator the animation file uses, and has a
    non-empty `exerciseId`. It also must name an exercise in the same backup
    and appear once. The first problem rejects the file, in the existing
    single-message style ("Exercise animation record 2: ..."). Fields the
    store does not hold are not restored.
- **The app never corrects coordinates.** It draws the frames as given. A
  wrong pose is fixed in the generating tool and the file imported again,
  which replaces the animation.

## Consequences

- A backup grows by about 8 KB per animated exercise (roughly 100 KB for 14).
- Deleting an exercise loses its animation; the lifter imports the file again
  to get it back. Archiving does not.
- Restoring a backup made before schema 4, or any backup with no animations,
  replaces the stored animations with none (ADR-0011 replaces everything).
  Import the animation file again after such a restore.
- A backup file whose `exerciseAnimations` is missing at schema 4, or that
  holds an animation for an exercise not in it, is rejected rather than
  partly restored.
- Importing needs the file to name exercises the same way the library does;
  a file name that differs beyond case and spacing is listed as skipped.
