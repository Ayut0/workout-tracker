# Fixtures

Test data for the Strong CSV import, the program import and the animation file.

**Personal data never goes in this repo.** It is public. Every file checked in
here is synthetic: made-up workouts, not anyone's real training log.

The animation file the app ships (`src/assets/exercise-animations.json`,
ADR-0022) is not a fixture and not personal data: it holds only exercise
names, instructions and pose keyframes the owner confirmed as public, without
the generating tool's notes. Don't add to it anything that has not been
confirmed that way, and don't use it as test data in place of
`animation-sample.json`. The starter exercise list
(`src/assets/starter-exercises.json`, ADR-0023) is the same: app data, not a
fixture, holding only names already public in the repo.

- `strong-sample.csv`: a synthetic Strong export used by
  `src/lib/strongCsv.test.ts`. Its weights are in kg and its distances in km.
- `program-sample.json`: a synthetic four-week program (ADR-0019) with a
  deload week and generic, made-up loads, used by `src/db/programFormat.test.ts`
  and `src/db/programImport.test.ts`. Also a starting point for a generator.
- `animation-sample.json`: a synthetic animation file (workout-tracker-animations)
  with two made-up exercises, each with four frames of made-up coordinates; one
  has a `cable` prop with an anchor and a `bench` with a rect. Used by
  `src/db/animationFormat.test.ts`.
- `private/`: git-ignored. Put your real Strong export here (for example
  `fixtures/private/strong.csv`) to try the parser on it locally. Never commit
  it, and never copy rows from it into a checked-in fixture.

`*.csv` is git-ignored everywhere; `.gitignore` re-includes only
`fixtures/strong-sample.csv`. Add any new synthetic fixture to that exception
on purpose, one file at a time.
