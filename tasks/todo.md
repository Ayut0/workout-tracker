# Starter exercises (option A, list ①)

## Problem

The library starts empty, so the exercise picker (template editor and active
workout) shows nothing until the lifter imports or types exercises. The 14
bundled animations also attach to nothing, because the animation import never
creates exercises and none of the 14 names is in `programs/block-1.json`.

## Decision (owner, 2026-12-08)

Ship a starter exercise list and add it from Settings. The list is ①:
the 48 exercises of `programs/block-1.json` + the 14 exercises of
`src/assets/exercise-animations.json` = 62 exercises.

## Design

- **File:** `src/assets/starter-exercises.json`: `{ format:
  "workout-tracker-starter-exercises", formatVersion: 1, exercises: [{ name,
  measure }] }`. Names and measures only; muscles, instructions etc. still come
  from the animation import (ADR-0021 fills empty fields).
- **Kept in sync by a test:** every exercise in `programs/block-1.json` and
  every animation in the bundled file has a starter entry with the same
  measure, and no name appears twice (`normalizeExerciseName`).
- **Import (`src/db/starterExercises.ts`):** `planStarterImport(file, db)` →
  `{ toAdd, alreadyInLibrary }` (archived matches count as present, never
  restored); `addStarterExercises(db)` plans again inside one transaction and
  only adds. Never renames, changes a measure, or deletes.
