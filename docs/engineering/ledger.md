# Change ledger

**What this is.** A record of every change: what was done, why, how it is proven, and which docs
moved with it. `CLAUDE.md` rule 6 makes an entry part of "done". Newest first.

**How to add an entry.** Copy the template, fill every field, and add it at the top of §2 in the same
change as the work. If a test was changed after it failed, also add a row to §1. Then update the
weekly plan (`docs/product/weekly-delivery-plan.md`) and, only if a product decision changed, the
product definition.

```markdown
### YYYY-MM-DD · <short title>
- **What and why:** <one or two sentences; link the brief or finding ids>
- **Proven by:** feature `<file>` (seen failing first) · unit `<file>` · E2E `<file>` · sabotage check: <yes/no>
- **Files:** <main files or folders>
- **Findings closed:** <ids or "none">
- **Tests changed after a failure:** <"none", or ids of rows in §1>
- **Docs updated:** <technical guide / architecture / register / CLAUDE.md / weekly plan / product definition>
- **Commit:** <hash, or "uncommitted">
```

---

## 1. Test changes after a failure

`CLAUDE.md` rule 1: a failing test is fixed in the code. A test may change only when the test itself is
shown to be wrong, and every such change is listed here with its evidence, so it can be challenged.

| Id | Date | Test | What failed | Evidence the test (not the code) was wrong | What changed |
|---|---|---|---|---|---|
| TC1 | 2026-11-17 | `tools/geo/test/hydro-and-lakes.test.ts` (carveChannel) | Midpoint height was 74.48, test expected 75 ± 0.5 | The requirement is "water level falls from 90 to 60 along the river". Carving lowers a band about 3 cells wide, so the sampled midpoint averages neighbouring carved cells. The test assumed a 1-cell channel, which no requirement states | Tolerance ± 1.5, with the reason in a comment |
| TC2 | 2026-11-17 | `tests/e2e/geo/generator-cli.e2e.test.ts` | Sources listed GLO-90 only; the test expects GLO-30 too | The test asserts that HD patches use 30 m data, but its own parameters (128 px patches) never reached the 30 m threshold, so it was not testing what it claimed | Patch texture size raised to 1024 so the 30 m path is really exercised |
| TC3 | 2026-11-16 | `tests/e2e/web/bundle-budget.e2e.test.ts` | First load measured 205.6 kB | Under Vitest `NODE_ENV=test`, so the build bundled React's development mode. That is not what ships (the shipped build measured 143.9 kB) | Build forced to production mode |
| TC4 | 2026-11-19 | `tests/e2e/web/see-in-3d.e2e.test.ts` | Type error found by the new test type-check (T4) | The skip check passed file *contents* to `isLfsPointer`, which takes a *path*; a real pointer read as "not a pointer" (findings register T3) | Path passed. Before: a committed pointer returned `false`; after: `true` |
| TC5 | 2026-11-19 | `tests/e2e/web/bundle-budget`, `camera-device-check`, `see-in-3d`, `tier-c-two-day-mastery` | Production builds offered no lessons after the S1 fix | The product rule changed by decision (S1: draft packs never ship in production). These tests play the draft Kenya lessons, so they now build as a labelled rehearsal (`VITE_ALLOW_DRAFT_CONTENT=true`). The rule itself is tested in `tests/e2e/web/approved-content.e2e.test.ts` | Override added, with a comment naming S1 |
| TC6 | 2026-11-19 | `tests/e2e/web/session-boundary.e2e.test.ts` | Expected 1 `GET /v1/profiles` on load, saw 2 | The build was React development mode (StrictMode runs effects twice), and request counting also met the cross-origin preflight. Neither is product behaviour. The leak test still fails with the fix removed (sabotage check) | Production build; family A's request identified by its token, not by counting |
| TC7 | 2026-11-19 | `tests/features/api/sign-in-is-rate-limited.feature.test.ts` (school network) | Timed out at Vitest's 5 s default | The scenario performs about 50 real password hashes (scrypt), which take about 8 s. The behaviour was correct; the harness time limit was too short | Scenario timeout 60 s |
| TC8 | 2026-11-19 | `tests/features/web/progress-is-kept-and-synced.feature.test.ts` | Type error found by `typecheck:tests` | The test declared its own partial type for the sync result instead of the real `SyncOutcome` | Uses `SyncOutcome` |
| TC9 | 2026-11-17 | `tests/features/geo/kenya-3d-assets.feature.test.ts` (Tana length) | Not a failure: the brief's 850-1,150 km band was lowered to 550-1,150 km **before the first run**, with no evidence | Found in the re-audit. The brief's band came from the quoted ~1,000 km for the whole river in full detail; the surveyed Natural Earth line, our actual reference, is about 760 km for the whole river. Both bands were guesses | Replaced by a comparison with the surveyed line over the same stretch (within 15%), from a committed public-domain fixture |
| TC10 | 2026-11-22 | `apps/web/test/three.test.ts` ("fetches nothing extra for a mountain patch") | Not a run failure: a review finding (CR94) | The test was written in the first review round (CR39) and asserted that a patch view needs no water outlines. `planScene` does use outlines in patch mode (it keeps water whose outline is in view), so the test encoded the bug. Evidence: `apps/web/src/three/plan.ts`, the lake and river filters apply to every non-overview mode | Replaced by the correct requirement: a patch view fetches both outline files; the code was fixed to match |
| TC11 | 2026-11-22 | `tests/e2e/web/see-in-3d.e2e.test.ts` ("reports missing assets") | Timed out after the offline shell (ADR-0011) was added | The test simulates a missing 3D manifest with `page.route`. Since the service worker controls the page, 3D files are fetched by the worker, and Playwright's `page.route` does not see a worker's requests (Playwright documents this; `context.route` does in Chromium). The product behaviour under test (an alert and a way back to the map) was unchanged | Moved the interception to `context.route`; same 404, same assertions. Recorded in CLAUDE.md conventions |
| TC12 | 2026-12-25 | `vitest.config.ts` (time limits of the `features` project) | Time-outs at Vitest's 5 s default on cold full runs, in DIFFERENT tests each time (21 and 22 Nov; 25 Dec: six files on one run, five other tests on the next) | Not the code: starting the API takes 0.4 s when measured alone, no assertion ever failed, and the following run passed 154/154 with nothing changed. The time goes on loading modules in 22 workers at once from a cold disk (71% of the slow run was imports) | The `features` project gets the limits the `e2e` project already had (30 s a test, 60 s a hook). No assertion changed; scenarios about speed (CR27, CR91) still assert their own times |
| TC13 | 2026-12-25 | `tests/e2e/web/motion.e2e.test.ts` (river draws itself; new the same day) | 2 of about 10 runs: `expected 0.905879 to be less than 0.9` | The river is drawn over 4.2 s with a gentle start, so about 10% is drawn after 1 s, and `expect.poll` gives up after 1 s by default: the limit sat exactly on the value. The movement is as the brief's demo | The wait is 4 s. The condition is unchanged, and the next lines still require the river to be on its way and then whole |
| TC14 | 2026-12-25 | `tests/e2e/web/session-boundary.e2e.test.ts` (positive control: a valid sign-in loads the child) | Once, not found within `expect.poll`'s default 1 s; passed in the runs before it | It is the first page of a cold browser and API, and the test is about what loads, not how fast. No product rule sets 1 s | The wait is 10 s. The assertions, including exactly one list request, are unchanged |
| TC15 | 2026-12-25 | `tests/e2e/web/see-in-3d.e2e.test.ts` ("raises the mountain"; T9) | Timed out in the full run; alone, the "before" and "after" pictures were identical | Not the product, nor the motion work: the last commit, built and run through the same steps, gave identical pictures 2 times in 2. The rise (seconds) can finish while a software-rendered picture is being taken | Nothing loosened. The test holds the page's animation frames while it takes a picture, stops at the first ready frame, and now also requires the recorded heights only ever to rise, ending at full height. Sabotage then showed that a dead drag was never caught, because the "Map data" panel opened between the pictures: the comparison now starts after it opens |
| TC16 | 2026-12-25 | `tools/geo` unit tests (time limit; seen in CR78's test) | One time-out at Vitest's 5 s default, with eight suites running at once | It copies a folder of generated files; 1.2 s alone, and the suite passed 101/101 alone with nothing changed. Same cause as TC12 | 30 s for this workspace, as the feature and E2E projects have. No assertion changed |
| TC17 | 2026-12-25 | `tests/e2e/web/motion.e2e.test.ts` (glides to the answer) | "Compass quest" matched two buttons | The test leaves that mission in the middle and starts it again. By the approved brief (`break-and-resume.md`) an unfinished mission now offers "Carry on" and "Start again" | It presses "Start again: Compass quest". What it checks is unchanged |
| TC18 | 2026-12-25 | `tests/e2e/web/two-tabs.e2e.test.ts` (a tab closed in the middle of its saves) | "The map is broken!" matched two buttons | The first tab answers one question and closes, so the second tab rightly offers "Carry on" and "Start again" (approved brief, as TC17) | Both tests start the mission from its first question with whichever button is there. The checks on saved answers are unchanged |
| TC19 | 2026-12-25 | `new-phone`, `offline-reopen`, `tier-c-two-day-mastery` E2E tests (creating an account) | "Create account" is no longer on the sign-in form | The founder asked for sign-up like AfyaCare's, where it is its own form (A1) | They press "Create an account" first. Every check is unchanged |
| TC20 | 2026-12-25 | `tests/e2e/web/session-boundary.e2e.test.ts` (eight tests after the sign-out test) | Their shared sign-in was refused | An earlier test signs out with the sign-in they share. Signing out now ends it on the server, as D4 requires (ADR-0012); before, the token went on working, which was finding S4 | The sign-out test signs in for itself. No check changed |
| TC21 | 2027-01-01 | `tests/features/api/consent-and-profiles.feature.test.ts` (the exact fields of a child) | The profile answer now also has `picturesTag` | The test guards against storing personal data. The approved brief (`shared-phone.md` §5) adds this field; it is a hash that changes with the pictures and says nothing about the child | The field is added to the list, which stays exact |
| TC22 | 2027-01-01 | `session-boundary`, `new-phone` E2E tests (choosing a child) | Choosing a child in the list no longer opens them | Decision D5: a child is opened with their pictures | A helper chooses the child and taps the pictures. Every check is unchanged |
| TC23 | 2027-01-01 | `who-is-playing`, `who-is-playing-card` feature tests (new the same day, before their first pass) | One compared a saved place without its owner field; one used a pretend storage that forgot what it was given | Mistakes in the new tests' own setup; the app's own reading and saving was right | The place is compared on the fields it was given; the storage remembers |
| TC24 | 2027-01-01 | `vitest.config.ts` (how long E2E tests wait for a screen) | `session-boundary`: a message, and in another run the signed-in screen, did not appear within `expect.poll`'s default 1 s, with other suites running at once | Each passed in every other run, also under load (5 of 5). They test what appears, not how fast, and no product rule says 1 s; TC13 and TC14 were the same limit | E2E tests wait up to 10 s for a condition. No condition changed |
| TC25 | 2027-01-01 | `tests/features/content/pack-rules.feature.test.ts` (the same hint id in two tasks) | The pack was refused | The test renames a hint, but the question's sentence still named the old one. Refusing a hint that does not exist is right | The hint is renamed where it is used too |
| TC26 | 2027-01-01 | Eight E2E files that type an explanation | The text box is no longer the first thing shown | The approved AI plan: "the sentence builder shown first" | They press "I will write it myself" first. Every check is unchanged |
| TC27 | 2027-01-01 | `tests/features/content/teacher-review-pack.feature.test.ts` (right answers are marked, and only those) | Found 19 marked answers, expected 17 | The test counted the missions' questions only. The two new challenges have a question each, and their answers must be marked too | The count includes them; it stays exact |
| TC28 | 2027-01-01 | `offline-reopen`, `tier-c-two-day-mastery` E2E tests (the weekly report) | The skill's line no longer says "practising" or "★ mastered" | The approved brief (`weekly-card.md`) groups skills under "Still practising" and "Mastered this week" | They look for the skill under the right heading |
| TC29 | 2027-01-01 | `apps/api/test/classes.test.ts` (same mastery rules as the phone; new the same day, before its first pass) | Three right answers on three days gave "practising", expected "mastered" | The product rule needs an accepted explanation too (`requireExplanation`); the made-up answers had none | One of them is an explanation |
| TC30 | 2027-01-01 | `web/session-boundary` E2E (CR24: a pending explanation is dropped) | Would wait for a request that is now never sent | The approved brief (`private-answers.md`) says an answer the phone accepts is not sent; the test used one | It misses once with tiles, then writes an answer that needs a second look. A result given to the wrong child would still be saved, so the check keeps its strength |
| TC31 | 2027-01-01 | `web/private-answers` feature (new the same day, before its first pass) | The "unsure" answer was accepted by the phone | "up there" and "snow" are both evidence in the pack, so the made-up answer was a right one | Another answer, with one piece of evidence |
| TC32 | 2027-01-02 | `tests/e2e/web/region-atlas.e2e.test.ts` (the helper that taps a region) | The game did not accept Lamu, once; it asks for random counties | The helper tapped the first point it found, 4 pixels from a corner. A probe showed the browser giving that tap to Garissa. A finger aims at the middle | It taps where the region has the most room around it. No check changed |
| TC33 | 2027-01-02 | `tests/features/content/teacher-review-pack.feature.test.ts` (right answers are marked, and only those) | Found 23 marked answers, expected 19 | As TC27: the four new questions along the river are questions too, and a teacher must see their right answers marked. The test counted only missions and challenges | The count includes them, and the test first checks that the pack has some; it stays exact |

### Re-audit of TC1-TC9 (19-21 November 2026)

Every row above was re-examined under the rule "fix the code, not the test". Outcome per row:

| Id | Verdict | What was done |
|---|---|---|
| TC1 | **The change had weakened the test.** "± 1.5 m" would have passed with the water buried 1 m under the land | Replaced with the requirement at every cell the river crosses: the bed is never above the water, and at most two cells' drop below it. Sabotage (bed + 1 m, bed - 5 m) fails both ways. The code was already right |
| TC2 | Justified, but left a gap | Added: the real Kenya HD patches must be made from the 30 m data (brief section 4.2) |
| TC3 | Justified, but left a gap | Added: the bundle test proves it measured a production build (no React developer warnings); sabotage with a development build fails |
| TC4 | Stands | The test type-check (T4) now guards it |
| TC5 | Stands | Product rule change (S1); the rule itself has its own E2E test |
| TC6 | Justified, but the test had been loosened from "one request" to "at least one" | Added: the production app fetches the children list exactly once (paid data). Sabotage that fetches twice fails |
| TC7 | Stands | A time limit for 50 real password hashes, not a behaviour |
| TC8 | Stands | A type mistake in the test |
| TC9 | **Unsupported band, both before and after** | Grounded in the surveyed river (`tests/features/fixtures/natural-earth-tana.geojson`); traced 751 km against about 704 km surveyed over the same stretch |

Not in this table, because they were made before the code existed or only made tests stricter: new
tests written red-first, the password-never-printed assertion added to the fail-closed test (T7), and
positive controls added to existing scenarios.

---

## 2. Entries

### 2027-01-02 · Four more ways to learn from the map
- **What and why:** the founder asked for four more features on the map. Colour it by people, land or people for each square km, and compare two counties;
  guess a county from clues; travel from county to county; and questions on the way down the River Tana ([brief](../briefs/map-games.md)).
- **Proven by:** feature `mission/travel-the-map`, `content/map-by-numbers`, `web/river-questions` (seen failing first) · unit `packages/mission/test/region-trip`,
  `packages/content/test/atlas-numbers`, `apps/web/test/{atlas-layout,river-journey}` (written after the code this time, not before) · E2E `web/region-atlas`, `web/rivers-that-move` · sabotage check: yes, six breaks, each caught
- **Found on the way and fixed:** on a small phone the clues pushed the place being shown off the screen; the first river question came just before the water stopped;
  a question could appear below the screen; the first fix for that crashed the panel (an effect returned what `scrollIntoView` returns, which newer Chrome makes a promise)
- **A weak test, found by sabotage:** the small-phone check passed without the fix, because the test had scrolled the page itself. It now starts from the top
- **Seen with no free memory:** two runs of `web/region-atlas` ended in "memory allocation failed" (0 to 0.5 GB free), and in one of them the travel test timed out. The file then passed 13 of 13, and the travel test 8 of 8 with random trips. No time limit was changed
- **Not checked:** a real phone. The questions and clues are drafts; whether each clue fits only one county needs a teacher
- **Files:** `packages/mission/src/region-trip.ts`, `packages/content/src/{atlas,schema,validate,review-sheet}.ts`, `apps/web/src/components/{RegionAtlas,RegionPage}.tsx`, `lib/atlas-layout.ts`, `three/{StopQuestion,Viewer3D}.tsx`, `three/river-journey.ts`, `kenya-counties.json` (0.3.0), `kenya-explorer.json` (0.5.0)
- **Findings closed:** none
- **Tests changed after a failure:** TC33
- **Docs updated:** brief, two older briefs, architecture, technical guide, CLAUDE.md, weekly plan, product definition, guides 22, 23 and 24
- **Commit:** this one

### 2027-01-02 · Rivers that move, with sound, and a page about each county
- **What and why:** two requests of the founder. Opening a river in 3D follows its water from source to mouth, with water sound that can be switched off
  and stays off ([brief](../briefs/moving-rivers.md)). Tapping a county puts a page about it in place of the lessons: people and size from the 2019
  census, six topics in two languages, its neighbours ([brief](../briefs/region-atlas.md)).
- **Proven by:** feature `web/rivers-that-move`, `content/region-atlas` (seen failing first) · unit `apps/web/test/river-journey` · E2E `web/rivers-that-move`
  (sound measured where it leaves for the loudspeaker), `web/region-atlas`, `web/narration`, `web/see-in-3d` · sabotage check: yes, five guards broken, each caught
- **Found by looking at the pictures, with every test green:** the land buried most of the river; the sea covered low land at the coast (there before this change);
  a river did not fit on an upright phone. All fixed; the coast and the fit now have tests
- **Seen once, not explained:** the new narration test ("makes way for the voice") failed on its first run and passed in every run since. It now first checks that the voice is playing
- **Not checked:** frame rate and sound on a real phone. The county sentences are drafts without a cited source and need a teacher
- **Files:** `apps/web/src/three/{river-journey,water-sound,plan,terrain}.ts`, `Viewer3D.tsx`, `components/{RegionAtlas,Listen}.tsx`, `App.tsx`, `packages/content/src/{atlas,review-sheet}.ts`, `packages/content/atlases/kenya-counties.json` (0.2.0)
- **Findings closed:** none
- **Tests changed after a failure:** TC32
- **Docs updated:** both briefs, 3D brief, architecture, technical guide, CLAUDE.md, weekly plan, product definition, guides 02, 22 and 23
- **Commit:** this one

### 2027-01-02 · A map of all 47 counties
- **What and why:** the founder asked for all counties, tap and learn. A region atlas is a content drop: words by hand, outlines generated from an
  open boundary file (geoBoundaries, public domain). Tap to learn, zoom and drag, and "find it", where a wrong tap answers with a compass direction
  ([brief](../briefs/region-atlas.md)).
- **Proven by:** feature `content/region-atlas`, `mission/find-it` (seen failing first) · unit `map-zoom`, `region-record`, `atlas-layout` · E2E `web/region-atlas` ·
  sabotage check: yes, seven guards broken, each caught
- **Files:** `packages/content/src/atlas.ts`, `packages/content/atlases/`, `packages/mission/src/find-it.ts`, `scripts/region-shapes.mjs`,
  `apps/web/src/components/RegionAtlas.tsx`, `apps/web/src/lib/{map-zoom,atlas-layout,atlas-selection,bookmarks,river-lines}.ts`, `apps/web/vite.config.ts`
- **Found by the tests:** a town placed in the sea (Kilifi); "not saved" was not shown, because the app's storage answers `false` instead of failing
- **Findings closed:** none
- **Tests changed after a failure:** none
- **Docs updated:** technical guide, architecture, data model, CLAUDE.md, weekly plan, product definition, manual guide 22
- **Commit:** this one

### 2027-01-02 · Listening to the lessons
- **What and why:** a Listen button reads questions, hints, answers, introductions and places aloud, where a person has recorded those exact words ([brief](../briefs/narration.md), P3). `npm run narration` writes the voice artists' script. Content version 0.4.1 (the unused `narrationKey` is gone; no word changed).
- **Proven by:** feature `content/narration` (seen failing first) · unit: none beyond these, which test the pure functions directly · E2E `web/narration` (the browser's own player reports that it plays; also without a connection) · sabotage check: yes (a recording of other words, sound after the child went on, a phone saving data: each turned a test red)
- **A test that could not fail, found by sabotage:** the tone in the E2E test ended by itself while the test waited for it to be stopped. Tones of 18 seconds and a 3 second limit fixed it, before its first commit
- **Files:** `packages/content/src/narration.ts`, `delivery-budget.ts`, `scripts/narration.mjs`, `apps/web/vite.config.ts`, `src/lib/{narration,voice}.ts`, `src/components/{Listen,MissionPlayer}.tsx`, `App.tsx`, `three/Viewer3D.tsx`, `.gitattributes`
- **Findings closed:** none; P3 has its player and waits for recordings
- **Tests changed after a failure:** none committed before (two set-up mistakes in the new E2E test were corrected while writing it)
- **Docs updated:** technical guide, architecture change log, weekly plan, register, CLAUDE.md, guide 21
- **Commit:** this commit

### 2027-01-01 · The fair-marking check, and a marking mistake it found
- **What and why:** two teachers mark answers in a spreadsheet; one command says go, fix or stop for the gates of the product definition ([brief](../briefs/fair-marking.md), P5). It calls no AI. **Found while trying it:** copying out the question was accepted as an explanation in four of six missions. An answer now needs one idea the question did not give (A10).
- **Proven by:** feature `tooling/fair-marking`, `content/repeating-the-question` (seen failing first: 10 of 19 cases) · unit `packages/content/test/marking.test.ts` · E2E: the script itself is run on real files; the missions' E2E tests cover the changed checker · sabotage check: yes (the minimum number of answers, and the words of the question: each turned a test red)
- **Files:** `packages/content/src/{marking,rubric}.ts`, `scripts/check-marking.mjs`, `.gitignore`, `docs/manual-tests/files/made-up-marks.csv` (invented, no child wrote it)
- **Findings closed:** A10; P5 has its tool and waits for teachers
- **For the founder and the teacher to confirm:** three meanings in the brief, section 2
- **Tests changed after a failure:** none
- **Docs updated:** technical guide, architecture change log, weekly plan, register, CLAUDE.md, guide 20
- **Commit:** this commit

### 2027-01-01 · What to teach again
- **What and why:** a teacher sees the one mix-up the class most often shows, with a five-minute warm-up, and what is going well ([brief](../briefs/teach-again.md), D11). It uses the answers already stored: no new data about children. Twelve draft warm-ups; content version 0.4.0.
- **Proven by:** feature `api/teach-again`, `web/school-classes` (seen failing first) · unit `apps/api/test/classes.test.ts`, `apps/web/test/pack-selection.test.ts` · E2E `web/teacher-classes`, `web/bundle-budget` · sabotage check: yes (three children at least, two unsure at least, the newest answer counts: each turned a test red; the last one only after a test was added for it)
- **Found by the E2E test and fixed:** the warm-ups made the first download larger than the budget. Words for teachers and parents are no longer sent to children's phones; the budget is unchanged
- **Files:** `packages/content/src/{schema,validate,review-sheet}.ts`, the pack, `apps/api/src/classes/teach-again.ts`, `classes.controller.ts`, `apps/web/src/components/TeachAgain.tsx`, `lib/pack-selection.ts`
- **Findings closed:** none
- **Tests changed after a failure:** none
- **Docs updated:** architecture change log, technical guide, weekly plan, teacher-classes brief, guide 19
- **Commit:** this commit

### 2027-01-01 · Private answers, and `npm run dev` beside another project
- **What and why:** a child's explanation is checked on the phone first and leaves only when a second look is needed, without the family's nicknames, numbers, emails or links, and in 40 words at most ([brief](../briefs/private-answers.md), D11). The API removes the nicknames again before any outside AI. Also: `npm run dev` now takes the next free port when another project uses 3000, and says so.
- **Proven by:** feature `web/private-answers`, two scenarios in `api/ai-explanation-check`, one in `tooling/one-command-dev` (all seen failing first) · unit `packages/content/test/private-answer.test.ts` · E2E `web/private-answers` (the request is read in the browser), `web/session-boundary` · sabotage check: yes (phone-first, names on the phone, names on the server, the word limit: each turned a test red)
- **Seen:** the browser test failed twice while the computer had under 0.5 GB of free memory (the API did not start in time; both tests timed out). It passed alone before and after on the same code
- **Files:** `packages/content/src/private-answer.ts`, `apps/web/src/lib/private-check.ts`, `App.tsx`, `MissionPlayer.tsx`, `apps/api/src/explanations/`, `scripts/dev.mjs`, `scripts/dev-plan.mjs`
- **Findings closed:** none; S3 and CR5 reduced, still D3
- **Tests changed after a failure:** TC30, TC31
- **Docs updated:** ADR-0005 amended, flow 1, architecture, technical guide, register, weekly plan, guide 18
- **Commit:** this commit

### 2027-01-01 · A guest who becomes a child keeps their place, and the older guides walked again
- **What and why:** when a parent added their first child during a mission, the answers moved to the child but the place did not. An unfinished mission asked the same questions again, and a finished one started again by itself. Now the place, the play time and the challenges done at home move too, and the open mission closes to the list. Found by walking guide 08.
- **Proven by:** unit `apps/web/test/bookmarks.test.ts` and E2E `web/family-on-one-phone` ("added in the middle"), both seen failing first
- **Files:** `apps/web/src/lib/bookmarks.ts` (`adoptRecords`), `App.tsx`, `FamilyPanel.tsx`
- **Findings closed:** none (new, fixed at once)
- **Tests changed after a failure:** none
- **Docs updated:** guides 00, 01, 08 and 09 had steps from before the secret pictures and the word tiles. Guides 01, 03, 05, 08 and parts of 02, 06, 07, 09 and 10 were walked by a script in the running app; a real camera, a phone, 3D by hand and stopping the server were not
- **Seen in the full run:** `see-in-3d` ("raises the mountain") timed out twice while another project's tests used the same computer. It passed alone on this code and on the last commit's web code. Nothing was changed
- **Commit:** this commit

### 2027-01-01 · Teacher classes
- **What and why:** a teacher makes a class and a code; a parent decides, with their password, whether a child joins; the teacher sees nicknames and a status per skill ([brief](../briefs/teacher-classes.md), D7). Off for real children until the school's legal role is settled.
- **Proven by:** feature `api/teacher-classes`, `web/school-classes` (seen failing first) · unit `apps/api/test/classes.test.ts` · E2E `api/teacher-classes` (limits under simultaneous requests, real Postgres), `web/teacher-classes` · sabotage check: yes (joining without the password, no limit on tries, no owner check, no lock while joining: each turned a test red)
- **Found by the E2E test and fixed:** on a phone, the wide table pushed the whole page sideways. **Found by walking the guide and fixed** (test first): the heading said "0 children" above a table with one.
- **Files:** `apps/api/src/classes/`, both stores, `db/schema.ts`, migration `0002`, `config.ts`; `apps/web/src/components/{Classes,JoinClass,TeacherClasses,ClassTable}.tsx`
- **Findings closed:** P6, CR16; D7 built except the legal question
- **Tests changed after a failure:** TC29
- **Docs updated:** ADR-0014, data model, flow 14, components, runbook (settings, backups, a teacher who leaves), technical guide, register, weekly plan, product definition, CLAUDE.md, guide 17
- **Commit:** this commit

### 2027-01-01 · Explorer challenges, and the parent's weekly card
- **What and why:** learning goes home. A child gets two safe things to do away from the phone; a parent's report becomes a card with one
  three-minute activity to do together and a Share button. The shared text has no child's name. The words are drafts, content version 0.3.0.
  Briefs: `explorer-challenges.md`, `weekly-card.md`.
- **Proven by:** features `content/at-home`, `web/weekly-card`, new steps in `api/offline-sync-and-report` and
  `api/new-grade-is-a-content-drop` (all seen failing first) · unit: none beyond these, which test the pure functions directly · E2E
  `web/at-home` · sabotage check: no; every rule was seen red before its code
- **Files:** `packages/content/src/schema.ts`, `packages/mastery/src/report.ts`, `apps/web/src/lib/weekly-card.ts`, `apps/web/src/components/`, the Kenya pack
- **Findings closed:** none
- **Tests changed after a failure:** TC27, TC28
- **Docs updated:** technical guide, architecture change log, weekly plan, manual guides 08, 15 and 16
- **Commit:** with this entry

### 2027-01-01 · Explaining with word tiles
- **What and why:** a child who struggles to type builds "why" from word tiles: checked on the phone, no AI, one hint at most.
  Each of the six missions has a sentence in English and Kiswahili (draft, content version 0.2.0). Brief: `sentence-builder.md`.
- **Proven by:** feature `tests/features/content/sentence-builder.feature.test.ts` (seen failing first) · unit
  `packages/content/test/sentence.test.ts` (written with the code) · E2E `tests/e2e/web/sentence-builder.e2e.test.ts` · sabotage
  check: yes (wrong hint, a second hint, one tile for two blanks)
- **Files:** `packages/content/src/sentence.ts`, `packages/mission/src/session.ts`, `apps/web/src/components/SentenceBuilder.tsx`, the Kenya pack
- **Findings closed:** none
- **Tests changed after a failure:** TC25, TC26
- **Docs updated:** technical guide, architecture change log, weekly plan, manual guides 01 and 14
- **Commit:** with this entry

### 2027-01-01 · Several children on one phone, and deleting data (D1, D5; S2, S5, S6)
- **What and why:** the founder accepted the recommendations of 1 January. A family can add several children; each is opened
  with three secret pictures, also offline. A parent can delete a child or the whole account with their password, sees when
  they agreed to our promise, and agrees again if it changes. Briefs: `shared-phone.md`, `delete-my-data.md`.
- **Proven by:** features `api/family-on-one-phone`, `web/who-is-playing`, `web/who-is-playing-card` (seen failing first) · unit
  `apps/api/test/pictures.test.ts` · E2E `web/family-on-one-phone`, `api/deleting-while-syncing` · sabotage check: yes, six guards
  (sharing guest answers silently, no lock, answers left behind, a wait that a reload skips, a clock moved back, a sync meeting a
  deletion). The last one first stayed green, so the test was rewritten until it met that moment: red 3 times in 3
- **Found by looking at the screen, then tested:** a parent who had just agreed was told "our promise has changed"; a picture
  tapped before "Forgot the pictures?" stayed chosen
- **Files:** `apps/api/src/family/`, `apps/api/src/auth/`, `apps/api/src/store/`, `apps/web/src/lib/family.ts`, `apps/web/src/components/`
- **Findings closed:** S5, S6; S2 in part (no automatic deletion yet)
- **Seen once, not explained:** in one full run beside other suites, the browser did not finish a tap on "Amani" for 30 s after
  an offline reload. The same test passed in the 7 runs that followed, 4 of them under load. If it returns, start there
- **Tests changed after a failure:** TC21, TC22, TC23, TC24
- **Docs updated:** ADR-0013, flows 12 and 13, technical guide, register, product definition, weekly plan, runbook, CLAUDE.md,
  manual guides 08, 12 and 13
- **Commit:** with this entry

### 2027-01-01 · Safety settings for real children (D8, D9, A4, A6)
- **What and why:** a deployment marked `SERVING_CHILDREN` cannot show drafts or use an unsafe address, whatever else is set. A child
  waits at most 3 seconds for an online check and sees "Checking...". Two copies of the API can start together.
  D10 and D12 (the pilot's result bands and the AI's five gates) are now in the product definition.
- **Proven by:** features `tooling/serving-children`, `web/checking-an-explanation` · unit: covered by the features, which test the pure
  functions directly · E2E `api/start-together`, `web/approved-content`. All seen failing first
- **Files:** `apps/api/src/config.ts`, `apps/api/src/db/migrate.ts`, `apps/web/vite.config.ts`, `apps/web/src/lib/pack-selection.ts`
- **Findings closed:** A4, A6
- **Tests changed after a failure:** none
- **Docs updated:** runbook (new), technical guide, architecture change log, product definition, register, CLAUDE.md
- **Commit:** with this entry

### 2026-12-30 · Place names on the map can be tapped (A9)
- **What and why:** only a place's symbol answered a tap; a child who tapped its name got nothing, or a neighbour. Names
  now open their place, and are drawn last so an unseen touch circle cannot cover a name the child can see.
- **Proven by:** feature `tests/features/web/tap-a-place-by-name.feature.test.ts` · unit: none, there is no new logic ·
  E2E `tests/e2e/web/motion.e2e.test.ts` (start, middle and end of every name and every symbol, English and Kiswahili).
  Both seen failing on the old code
- **Files:** `apps/web/src/components/KenyaMap.tsx`, `apps/web/src/styles.css`, manual guides 01 and 02
- **Findings closed:** A9
- **Tests changed after a failure:** none that existed. While being written, the new feature test's stacking order was
  reversed: names under symbols let the coast's touch circle take the end of "Mombasa"
- **Docs updated:** register, manual guides
- **Commit:** `ceeea80`

### 2026-12-30 · A manual test guide for every feature, and two bugs found writing them (A7, A8)
- **What and why:** the founder asked for step-by-step guides to test each feature by hand, and for this to be the
  rule. Eleven guides in `docs/manual-tests/`, written from a scripted walk through the running app. The walk found
  that `npm run dev` restarted the API under the tester (A7), and that a reset in the same tab did not lead back to
  signing in (A8).
- **Proven by:** feature `tests/features/tooling/manual-guides.feature.test.ts` (seen failing first) · unit: none, both
  fixes are wiring · E2E `tests/e2e/tooling/one-command-dev`, `tests/e2e/web/parent-account` (both seen failing first)
- **Files:** `docs/manual-tests/`, `scripts/dev.mjs`, `apps/api/package.json`, `apps/web/src/App.tsx`, briefs (links)
- **Findings closed:** A7, A8. Opened: A9 (fixed the same day, above)
- **Tests changed after a failure:** none
- **Docs updated:** CLAUDE.md rule 5, testing workflow, technical guide, docs index, brief template, register
- **Commit:** `ceeea80`

### 2026-12-25 · Parents can end sign-ins and replace a forgotten password (S4, D4, A2, A3, A5)
- **What and why:** `docs/briefs/parent-accounts.md`, approved by the founder. A lost phone stayed signed in for 30 days
  and a forgotten password locked a parent out for good. Now: sign out on all phones, change password (ends the other
  phones), and reset by an emailed link (once, 30 minutes). Emails are only printed in development until the founder
  chooses a service; production refuses resets until then. ADR-0012.
- **Found on the way:** a dropped idle database connection stopped the whole API (A5).
- **Proven by:** feature `tests/features/api/parent-account-security.feature.test.ts`; E2E
  `tests/e2e/api/parent-account-security.e2e.test.ts` (restart, same moment, dropped connection, a sign-in
  from before this change),
  `tests/e2e/web/parent-account.e2e.test.ts`. Sabotaged and caught: no lock between sign-in and change, a link usable
  twice, a link stored in plain form, an outage answered as "signed out", sign-out only on the phone, the link left in the address bar, no handler for dropped connections.
- **Files:** `apps/api/src/{auth,store,db}`, `config.ts`, `app.factory.ts`, `main.ts`, `drizzle/0001_parent_sessions.sql`;
  `apps/web/src/lib/{account,api,session}.ts`, `components/{AccountSettings,ResetPassword,PasswordField,SignInForm,FamilyPanel}.tsx`,
  `App.tsx`; `tests/e2e/support/{server,dev-server}.ts`.
- **Findings closed:** S4, D4, A3, A5; A2 partly; A6 opened. **Tests changed after a failure:** TC20.
- **Effect:** everyone signed in before this signs in once more. New settings: `APP_URL` (the start of emailed links).

### 2026-12-25 · Signing in works, and says why when it does not (A1)
- **What and why:** the founder saw "Failed to fetch" on sign-up. The API was not running and nothing said so. Now
  `npm run dev` starts the database, API and web app together (`-- --phone` for a phone). The development page passes
  API calls on, so a phone can sign in too. Sign in and Create account are separate forms with labels, Enter to send,
  show/hide password and plain messages in English and Kiswahili, after comparing with AfyaCare.
- **Proven by:** features `tests/features/web/sign-in-tells-the-truth.feature.test.ts`,
  `tests/features/tooling/one-command-dev.feature.test.ts`; E2E `tests/e2e/web/sign-in.e2e.test.ts`,
  `tests/e2e/tooling/one-command-dev.e2e.test.ts`. Sabotaged and caught: the fixed `localhost` address, the wrong
  password-manager hint, and an unanswered API reported as our own fault.
- **Files:** `apps/web/src/lib/account.ts`, `components/{SignInForm,FamilyPanel}.tsx`, `App.tsx`, `styles.css`,
  `vite.config.ts`, `scripts/{dev,dev-plan}.mjs`, `package.json` (`concurrently`, already used by the API).
- **Findings:** A1 closed; A2 to A4 opened. **Tests changed after a failure:** TC19.

### 2026-12-25 · A gentle break, and carrying on from the same question (R6, D6)
- **What and why:** `docs/briefs/break-and-resume.md`, approved with both recommendations. A child who stopped in a mission
  had to start it again. Now the missions list offers "Carry on: question 3 of 4" (also after a crash, offline, with a
  hint on the screen, or before a follow-up) and "Start again". After about 20 minutes of real play, the app suggests a
  rest between questions; the child may keep playing. The product definition now says "suggested", not "capped".
- **Different from the brief:** the bookmark lists the answers given this time instead of a start time, so a wrong phone
  clock cannot lose the place. It is written before the answers are saved, and only answers really saved count.
- **Proven by:** shared fixtures `packages/mission/fixtures/{resume,play-time}.json`; feature
  `tests/features/mission/break-and-resume.feature.test.ts`; unit `packages/mission/test/break-and-resume.test.ts`,
  `apps/web/test/bookmarks.test.ts`; E2E `tests/e2e/web/break-and-resume.e2e.test.ts`, `session-boundary.e2e.test.ts`.
  Sabotaged and caught: places shared between children, hint not kept, a break with one question left, a parent's taps
  counted as play, a break in the middle of a question.
- **Files:** `packages/mission/src/{resume,play-time,session,index}.ts`, `packages/content/src/{fingerprint,review-sheet,index}.ts`,
  `apps/web/src/{App.tsx,styles.css,lib/bookmarks.ts}`, `components/{BreakCard,MissionPlayer,FamilyPanel}.tsx`.
- **Findings closed:** R6 (D6 decided). **Tests changed after a failure:** TC17, TC18.
- **Open:** the language reviewer checks the new Kiswahili text. A place kept as a guest is not carried over when a parent
  links a child; the answers are.

### 2026-12-25 · The teacher's review pack, and answers in a new order each time (P10)
- **What and why:** No pack may reach children before a teacher approves it, and a teacher had nothing to read.
  `npm run review:sheet` makes a printable page and PDF of a pack: every word in both languages, right answers
  marked, room for corrections, a sign-off. A content code ties the signature to the exact lessons.
  Reading it showed that the right answer was usually the first one (P10), so the session now shuffles answers.
- **Proven by:** feature `tests/features/content/teacher-review-pack.feature.test.ts` (walks the pack, so nothing can be
  missing) and `tests/features/mission/answers-are-shuffled.feature.test.ts` (tapping first scored twice as well as
  guessing before the fix); unit `packages/content/test/review-sheet.test.ts`, `packages/mission/test/shuffle.test.ts`;
  E2E `tests/e2e/tooling/review-sheet.e2e.test.ts`.
- **Files:** `packages/content/src/{review-sheet,index}.ts`, `scripts/review-sheet.mjs`, `package.json`, `.gitignore`,
  `packages/mission/src/session.ts`.
- **Findings closed:** P10. **Tests changed after a failure:** none.
- **Open:** a real teacher's review. Words that are part of the app itself, not of a lesson, are not on the sheet.

### 2026-12-25 · Motion that teaches
- **What and why:** Nothing in the 2D app moved. The founder approved `docs/briefs/motion.md` after trying
  `docs/briefs/motion-demo.html`. Now touches respond, the map glides to an answer, rivers draw themselves along
  their real path, and mastering a skill is celebrated once, when it is earned.
- **Different from the brief:** the river line is written into the app by the BUILD, not fetched. It is always there
  offline, playing still makes no request (an existing E2E demands that), and no validation code reaches the phone.
- **Found by looking at the app, then tested first and fixed:** the map moved in on Mount Kenya while the next
  question was "Which is the highest mountain in Kenya?"; the river's marker stood beside the real river; the
  mastered colour was too dark in dark mode.
- **Proven by:** feature `tests/features/web/motion-that-teaches.feature.test.ts`; unit `apps/web/test/motion.test.ts`;
  E2E `tests/e2e/web/motion.e2e.test.ts` and `session-boundary.e2e.test.ts` (one child's celebration). Sabotaged and
  caught: reduced motion ignored, map not returning when the child answers, real river unused, old mastery
  celebrated again, a celebration carried to another child (first missed; the test was made stronger).
- **Files:** `apps/web/src/{App.tsx,styles.css,virtual-packs.d.ts}`, `lib/{map-camera,mastery-moment,river-lines}.ts`,
  `components/{KenyaMap,MissionPlayer,ProgressPanel,MasteryMoment,SkillBadge}.tsx`, `apps/web/vite.config.ts`.
- **Tests changed after a failure:** TC13, TC14, TC15, TC16. **Findings closed:** T9.
- **Open:** smoothness on a real budget phone is **not proven**; the language reviewer checks "Umebobea!".

### 2026-12-25 · Quick review: what a child learned comes back (P1)
- **What and why:** The approved brief `docs/briefs/spaced-review.md`. Scheduling existed but no child saw it. A card
  above the missions offers at most five questions, one per due skill, topics mixed, offline; answers are saved as
  reviews. Founder's answers: a skill the child could not explain comes back the next day even if the follow-up was
  right (a mastery rule change, shared fixture first); five at most; the card comes first but can be skipped.
- **Proven by:** feature `tests/features/mission/quick-review.feature.test.ts`; unit `packages/mission/test/review.test.ts`,
  `apps/web/test/review.test.ts`; shared fixtures `packages/mastery/fixtures/conformance.json` (red in TypeScript AND
  C# before the change, green in both after) and `packages/mission/fixtures/review-choice.json`; E2E
  `tests/e2e/web/quick-review.e2e.test.ts` (next day, offline) and `session-boundary.e2e.test.ts` (one child's review).
  Sabotaged and caught: review left open on changing child, removed skills using up places, always the first
  question, reviews saved as missions.
- **Files:** `packages/mastery/src/engine.ts`, `MasteryEngine.cs`, `packages/mission/src/{review,session,index}.ts`,
  `apps/web/src/{App.tsx,lib/review.ts,components/MissionPlayer.tsx,components/ReviewCard.tsx}`, the tests above.
- **Findings closed:** P1. **Tests changed after a failure:** none (one new E2E clicked the map instead of the answer
  list and was corrected before it had ever passed).
- **Docs updated:** brief, register, technical guide, flow 9, change log, walkthrough, CLAUDE.md, weekly plan.
- **Open:** the language reviewer checks the new Kiswahili text.

### 2026-12-25 · CodeRabbit's autofix commits brought into feat/3d-explorer
- **What and why:** The founder started CodeRabbit's autofix on the review mirror on 23 November; it pushed five
  commits there (`9766c64` to `cf68429`), so our next mirror push was refused. Each change was read, then applied to
  `feat/3d-explorer` on top of durable learning, which the bot had not seen. Its own entries are kept below (dated
  2026-11-23); its HTML marker comments were removed from the docs.
- **Proven by:** type-check, 154 feature and 336 unit tests, and all 19 E2E files against the real database. The
  Kenya assets were regenerated and did not change, so the lake-search fix does not affect them.
- **Learned:** do not run several browser E2E groups at once. The API then missed its 20 s start limit and four
  session tests timed out; both files passed alone. `fileParallelism: false` is there for this reason.
- **Findings followed up:** CR11, CR12, CR24, CR92, CR96, CR98, CR103. **Tests changed after a failure:** TC12.

### 2026-11-23 · Follow-up on lake search and browser test timing

- **Lake search (CR103):** A rejected lake region is reused only for seeds with exactly the same elevation. The regression in `hydro-and-lakes.test.ts` failed before the fix: the 100.015 m seed was skipped even though its growth bounds include the third elevation band and the 100 m seed's bounds do not.
- **Late report (CR98):** The browser test waits for the app to process the held report before checking the screen. It still checks the late explanation result and the report for the newly selected child.
- **Late camera stream (CR12):** The test releases the camera request after closing the panel and waits for its tracks to end. The live-camera control remains.
- **Camera test harness correction:** The first gate blocked Chromium's retry without a facing-mode constraint, so no stream was delivered. Both calls now share the same gate; the test still requires a real stream and verifies all its tracks ended.

### 2026-11-23 · CR11 follow-up: 401 with a broken response body

- **What and why:** The web API client now ends the sign-in as soon as it sees a protected 401, before trying to read the body. If reading an HTTP error body fails, the status is still available on the API error.
- **Proven by:** The stalled-body 401 scenario in `tests/features/web/session-boundary.feature.test.ts` and the broken 502 body unit test in `apps/web/test/queue-and-api.test.ts` both failed before the fix. The existing session boundary browser tests cover sign-out on a real 401.
- **Finding:** CR11 follow-up. **Tests changed to fit failing behavior:** none.

### 2026-11-23 · CR24 follow-up: explanation checks that end a sign-in

- **What and why:** The web player checks both the mounted mission and the sign-in scope before showing or saving an explanation result. A rejected check can end the sign-in before React unmounts the mission.
- **Feature:** `tests/features/web/session-boundary.feature.test.ts` drives a pending explanation through the public API client. Its 401 ends the sign-in; the local fallback finishes, but its result is neither shown nor saved. Reloading the event queue still returns the three choices.
- **Unit:** `packages/mission/test/session.test.ts` verifies that a pending check and its fallback stay confined to their original mission session while a replacement mission continues independently.
- **E2E:** `tests/e2e/web/session-boundary.e2e.test.ts` covers switching children and a check rejected with a real 401. Both cases preserve the three saved choices and drop the pending explanation.
- **Finding:** CR24 follow-up. **Tests changed to fit failing behavior:** none.

### 2026-11-23 · Follow-up on sync acknowledgements and external AI
- **What and why:** Sync leaves a batch queued and reports an error when the counts are invalid or do
  not account for every event. The local AI guide now shows how to record parent consent.
- **Proven by:** `progress-is-kept-and-synced.feature.test.ts` and `queue-durability.test.ts` reject
  malformed counts; `large-backlog-sync.e2e.test.ts` covers complete replies with new and duplicate
  events. The CR96 approval check runs in `external-ai-approval.e2e.test.ts` against a local stub.
- **Files:** `apps/web/src/lib/sync.ts`, the tests above, the API E2E harness, technical guide,
  findings register and ledger. **Findings followed up:** CR92 and CR96. **Tests changed after a failure:** none.

### 2026-11-22 · Tier B spike prepared (not run)
- **What and why:** The founder asked for the spike after durable learning. It needs the Unity editor and real
  Android phones, which an agent cannot use. Prepared `docs/engineering/spikes/tier-b.md`: the exact setup commands
  (the Unity heightmap export `node tools/geo/dist/cli.js unity --to <dir>`, checked; C# core tests 17/17), the
  toolchain record, the deferred CR82-CR84 fixes to apply on first open, and the measurement tables matching the
  brief's proposed pass marks.
- **Proven by:** nothing yet: no product code changed. **Files:** the results sheet, weekly plan, ledger.
- **Open:** the founder confirms the pass marks and the phones; a person runs it (two days).

### 2026-11-22 · Durable learning built: two tabs, a new phone, opening offline (R3, CR22, R5, P2, T2)
- **What and why:** The approved brief `docs/briefs/durable-learning.md`, all three parts. **A:** every save of the
  web event queue runs inside the browser's cross-tab lock (Web Locks): the answer shows at once, the save reads
  the stored list fresh inside the lock and applies the pending changes; a failed save keeps them pending and says
  "not saved". No data migration. **B:** `GET /v1/profiles/:id/events` (owner only, 404 otherwise; strict query;
  pages of `SYNC_MAX_EVENTS`, oldest first, cursor `after`), and the web app recovers a child's progress on picking
  them, as already-synced events, with visible recovering / done / failed states. **C:** a hand-written service
  worker (ADR-0011): app shell precached, 3D cached on first view, API never cached; "Ready offline" label.
  Founder decision D11 = option A recorded at the start.
- **Proven by:** feature `tests/features/web/{two-tabs-never-lose-answers,new-phone-recovers-progress,opens-offline}.feature.test.ts`,
  `tests/features/api/new-phone-gets-progress.feature.test.ts`; unit `apps/web/test/{queue-durability,recover,offline-shell}.test.ts`,
  `apps/api/test/event-pages.test.ts`; E2E `tests/e2e/web/{two-tabs,new-phone,offline-reopen}.e2e.test.ts`. Sabotaged and
  caught: the lock read outside the lock (unit), the browser lock disabled (two-tab E2E), the ownership check removed
  (API feature), automatic recovery removed (new-phone E2E), worker registration disabled (offline E2E).
- **Files:** `apps/web/src/lib/{queue,recover,offline,offline-shell,api}.ts`, `apps/web/src/{App.tsx,components/FamilyPanel.tsx}`,
  `apps/web/vite.config.ts`, `apps/api/src/progress/{progress.controller,event-pages}.ts`, the tests above, ADR-0011.
- **Findings closed:** R3, CR22, R5, P2, T2. **Tests changed after a failure:** TC11 (interception moved to the
  context because of the service worker). Two new tests were corrected before they ever passed (the offline E2E's
  build-difference trick and its wait, both explained in the brief's Outcome); not TC rows.
- **Found on the way:** a precached module script never matched until `ignoreVary` (servers answer `Vary: Origin`).
- **Docs updated:** ADR-0011 (and the ADR index, which also lacked 0010), architecture flows 2, 7, 8, diagram and
  change log, technical guide, CLAUDE.md conventions, findings register, weekly plan, the brief's Outcome.
- **Commit:** uncommitted until asked.

### 2026-11-22 · Feature Build List and AI Implementation Plan placed in the weekly plan
- **What and why:** The founder added two companion documents (`docs/product/DuniaLab — Feature Build List.md`
  and `... AI Implementation Plan.md`, with PDFs). Every "Build now" item was checked against the code and
  placed in a week (weekly plan §4a): two new AI weeks (W8 contract v2, sentence builder, phone privacy filter,
  misconception tags; W9 safeguarding, audit log, unsure queue), the teacher, parent and evaluation weeks moved
  to W10-W12, and the Journey of the Tana and Slice the land added as W13-W17. With one engineer that moves the
  full MVP to early May 2027, so three options are set out (recommended: AI now, Tana and Slice after the pilot).
- **Conflicts found:** the build list puts the Tana story and Slice the land in the pilot, the product
  definition after it (D11); the AI plan's five gates replace the 85% gate (D12); safeguarding protocol (D13);
  storing children's answer text (D14); a 0.8 threshold against the code's 0.75; a cheap model in the cost model
  against the `claude-opus-5-5` default. The product definition is not changed beyond a pointer to the
  companions; scope and gates wait for the founder.
- **Proven by:** no code. **Files:** weekly plan, findings register (D11-D14), product definition (companion
  pointer), docs index, ledger. **Commit:** uncommitted until asked.

### 2026-11-22 · Briefs for the next build: durable learning and the Tier B spike
- **What and why:** Next in the weekly plan's queue (items 2 and 3). CLAUDE.md §5: a feature is written up and
  reviewed for product pass/fail before anyone builds it. `docs/briefs/durable-learning.md` (R3/CR22 two tabs
  via Web Locks, R5 recovery endpoint, P2/T2 offline reopening; R6 and D5 out of scope) and
  `docs/briefs/tier-b-spike.md` (two-day, three recognition approaches, measured pass marks, CR82-CR84 on the
  first Unity open). Each ends with questions for the founder.
- **Proven by:** no code yet; nothing is built before review. **Files:** the two briefs, weekly plan, ledger.
- **Findings closed:** none. **Tests changed after a failure:** none. **Commit:** uncommitted until asked.

### 2026-11-22 · Second CodeRabbit review (re-review of the fixes): 15 new findings, all fixed
- **What and why:** CodeRabbit re-reviewed the first round's fixes on the mirror (PR #2, `16a86f7`). It marked
  11 first-round comments addressed; the 4 still open are founder decisions (D3, D8, D9). It raised 15 new
  findings (CR90-CR104, findings register §9), all fixed. The most important: the "external AI stays off until
  D3" hold is now enforced in code (`EXTERNAL_AI_APPROVED`, default off), not only by leaving the key unset.
  Others: a hanging consent lookup falls back in time; an empty 200 is never taken as a sync acknowledgement;
  a damaged 3D manifest skips only its pack; colours use the same ocean test as tile storage; lake search
  measures from the point and does not over-reuse refusals; NaN tile counts are refused; two E2E tests and
  one feature test now wait for conditions, not time. Kenya assets regenerated again (8 coastal colour tiles).
- **Proven by:** feature `tests/features/api/ai-explanation-check.feature.test.ts`,
  `tests/features/web/progress-is-kept-and-synced.feature.test.ts`; unit `apps/api/test/password-and-config.test.ts`,
  `apps/web/test/{queue-and-api,map-home,three}.test.ts`, `tools/geo/test/{hydro-and-lakes,plan-verify-remote}.test.ts`;
  E2E `tests/e2e/web/{session-boundary,approved-content}.e2e.test.ts` (both session tests sabotaged and caught).
- **Files:** `apps/api/src/{config.ts,explanations/explanations.controller.ts}`, `apps/web/src/lib/{api,sync,map-home}.ts`,
  `apps/web/src/three/plan.ts`, `apps/web/vite.config.ts`, `tools/geo/src/{generate,lakes,plan}.ts`,
  `.github/workflows/ci.yml`, `docker-compose.yml`, the tests above, `content-assets` (regenerated).
- **Findings closed:** CR90-CR104. **Tests changed after a failure:** TC10 (a test from the first round encoded
  the CR94 bug).
- **Docs updated:** findings register §9 (and P9, E5, §7), technical guide (`EXTERNAL_AI_APPROVED`), ledger,
  weekly plan. **Commit:** uncommitted until asked.

### 2026-11-22 · First CodeRabbit review round: all 89 findings given a status
- **What and why:** The first full-code review (CodeRabbit on the review mirror, revision `63c681a`, saved
  locally as `docs/reviews`, never committed) was worked through completely before any new feature, at the
  founder's request ("building bug free from the beginning is better than fighting bugs forever"). All 89
  comments are in the findings register §8 with an id (CR1-CR89): **74 fixed** (59 in code, 15 in tests or
  docs), **2 already fixed** earlier (CR9, CR23), **6 deferred** with cost and trigger (CR22, CR82-CR84, and
  new T9), **7 need a founder decision** (CR1, CR3 as D8; CR5 in D3; CR16 in D7; CR25 as D9; CR86 as D10).
  Each code fix started with a test that failed for the right reason; most were then sabotaged (fix removed,
  test red, restored, `git diff` clean). The Kenya 3D assets were regenerated with the fixed generator (from the
  cache, 0 network requests): 26 files changed; the Tana traces 758.9 km (was 751).
- **Proven by:**
  - feature: `tests/features/content/{pack-rules,unity-gets-approved-content,explanation-feedback}.feature.test.ts`,
    `tests/features/web/{new-country-map,session-boundary,shared-device-progress,progress-is-kept-and-synced,camera-device-check,see-in-3d,approved-content-only}.feature.test.ts`,
    `tests/features/api/{ai-explanation-check,new-grade-is-a-content-drop,consent-and-profiles}.feature.test.ts`,
    `tests/features/mastery/mastery-rules.feature.test.ts`, `tests/features/mission/play-a-mission.feature.test.ts`,
    `tests/features/geo/new-region-gets-3d-without-code.feature.test.ts`;
  - unit: `packages/{mastery,mission,content}/test`, `packages/mastery/fixtures/conformance.json` (C# passes),
    `apps/api/test/{attempt-limiter,content-registry}.test.ts`, `apps/web/test/*` (incl. new `map-home`,
    `basemap-filter`, `listening-port`), `tools/geo/test/*` (incl. new `remote-sources.test.ts`);
  - E2E: `tests/e2e/web/{approved-content,session-boundary,camera-device-check,tier-c-two-day-mastery,see-in-3d}.e2e.test.ts`,
    `tests/e2e/geo/generator-cli.e2e.test.ts`, new `tests/e2e/tooling/e2e-harness.e2e.test.ts`.
- **Files:** the code named in the register rows; `content-assets/ke.g5.sst.kenya-explorer/3d` (regenerated, never
  hand-edited); `packages/content/packs/kenya-explorer.json` and the Grade 6 fixture (`countryIsoNumeric`);
  `apps/web/src/assets/basemap.json` regenerated byte-identical; `scripts/validate-content.mjs` (moved from
  `packages/content/src/cli`); new `docs/manual-tests/00-walkthrough.md`.
- **Findings closed:** CR2, CR4, CR6-CR8, CR10-CR15, CR17-CR21, CR24, CR26-CR89 except those deferred or awaiting
  decisions above; also P9 (via CR36) and E5 (via CR85). New finding: T9 (a timing flake in the 3D E2E), deferred.
- **Tests changed after a failure:** none of the code-facing kind. Three NEW tests were corrected before they
  had ever passed, because the test itself was wrong (recorded for honesty, not as TC rows): a mission test used
  an answer that meets no criterion (so it correctly got the follow-up, not a hint); a grid test's regex did not
  match the message's grammar; a lake test put its anchor on a cell boundary and drew a one-cell-wide lake with
  no flat cell at its near end. In each case the code was right and the test's setup was fixed.
- **Also learned:** a "9 skipped" E2E run with `E2E_REQUIRE_DB=1` was a failing `beforeAll` (the API started while
  Postgres was still booting); Vitest marks the file failed and exits 1, so the gate held. Read "Test Files".
- **Docs updated:** findings register §8 and D8-D10, technical guide, architecture (diagram, privacy boundary,
  change log), ADR-0008/0010 cross-links, ADR-0009 (Tana length), README, CLAUDE.md, manual tests, weekly plan.
- **Commit:** uncommitted (commit only when asked).

### 2026-11-21 · Re-audit of every test changed after a failure
- **What and why:** Under the new rule, every past test change (TC1-TC8) was re-examined, and one unrecorded
  weakening was found (TC9). Two changes had genuinely weakened tests (TC1, TC9) and three had left gaps
  (TC2, TC3, TC6). All were strengthened against the real requirement. No product code needed to change:
  each stronger test passed against the existing code and failed when the code was sabotaged.
- **Proven by:** unit `tools/geo/test/hydro-and-lakes.test.ts` (channel, two sabotages) · feature
  `tests/features/geo/kenya-3d-assets.feature.test.ts` (30 m patches; length against the surveyed Tana) ·
  E2E `tests/e2e/web/bundle-budget.e2e.test.ts` (production build, sabotaged) and
  `tests/e2e/web/session-boundary.e2e.test.ts` (one request, sabotaged).
- **Files:** those tests, `tests/features/fixtures/natural-earth-tana.geojson` (public domain), this ledger,
  ADR-0009 (its "What Phase 1 built" section was referenced but missing; now written).
- **Findings closed:** none. **Tests changed after a failure:** TC1, TC2, TC3, TC6, TC9 strengthened (see re-audit).
- **Docs updated:** ledger, ADR-0009, brief (section 4.2). **Commit:** uncommitted.

### 2026-11-19 · Rule: tests are the specification; every change recorded
- **What and why:** Founder's rule. A failing test is fixed in the code, never by bending the test.
  Order: failing feature test, then failing unit test, then code, then E2E. Every test (feature, unit
  assertions, final E2E) is a committed file in its folder; a probe run only in an agent's session is
  never evidence. Every change gets a ledger entry and its docs; then the weekly plan, and the product
  definition if a decision changed.
- **Proven by:** process rule, no code. Backfilled §1 with every test changed after a failure so far.
- **Files:** `CLAUDE.md` (rules 1 and 6), `docs/engineering/testing-workflow.md`, this file.
- **Findings closed:** none. **Tests changed after a failure:** none.
- **Docs updated:** `CLAUDE.md` (rules 1 and 6), testing workflow (rule and definition of done), docs
  index, weekly plan (W1 progress), agent memory. **Commit:** uncommitted.

### 2026-11-19 · The API Docker image is tested, not just built (T5)
- **What and why:** CI built the API image but never ran it. All 44 E2E tests were run against the
  running production image (Postgres + container): all pass. CI's docker job now starts the image and
  runs the API E2E suite against it.
- **Proven by:** E2E `tests/e2e/**` with `E2E_API_URL=http://localhost:3000 E2E_REQUIRE_DB=1` (44/44).
- **Observed:** running the suite a second time against the *same* container within an hour fails
  sign-ups with 429. That is the production limit working (10 sign-ups per address per hour; the first
  run had used 6), not a bug. CI starts a fresh container each run. Locally, restart the API container
  between repeated runs (`docker compose --profile app restart api`).
- **Files:** `.github/workflows/ci.yml` (docker job).
- **Findings closed:** T5. **Tests changed after a failure:** none (the repeat-run failure was not
  "fixed" by changing a test or the limit).
- **Docs updated:** findings register, technical guide. **Commit:** uncommitted.

### 2026-11-19 · CodeRabbit review mirror
- **What and why:** A separate mirror (`review` remote, `merabadhiambo871-crypto/DuniaLab`) for a full
  CodeRabbit review. `main` holds the README and `.coderabbit.yaml`; `feat/dunialab-code-review` holds
  the whole code. `.coderabbit.yaml` skips generated `content-assets/` and binaries, which brings the
  review from 416 to 221 files (limit 300). LFS images were not uploaded (that account's LFS budget is
  used up); the mirror has pointer files.
- **Files:** `.coderabbit.yaml`. **Commit:** `438c38d`.

### 2026-11-19 · Review fixes: security, offline reliability, release controls
- **What and why:** Findings S1, S7, S8, S9, R1, R2, R3, R4, plus R7 and T8 found along the way, and T7.
  Details per finding in the findings register.
- **Proven by:** feature tests (red first) in `tests/features/web/` and `tests/features/api/`; unit tests
  in `apps/web/test/` and `apps/api/test/`; E2E in `tests/e2e/web/` and `tests/e2e/api/`; a sabotage
  check for each fix (the API ones with a rebuild).
- **Findings closed:** S1, S7, S8, S9, R1, R2, R3 (residual deferred), R4, R7, T7, T8.
- **Tests changed after a failure:** TC5, TC6, TC7, TC8.
- **Docs updated:** findings register, testing workflow, technical guide, architecture change log and
  sync flow, `CLAUDE.md`. **Commit:** `eadce9d`.

### 2026-11-19 · Foundations, product definition in Markdown, working practices
- **What and why:** Product definition converted to Markdown as the source of truth, with the roadmap
  after the MVP and the God's Eye View review. Findings register created. Practices adopted (brief before
  build, prove checks can fail, truthful screens, stage by name, main is stable, manual guides after
  review). Fixed E9, T1, T3, T4, P8.
- **Proven by:** `tests/e2e/tooling/fail-closed-database.e2e.test.ts` (both directions); the new test
  type-check failed on its first run on a real bug (T3).
- **Tests changed after a failure:** TC4. **Commit:** `ae35b84` (docs), fixes in `eadce9d`.

### Before this ledger (from the git history)
| Date | Commit | Work |
|---|---|---|
| 2026-11-17 | `ca2b8e3`, `14846aa`, `dd54291` | 3D Explorer Phase 2: scene planner, mesh builders, web terrain viewer (Phase 2 viewer by Copilot); handover brief |
| 2026-11-17 | `81bb31f` | 3D Explorer Phase 1: geodata generator and Kenya 3D assets (TC1, TC2) |
| 2026-11-16 | `dc2be49` | 3D Explorer Phase 0: decisions (ADR-0008, ADR-0009), data budgets, WebGL2 and elevation spikes (TC3) |
| 2026-11-16 | `26075d5` | 3D Explorer brief |
| 2026-11-08 | `8e0778d`, `03b5a8b` | Camera device check; never let blocked storage break startup or sign-out |
| 2026-11-07 | `caa7433`, `22bbbcc` | DuniaLab foundation monorepo; first CodeRabbit review fixes (PR #1) |
