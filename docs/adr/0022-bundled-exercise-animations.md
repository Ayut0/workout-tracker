# 0022. Bundled exercise animations: the app ships one animation file

- Status: accepted; superseded in part by ADR-0024
- Date: 2026-12-08
- Supersedes in part: ADR-0020 ("the app ships none": no exercise wording in
  the repo) and ADR-0021 ("Imported from a file, not bundled")

> Superseded in part by [ADR-0024](0024-bundled-exercise-instructions.md):
> the app also ships an instructions file; this one is no longer the only
> shipped file.

## Context

ADR-0021 made animations something the lifter imports from a file they made,
and ADR-0020 kept all exercise wording out of the repo. In practice the file
has to be sent to the phone before it can be picked, which is the step that
keeps the pictograms from being used (#121). The owner wants one button in
Settings that imports the 14 animations they made.

The repo and the production site are public, and a pushed file stays in the
history. Before the file was committed the owner confirmed that:

- the instructions text is their own wording, not a copy of the source
  videos' captions or narration;
- the 14 exercise names and their instructions may be public;
- the generating tool's notes (`adjust`, `method`, `polish`) are left out.
  The app drops them on save anyway (ADR-0021), and `adjust` describes how
  the source clips were redrawn.

The pictograms are drawn from pose keyframes, not video frames, so no video
content is shipped.

## Decision

- **The app ships one animation file:** `src/assets/exercise-animations.json`,
  in the existing `workout-tracker-animations` format, without `adjust`,
  `method` or `polish` (a test fails if any comes back). Only data the owner
  confirmed as public goes in it; personal data still never goes in the repo
  (`fixtures/README.md`).
- **Imported on request, through the same flow.** Settings → Exercise
  animations → *Import included animations* loads the file on demand
  (`readBundledAnimations`, a dynamic `?raw` import) and runs the same
  check → preview → confirm as a picked file. Nothing is imported on start-up,
  so the lifter sees what changes before it is written.
- **ADR-0021's import rules are unchanged:** fill only empty fields, never
  create or delete an exercise, skip and list names not in the library, and
  replace the animation of a match.
- **Offline:** the dynamic import makes the file its own JS chunk, which the
  service worker precaches with the other build output (`injectManifest`'s
  default globs include `*.js`), so the import works in airplane mode.
- **Importing from a file stays**, for exercises added after this release or
  made by the lifter.

## Consequences

- About 140 KB more in the precache (the file as formatted), but not in the
  start-up bundle.
- A change to a shipped animation is a code change and a release; the lifter
  imports again to get it, and the new one replaces the old.
- A shipped exercise named differently in the lifter's library is skipped
  and listed; they rename it or import their own file.
- ADR-0020's "the app ships none" and ADR-0021's "imported from a file, not
  bundled" are superseded on this point only.
