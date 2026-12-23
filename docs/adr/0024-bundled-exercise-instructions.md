# 0024. Bundled exercise instructions: a file of their own

- Status: accepted
- Date: 2026-12-08
- Supersedes in part: ADR-0022 ("the app ships one animation file") and
  ADR-0020 ("the app ships none")

## Context

The lifter wants how-to instructions for every exercise they train without
typing them (#129, #130, #131). The 14 animated exercises already ship theirs
inside the animation file (ADR-0022). The 48 exercises of the block 1 program
have none, and an animation entry cannot carry text without pose frames.

## Decision

- **The app also ships an instructions file**, in its own format,
  `workout-tracker-instructions` v1:
  `{ format, formatVersion, exercises: [{ exercise, instructions, instructionsUrl? }] }`.
  The animation format is unchanged.
- **Same rules as the library form** (`src/db/instructions.ts`): 2,000
  characters, `http`/`https` links only. Unknown fields and names that match
  each other reject the whole file, each problem with its JSON path.
- **Import fills only empty fields**, field by field. It never overwrites,
  creates, renames or deletes; names not in the library are listed. Preview
  first, one transaction that plans again before writing.
- **Only the included file is offered** in Settings. There is no file picker
  until the lifter has a use for one.
- **The shipped wording is public** (the repo and site are), so the owner
  confirms it before it is merged, as for ADR-0022.
- **Video links where there is no picture** (added 2026-12-22): an entry whose
  exercise has neither an animation (ADR-0022) nor photos (ADR-0025) carries an
  `instructionsUrl` to a YouTube video, chosen by hand. The file shipped no
  links before (#130). A link redistributes nothing, so the licence limits
  found in #124 do not apply. Easy Cardio can be any activity and has none.

## Consequences

- No Dexie version or backup change: the two fields already exist (ADR-0020).
- A corrected shipped text does not reach an exercise already filled; the
  lifter clears the field and imports again.
- Instructions now ship in two files. A name must not be in both, which a
  test of the instructions file checks (#130).
- A linked video needs a network, and its owner can change or remove it. Tests
  check the form of the links, not that they still work; replacing one is a
  code change and a release. A phone that already has the old link keeps it.
- Giving an exercise its own bundled animation or photos means removing its
  link here, or relaxing the test that keeps the two in step.
