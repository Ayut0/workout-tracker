# 0025. Exercise photos: bundle free-exercise-db stills where there is no pictogram

- Status: accepted
- Date: 2026-12-08

## Context

Only 14 exercises have a pictogram (ADR-0022), and none of them is one of the
48 in `programs/block-1.json` (ADR-0023), so most of what the lifter trains
shows no picture. An earlier decision to use an outside library was never
recorded. The research for #124
(`docs/research/exercise-animation-sources.md`) found no outside animation or
video source this public repo and site may redistribute.

[free-exercise-db](https://github.com/yuhonas/free-exercise-db) offers still
JPGs, typically two per exercise, under the
[Unlicense](https://github.com/yuhonas/free-exercise-db/blob/main/LICENSE.md).
It restructures
[wrkout/exercises.json](https://github.com/wrkout/exercises.json), also
Unlicense. Neither repo says who made the photos or shows they had the right
to dedicate them. The owner chose to use them anyway.

## Decision

- **Source:** free-exercise-db photos only. Not its text, muscles or
  instructions.
- **Bundled, not fetched.** The chosen JPGs are copied into the repo and
  precached, so they work offline and the app makes no request to a third
  party.
- **Scope:** the 48 block-1 exercises, where a suitable photo exists. An
  exercise with no good match gets no photo; a near miss (another grip or
  equipment) is not a match unless the owner accepts it.
- **A hand-made table** maps our exercise name to a free-exercise-db id. Names
  differ too much to match automatically (5 of the 48 match exactly). The
  owner checks the table and the photos before they are merged.
- **A pictogram wins.** A photo shows only for an exercise that has no stored
  animation.
- **Looked up when shown, not imported.** The app finds the photo by
  `normalizeExerciseName` of the exercise's current name. Nothing is written
  to IndexedDB, so there is no schema or backup change.
- **Credit:** none is required. The app still names free-exercise-db and
  wrkout/exercises.json in Settings.

## Consequences

- A renamed exercise loses its photo unless the new name is in the table. An
  animation, keyed by id, does not (ADR-0021).
- The precache grows. A sample of 20 images averaged about 54 KB, so at most
  96 images is about 5 MB unresized. `vite.config.ts` must add `jpg` to the
  precached file types, which the default does not include.
- The files stay in public git history. If a rights holder objects, removing
  them from the app is a release, but removing them from history means
  rewriting it.
- Changing a photo or a match is a code change and a release.
- Rejected: fetching from GitHub (needs a network on first view and sends the
  request to a third party); the whole catalogue of 880 (too large to curate
  or precache); wger (per-item credit and ShareAlike, patchy images).
