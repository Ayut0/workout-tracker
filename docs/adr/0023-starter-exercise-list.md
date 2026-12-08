# 0023. Starter exercise list: the app ships exercise names to add

- Status: accepted
- Date: 2026-12-08
- Supersedes in part: ADR-0020 ("the app ships none": no exercise wording in
  the repo)

## Context

A new lifter's library is empty. Exercises came only from a Strong import, a
program import or typing them one by one, so the exercise picker in the
template editor and the active workout showed nothing, and searching found
nothing. The owner read that as the app not working.

The 14 bundled animations (ADR-0022) did not help either: their import never
creates an exercise (ADR-0021), and none of the 14 names is in
`programs/block-1.json`, so on a fresh library, or after importing block-1,
every animation was skipped.

The owner chose (#125) to ship a starter list made of the 48 exercises of
`programs/block-1.json` and the 14 of the bundled animation file: 62 in all,
and confirmed the measures of the 14. Every name is already public in the
repo (the program file and ADR-0022), so no new wording is published.

## Decision

- **The app ships one starter list:** `src/assets/starter-exercises.json`,
  format `workout-tracker-starter-exercises`, version 1:
  `{ format, formatVersion, exercises: [{ name, measure }] }`. Names and
  measures only: muscles, instructions and the pictogram still come from the
  animation import, which fills empty fields (ADR-0021).
- **Kept in step by a test**, not generated at runtime: every block-1
  exercise is in it with the measure the program import would give it, every
  animation in the bundled file is in it, and no name appears twice ignoring
  case and spacing. The app never reads the program file to build the list.
- **Added on request, additive only.** `planStarterImport` lists what would
  be added and what the library already has; `addStarterExercises` plans
  again inside one transaction and creates only the missing ones, with their
  measure (the default stored as no field, as `createExercise` does). A
  library exercise with the same name, **archived included**, is left as it
  is: never renamed, never given the list's measure, never restored. Nothing
  is added on start-up.
- **The file is ours, so a bad one throws.** `parseStarterExercises` checks
  the format, names, measures and duplicates and throws on the first problem
  instead of listing problems for a lifter, because the test above would have
  caught it first.
- **Loaded on demand** (`readBundledStarterExercises`, a dynamic `?raw`
  import), so it is its own chunk: out of the start-up bundle and precached
  by the service worker, so it works offline.
- The Settings button, its preview and a pointer from the empty exercise
  picker come in #126.

## Consequences

- After adding the starters, *Import included animations* matches all 14
  pictograms.
- A lifter who already imported block-1 gains only the 14 animation
  exercises.
- A change to the list is a code change and a release; adding again adds only
  the new names.
- ADR-0020's "the app ships none" is superseded on this point only: the app
  ships exercise names and measures. The list carries no instructions; shipped
  instructions are ADR-0022's and ADR-0024's concern.
