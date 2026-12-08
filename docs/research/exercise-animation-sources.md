# Outside exercise animation and image sources

- Date: 2026-12-08
- Issue: #124
- Status: research, no decision recorded yet (see [Open questions](#open-questions))

## 要約（日本語）

- 公開リポジトリと公開サイトに**同梱・再配布してよい**ことが確認できたのは
  **free-exercise-db（Unlicense＝パブリックドメイン宣言）** と
  **wger（CC BY-SA 3.0 / 4.0、項目ごとにライセンスと作者あり）** の2つだけ。
  どちらも**静止画**（free-exercise-db は1種目2枚のJPG、wger は一部の種目のみPNG/WebP、
  ごく一部にMP4動画）で、アニメーションやポーズデータはない。
- **ExerciseDB の GIF** は有料ライセンス（$199〜）で、生ファイルの再配布は禁止。
  公開GitHubにコミットできない。無料版（exercisedb.dev / AscendAPI）はライセンス表示が見つからない。
- **MuscleWiki** はAPI規約で**メディアの保存・キャッシュ・同梱が明示的に禁止**
  （動画はストリーミングのみ）。オフライン前提のこのアプリとは両立しない。
- 研究用ポーズデータ（Fit3D）は**非商用・再配布禁止**。CMU mocap は規約ページを読めず未確認。
- 名前の一致はほぼ期待できない：同梱14種目のうち free-exercise-db と完全一致は
  `Inverted Row` の1件、wger は0件。Strong形式（`Bench Press (Barbell)`）とも
  `Leg Press` と `Plank` 以外は一致しない。使うなら**名前の対応表（エイリアス）**が要る。
- **推奨:** 外部の動画・GIFは使わない。補助として採るなら free-exercise-db の静止画を
  「オンデマンド取得＋キャッシュ」または「選んだ数十種目だけ同梱」とし、出典を記載する。
  ピクトグラムは引き続き自作の録画から作る。最終判断はオーナーが下す（末尾の質問参照）。

## Context

The app ships one animation file, `src/assets/exercise-animations.json`, with
14 pictograms drawn from pose keyframes the owner made from their own screen
recordings ([ADR-0021](../adr/0021-exercise-animations.md),
[ADR-0022](../adr/0022-bundled-exercise-animations.md)). The owner recalls an
early decision to also use animations from an outside library, but no ADR,
issue or transcript records it, and the source is not remembered. This doc
recreates that decision from primary sources.

Constraints that decide the outcome:

- **Public repo and public site.** The repo is public and a pushed file stays
  in history; the app is served from Cloudflare Pages. Anything bundled is
  redistributed to everyone (ADR-0022 Context). A licence that allows "use in
  your app" but forbids redistributing raw files rules out bundling.
- **Local-first, offline.** The service worker precaches the build output, and
  the bundled animations work in airplane mode (ADR-0022). A source that only
  allows streaming cannot work offline.
- **Matching by name.** Imports match an exercise by
  `normalizeExerciseName` in `src/db/index.ts` (trim, collapse spaces,
  lower-case). Library names mostly come from the Strong import, which uses
  `Name (Equipment)`, e.g. `Bench Press (Barbell)` (`fixtures/strong-sample.csv`).
- **Format.** Our pictograms are pose keyframes (`workout-tracker-animations`
  format), not video or images. No outside source found offers data in a form
  that converts to it without redrawing.

This is a reading of licence texts, not legal advice.

## Candidates

### Summary table

| Source | Media | Size | Licence | Bundle in public repo/site? | Attribution | Offline |
| --- | --- | --- | --- | --- | --- | --- |
| free-exercise-db (yuhonas) | Still JPGs, 2 per exercise | 880 exercises, 1,746 images | Unlicense (public-domain dedication) | Yes | None required (credit is courteous) | Yes |
| wger | Still PNG/WebP for some exercises, a few MP4 videos | 982 exercises, 402 images | CC BY-SA 3.0 or 4.0, per item | Yes, with attribution and ShareAlike | Required, per item | Yes |
| Everkinetic data | Exercise data (media unverified) | not counted | CC BY-SA 4.0 | Yes, with attribution and ShareAlike | Required | Yes |
| ExerciseDB.io (paid) | Animated GIFs, 180–1080 px | 1,394 exercises | Commercial licence | **No**: raw-file redistribution forbidden | None found | Only inside a licensed product, not in a public repo |
| ExerciseDB V1 / AscendAPI (free) | Animated GIFs | 1,500 exercises | No media licence found (code AGPL-3.0) | **Unknown → treat as no** | — | — |
| MuscleWiki API | MP4 videos, body maps | 1,900+ exercises, 7,700+ videos | Proprietary API terms | **No**: storing or caching media forbidden | Required disclosure text | **No** |
| Fit3D | Multi-view video + 3D skeletons | 37+ exercises, 611 sequences | Non-commercial research only | **No** | Cite paper | — |
| API Ninjas Exercises | Images (premium only) | 3,000+ exercises | Paid; image terms not found | **Unknown → treat as no** | — | — |

### free-exercise-db (yuhonas)

- **Provides:** one JSON record per exercise (name, force, level, mechanic,
  equipment, primary/secondary muscles, instructions, category) and still
  JPGs (`exercises/<Id>/0.jpg`, `1.jpg`, typically start and end position).
  No GIFs, video or pose data.
  ([README](https://github.com/yuhonas/free-exercise-db/blob/main/README.md),
  [schema.json](https://github.com/yuhonas/free-exercise-db/blob/main/schema.json))
- **Size:** 880 exercises; 873 have 2 images, 7 have none; 1,746 images in all
  (counted from `dist/exercises.json` on 2026-12-08).
- **Licence:** [Unlicense](https://github.com/yuhonas/free-exercise-db/blob/main/LICENSE.md):
  "free and unencumbered software released into the public domain". The data
  is a restructuring of [wrkout/exercises.json](https://github.com/wrkout/exercises.json),
  also [Unlicense](https://github.com/wrkout/exercises.json/blob/master/LICENSE.md)
  ("Open Public Domain Exercise Dataset").
- **Redistribution:** allowed by the licence, in a public repo and on a public
  site.
- **Caveat — image provenance:** neither repo says who made the images or
  that the author had the right to dedicate them. The Unlicense covers what
  the repo author could license; if the images were copied from elsewhere,
  the dedication would not cure that. wrkout sells a separate commercial
  dataset at wrkout.xyz, which suggests the free set is meant to be free, but
  this is not verified.
- **Attribution:** none required. The README credits Ollie Jennings for the
  original dataset; crediting both is cheap.
- **Offline:** feasible. ~1,746 JPGs is too much to precache whole; either
  bundle a chosen subset or fetch on demand from
  `raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/...` and
  cache at runtime (a new cross-origin fetch; see Open questions).
- **Names:** Title Case, `Equipment Movement - Variant`, e.g.
  `Barbell Bench Press - Medium Grip`, `Barbell Squat`. Exact
  `normalizeExerciseName` matches: 1 of our 14 (`Inverted Row`); of the
  Strong fixture's 6 names, 2 (`Leg Press`, `Plank`). `Bench Press (Barbell)`
  vs `Barbell Bench Press - Medium Grip` needs an alias.

### wger

- **Provides:** exercise text in many languages, still images (PNG, newer
  ones WebP, thumbnails as PNG) for some exercises, and a few MP4 videos
  (e.g. exercise 12: 1920×1080, 21 s, 14.6 MB). Many exercises have no media.
  ([API: exerciseinfo](https://wger.de/api/v2/exerciseinfo/?limit=2),
  [API: exerciseimage](https://wger.de/api/v2/exerciseimage/?limit=3))
- **Size:** 982 exercises, 402 images (API `count`, 2026-12-08). Read access
  needs no API key.
- **Licence:** code [AGPL-3.0-or-later](https://github.com/wger-project/wger/blob/master/LICENSE.txt);
  exercise data "Creative Commons (see individual entries)"
  ([README](https://github.com/wger-project/wger#license)). The API carries
  per-item fields: `license` (1 = CC BY-SA 3.0, 2 = CC BY-SA 4.0),
  `license_author`, `license_author_url`, `license_derivative_source_url`,
  `author_history`, and on images `is_ai_generated`. Licences can differ
  between an exercise, its translations and its images. The
  [docs](https://wger.readthedocs.io/en/latest/) note some images came from
  Wikipedia (see the SOURCES files). Some images are credited to Everkinetic.
- **Redistribution:** allowed under CC BY-SA, with attribution and a licence
  notice per item, and ShareAlike: an adapted image (e.g. recoloured or
  redrawn into a pictogram) must be released under CC BY-SA too. Only the
  media, not our code, would be affected.
- **Attribution:** required per item (creator, licence, link). Many items
  have an empty `license_author`, which makes correct credit harder; those
  should be skipped or credited to "wger contributors" with a link.
- **Offline:** feasible for a chosen subset; videos are too large to precache.
- **Names:** Title Case plain English (`Arnold Shoulder Press`,
  `Seated Hip Adduction`, `2 Handed Kettlebell Swing`). Exact matches: 0 of
  our 14; 2 of the Strong fixture's 6 (`Leg Press`, `Plank`).
- The terms of service page ([wger.de/en/software/terms-of-service](https://wger.de/en/software/terms-of-service))
  was behind a bot check and was not read.

### Everkinetic

- [everkinetic/data](https://github.com/everkinetic/data) is "Open data
  project based on everkinetic.com", licensed
  [CC BY-SA 4.0](https://github.com/everkinetic/data/blob/main/LICENSE.md).
  Everkinetic illustrations appear in wger under CC BY-SA. The site
  everkinetic.com did not load (TLS error), so whether the repo includes the
  illustrations, and how many, is unverified. Same obligations as wger.

### ExerciseDB

Two products share the name.

- **ExerciseDB.io** (DevWorx Consulting, LLC): 1,394 exercises with animated
  GIFs, one-time purchase ($199 Starter: 180/360 px; $599 Pro: up to 1080 px)
  ([exercisedb.io](https://exercisedb.io)). The
  [terms](https://exercisedb.io/terms) keep all rights with ExerciseDB.io, call
  it "a limited-use access license", allow GIFs only "in conjunction with" the
  data, and forbid to "resell, redistribute, or otherwise sublicense the
  dataset or the GIF visuals as raw files". Committing GIFs to a public repo
  publishes them as raw files, and anyone can download them from a public
  site's precache, so this does not fit. No attribution term found.
- **ExerciseDB V1 / AscendAPI** (free, "1,500 exercises with GIFs. No
  sign-up, no API key", [exercisedb.dev/docs](https://exercisedb.dev/docs)):
  the [GitHub repo](https://github.com/ExerciseDB/exercisedb-api) is
  [AGPL-3.0](https://github.com/ExerciseDB/exercisedb-api/blob/main/LICENSE),
  which covers code; no licence for the GIFs was found, and the repo calls its
  endpoints "for exploration only". No stated licence means no permission to
  redistribute.
- **Names:** lower-case `equipment movement` (`barbell bench press`,
  `dumbbell bench press`); would need aliases as for free-exercise-db.
- The RapidAPI listing did not render, so its terms were not read.

### MuscleWiki

- 1,900+ exercises, 7,700+ videos (front/side, male/female), body maps; API
  from free (Playground only) to $199.99/month
  ([api.musclewiki.com](https://api.musclewiki.com/)).
- The [API terms](https://api.musclewiki.com/api-terms) (updated 2026-10-08)
  forbid downloading or storing videos, thumbnails or body maps "for offline
  storage, CDN storage, cloud storage, or any use outside transient caching";
  videos may only be streamed. Text may be cached 30 days, thumbnails 24
  hours. Required disclosure: "Exercise data and videos provided by
  MuscleWiki.com", and branding in videos must not be cropped.
- This conflicts with bundling, precaching and backups (ADR-0021 carries
  animations in backups), and needs a paid key the client would expose.
  Not usable here. The main site's terms returned 403 and were not read.

### Pose / motion-capture data

- **Fit3D** ([fit3d.imar.ro](https://fit3d.imar.ro/)): 3D skeletons for 37+
  exercises, the closest fit to our keyframe format, but the
  [licence](https://fit3d.imar.ro/legal) is non-commercial research only and
  forbids making it "available in any form to any third party" without
  written permission. Not usable.
- **CMU Graphics Lab Motion Capture Database** (mocap.cs.cmu.edu): commonly
  described as free for any use, but its pages failed TLS verification and
  the terms were not read. It holds few gym exercises. Unverified; not
  recommended without reading the terms.
- No credible open source of gym-exercise pose keyframes was found. Our own
  recordings remain the only source for pictograms.

### Other

- **API Ninjas Exercises** ([api-ninjas.com/api/exercises](https://api-ninjas.com/api/exercises)):
  3,000+ exercises, images premium only; commercial use needs a paid plan;
  image licence not stated. Not usable for bundling.
- **wrkout.xyz** commercial dataset (2,500+ exercises, videos): paid, terms
  not read.

## Name mapping

Matching by `normalizeExerciseName` only removes case and spacing
differences. Every source names exercises differently from Strong and from
our pictograms:

| Ours / Strong | free-exercise-db | wger | ExerciseDB |
| --- | --- | --- | --- |
| `Bench Press (Barbell)` | `Barbell Bench Press - Medium Grip` | `Bench Press` | `barbell bench press` |
| `Squat (Barbell)` | `Barbell Squat` | `Squats` | not checked |
| `Inverted Row` | `Inverted Row` (exact match) | `Inverted Rows` | not checked |

(free-exercise-db and wger cells checked against their data on 2026-12-08;
the ExerciseDB name is from its published sample. Note wger's plural
`Inverted Rows`: even near-identical names miss.)

Using any outside source would need a curated alias table
(source id → our name), reviewed by hand, rather than automatic matching. A
fuzzy matcher would risk attaching the wrong picture silently, which the
import rules avoid today (unmatched names are skipped and listed).

## Recommendation

1. **Do not use outside animations or videos.** Every GIF/video source found
   (ExerciseDB, MuscleWiki, wrkout commercial) forbids redistribution or
   storage, and the only pose dataset (Fit3D) is non-commercial. Keep making
   pictograms from the owner's own recordings (ADR-0021/0022).
2. **If a fallback picture is wanted for exercises without a pictogram,**
   use **free-exercise-db** still images: public-domain dedication, no
   attribution duty, 2 images per exercise that could alternate as a crude
   two-frame "animation". Credit yuhonas/free-exercise-db and
   wrkout/exercises.json anyway, and accept the unverified image provenance.
   wger is the second choice: properly licensed but per-item attribution and
   ShareAlike, and patchier image coverage.
3. **Map by a hand-made alias table**, scoped to the exercises the owner
   actually logs, not the whole catalogue.
4. **Record the decision in an ADR** (the original one was lost), including
   which source, how it is attributed, and whether images are bundled or
   fetched.

## Open questions

The owner must decide:

1. **Is a fallback picture wanted at all**, or are the 14 own pictograms
   (plus more made later) enough?
2. **Bundle or fetch?** Bundling a chosen subset keeps the app offline and
   adds no outside request, but grows the precache. Fetching on demand from
   GitHub adds the app's first third-party request (it currently talks only
   to its own notification worker) and leaks which exercises the lifter
   views to GitHub.
3. **Accept free-exercise-db's unverified image provenance?** If not, wger
   with per-item attribution is the alternative.
4. **Where to show attribution** (Settings → About, or next to the image)?
5. **How many exercises**, and who curates the alias table (the owner's
   logged exercises only, or a broader set)?
6. **Does the earlier "outside library" decision ring a bell** from this list
   (ExerciseDB and free-exercise-db are the most common in open-source
   fitness apps)? If it was ExerciseDB or MuscleWiki, it should be recorded as
   rejected for licence reasons.