- **UI:** Settings → "Starter exercises": button → preview ("adds 62, 0
  already in your library") → confirm. Loaded on demand like
  `readBundledAnimations`, so offline works via the precache.
- **Empty picker:** the "Your library is empty" text in `ExercisePicker` gains
  a link to Settings so a new user finds it.
- **ADR-0023:** supersedes ADR-0020 in part (the app now ships exercise
  names). Names are already public in the repo (block-1, ADR-0022), so no new
  wording is published.

## Slices (one issue → one PR each)

1. [x] **#125 Starter file + plan/add in `src/db` + ADR-0023** — data file, sync
   test, `planStarterImport` / `addStarterExercises` with tests (TDD).
2. [x] **#126 Settings button + preview + empty-picker link** — `useStarterImport`
   hook, `StarterImport` component, link in `ExercisePicker`.

## Measures of the 14 animation exercises (owner-confirmed 2026-12-08)

| Exercise | Proposed measure |
| --- | --- |
| Half-Kneeling Cable Chop (Rope) | weight-reps |
| Half-Kneeling Cable Overhead Side Bend | weight-reps |
| Bench-Straddle Kettlebell Adductor Shift | weight-reps |
| Half-Kneeling Single-Arm Dumbbell Press | weight-reps |
| Tall-Kneeling Dumbbell Curl to Press | weight-reps |
| Half-Kneeling Dumbbell External Rotation to Press | weight-reps |
| Inverted Row | reps |
| Seated Hip Rotation (Bench) | reps |
| Wall Knee Drive | reps |
| Supine Windshield Wiper (Kettlebell + Roller) | reps |
| Tabletop Windshield Wiper (Block + Stick) | reps |
| Weighted Couch Stretch | seconds |
| Plate Raise Squat Hold | seconds |
| Suitcase March | seconds |

## Review

- #125 built on `feat/issue-125-starter-exercises` (uncommitted): starter file (62), sync test, `planStarterImport` / `addStarterExercises`, ADR-0023. lint, typecheck, build and test pass (958 passed, 2 skipped).

---

# #138 Exercise photos: table and files (ADR-0025)

- [x] Look at the candidate photos for all 48 block-1 exercises.
- [x] Tests first, then `src/lib/exercisePhotos.ts`, 56 JPGs in `public/exercise-photos/`, `jpg` precached.
- [ ] Owner approves the table and judges the near misses (in the PR), before merge.
- [ ] #139 (UI and credit in Settings) is a separate PR.

Review: 28 matched, 9 with no good match. Of 11 near misses the owner accepted
N6 (Hamstring Stretch), N8 (Pogo Jump) and N11 (Vertical Jump): 31 in the table.

---

# #139 Exercise photos: show in the library (ADR-0025)

Stacked on `feat/issue-138-exercise-photos` (PR #141).

- [x] `src/lib/exercisePicture.ts`: animation wins, else photos, else nothing; nothing while the animation is still loading (test first).
- [x] `useExerciseAnimation` returns `null` for "none", so "loading" is distinct.
- [x] `ExercisePhotos` component with alt text; any photo shape (test first).
- [x] Credit section in Settings (test first).
- [x] Verify commands, self-review, check in the built app including offline.
- [ ] PR against the #138 branch, `@claude review`.

Review: lint, typecheck, build and test pass (992 passed, 2 skipped). Checked in
the built app with the preview server stopped: photos come from the service
worker; a renamed exercise with a stored animation shows only the animation; an
exercise with neither shows no image.

---

# #149 Exercise animation or photos while logging a workout

- [x] Tests first: the row appears for a picture alone, and a closed row draws none.
- [x] `useExercisePicture` and `ExercisePictureView`, shared by the Exercises tab and the workout card.
- [x] Verify commands, self-review, check in the browser at 390px.
- [ ] PR, `@claude review`.

Review: lint, typecheck, build and test pass (1005 passed, 2 skipped). In the
browser: the animation plays, photos show when there is no animation, an
exercise with neither has no row, and closing the row removes the picture.

---

# Video links for exercises with no animation and no photos (ADR-0024)

Of the 62 starter exercises, 14 have an animation and 31 have photos. 17 have
neither. Give 16 of them a video link; Easy Cardio can be any activity, so it
gets none.

- **How:** add `instructionsUrl` to their entries in
  `src/assets/exercise-instructions.json`. The format, the import (fills only
  empty fields), the safe-link check and the link on the workout card already
  exist (ADR-0020, ADR-0024). No schema, backup or UI change. The video opens
  in a new tab and needs a network; nothing is embedded or bundled.
- **On the phone:** import the included instructions again in Settings. An
  exercise that already has the text gains only the link; own links are kept.
- **Animations later:** an animation (from the owner's recording) can be added
  to any of them and shows beside the link.

Candidates. Existence, title and channel checked through YouTube's oEmbed on
2026-12-22; the videos themselves have **not** been watched.

| Exercise | Video | Channel |
| --- | --- | --- |
| 90/90 Hip Switch | https://www.youtube.com/watch?v=HUZimFZJZWU | Alejandro Matias |
| 90/90 Hip Hold | https://www.youtube.com/watch?v=rzu9OTtMYGU | The Movement Fix |
| Adductor Rockback | https://www.youtube.com/watch?v=YnzWnR-5fic | The Barbell Physio |
| Ankle Rocks | https://www.youtube.com/watch?v=Hm_Iu72bJJg | 80/20 Endurance |
| Bench Lat Stretch | https://www.youtube.com/watch?v=5v9e1hPknvA | Gos Training Systems |
| Bench Thoracic Extension | https://www.youtube.com/watch?v=VAzl0iFn_rk | Dr. Christy Lee |
| Chin Up (Assisted) | https://www.youtube.com/watch?v=bs02BThv4Lc | Live Lean TV Daily Exercises |
| Couch Stretch | https://www.youtube.com/watch?v=-rsIS-wl-ig | Seriously Strong Training |
| Dead Hang | https://www.youtube.com/watch?v=g0I7Jv3oqKw | Move All Ways |
| Doorway Chest Stretch | https://www.youtube.com/watch?v=YAtrTy1C2Fs | Melissa Cormier |
| Drop and Stick | https://www.youtube.com/watch?v=J_lxD4n18Fo | Knob Noster Physical Therapy |
| Knee-to-Wall Ankle Stretch | https://www.youtube.com/watch?v=NqgwyM9hXMI | Victoria Park Osteopaths |
| Seated Leg Press (Machine) | https://www.youtube.com/watch?v=7p84pgtt0Ug | ET Fitness LLC |
| Suitcase Carry | https://www.youtube.com/watch?v=y-hn_Ha1-RE | Dr. Carl Baird |
| Thoracic Rotation | https://www.youtube.com/watch?v=917w2gqZwZQ | Petroski Physio |
| Wall Slide | https://www.youtube.com/watch?v=lktFHyGhffk | KAIST Sports-Complex |

- [x] Owner approves the plan for the 16 exercises (2026-12-22).
- [ ] Owner watches the videos and swaps any that do not fit, before merge.
- [x] Test first: every starter exercise except Easy Cardio has an animation, photos or a link.
- [x] Add the links; note them in ADR-0024.
- [x] Verify commands, self-review.

Review: lint, typecheck, build and test pass (1006 passed, 2 skipped). In the
built app at 390px: importing again over instructions already imported adds
only the missing links and keeps the lifter's own link; the workout card shows
the video link.

# #119 Tidy up after the exercise pictogram stack

Class: bugfix plus small refactor. One PR.

**Repeated props: draw every one, do not reject.** `checkAnimation` is shared
with the backup restore, which refuses the whole file on the first problem. A
new rejection could make a backup of already stored data impossible to restore.
Drawing keeps every accepted file valid, with no format or ADR change.

- [x] Owner approves the plan.
- [x] Test first: two cables each run from their own anchor to the wrist nearer
  that anchor; two side rollers (`l` and `r`) are both drawn.
- [x] `src/lib/pictogram.ts`: loop over all cables and all side rollers. The
  rope still takes its direction from the first cable.
- [x] Test gaps: a mirrored side roller (the other `x2` branch), and the
  `layers: "front"` order with a cable and a side roller.
- [x] One `formatQuantity(count, singular, plural)` in `src/lib/quantity.ts`,
  with a test, used by all five import components
  (`InstructionsImport` and `StarterImport` had copies too). Not named `formatCount`:
  `src/db/instructions.ts` already exports a different one.
- [x] One `findFileSizeProblem(bytes, maxBytes, noun)` in
  `src/db/programFormat.ts`, used by both imports;
  `findAnimationFileSizeProblem` goes. Messages stay the same.
- [x] Self-review, verify commands, compare the bundled animations' scenes
  before and after (must be identical).

Review: the two repeated-prop tests failed before the fix and pass after it.
The 14 bundled animations give identical scenes at 24 phases, with and without
props. Lint, typecheck, build and test pass (1057 passed, 2 skipped).
