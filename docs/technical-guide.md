# DuniaLab Technical Guide

> The document we come back to, to learn and to remember what we are building and why.
> Keep it current: if behaviour changes, this guide changes in the same PR.
> Last updated: 2026-11-07.

**Contents**
1. [What we are building](#1-what-we-are-building)
2. [How the pieces fit](#2-how-the-pieces-fit)
3. [Repository map](#3-repository-map)
4. [Getting started](#4-getting-started)
5. [How we work (rules)](#5-how-we-work-rules)
6. [Concepts explained](#6-concepts-explained)
7. [Common tasks (how-to)](#7-common-tasks-how-to)
8. [Status and roadmap](#8-status-and-roadmap)
9. [Open questions](#9-open-questions)
10. [Glossary](#10-glossary)

---

## 1. What we are building

**DuniaLab**: printed, curriculum-mapped learning maps that come alive on any Android phone. Each mission ends
with the child **explaining** what they learned, and a **mastery report** a parent or teacher can trust.
*AR is the hook. The learning loop is the product.*

- **First product:** *Kenya Explorer*, Kenya **Grade 5 Social Studies**, Strand 1.0 (Natural and Built Environments),
  sub-strands **1.1 Elements of a map** and **1.3 Main physical features in Kenya**, **6 missions**.
- **Origin:** Oman Maps (2019, Unity + Vuforia) proved the moment of delight. It did not prove learning,
  return use or payment. Those three are what DuniaLab must prove in the pilot.
- **Pilot gates** (from the product definition): ≥ 80% of phones run Tier B or better; ≥ 70% complete 3+ missions;
  ≥ 50% return in week 3; ≥ +10 pts on a delayed test; the AI's five gates (product definition); parents and schools pay.
- **Source of truth:** [`docs/product/product-definition.md`](product/product-definition.md). Update it whenever a product decision changes; the `.docx` is the original, kept for reference only.

**The session loop:** scan → explore → mission (3-5 tasks) → explain → feedback → spaced review → report.

## 2. How the pieces fit

Read [`docs/architecture/`](architecture/README.md) for the diagrams. In one paragraph:

The **content pack** (JSON) describes a curriculum unit. Three **pure packages** give everyone the same behaviour:
`content` (schema, validation, offline rubric checker), `mastery` (rules, review, weekly summary) and `mission`
(the session state machine). The **learner app** (Unity: Tiers A/B) and the **web app** (Tier C + parent area)
run missions **offline**, append **events** to a local queue and **sync** later. The **API** (NestJS + Postgres)
stores events idempotently, recomputes mastery with the same engine, serves reports, and runs the guarded
**AI explanation check**, which always has an offline fallback.

## 3. Repository map

| Path | What | Tests |
|---|---|---|
| `packages/content` | Pack schema (zod), validator + CLI, offline rubric checker, `packs/kenya-explorer.json` | `test/` |
| `packages/mastery` | Mastery rules, Leitner review + interleaving, weekly summary, `fixtures/conformance.json` | `test/` |
| `packages/mission` | Mission session: task order, one hint then follow-up, one event per task | `test/` |
| `apps/api` | NestJS 12 API: auth, consent, profiles, sync, report, catalog, explanation check | `test/` |
| `apps/web` | React + Vite: Tier C 2D map, missions, offline queue, parent area | `test/` |
| `tools/geo` | Geodata generator for 3D assets (ADR-0009): river tracing, lakes, baked tiles and patches, manifest, verify | `test/` |
| `content-assets/` | Generated 3D assets per pack. Never edited by hand. Images in Git LFS | `tests/features/geo` |
| `apps/unity` | Unity 6 LTS learner app. `Assets/DuniaLab/Core` is plain C# | `Core.Tests/` (dotnet) |
| `tests/features` | Acceptance specs (Given/When/Then), written first | |
| `tests/e2e` | Real API + Postgres (+ Chromium for web) | |
| `docs/` | product, architecture, adr, engineering, briefs, this guide | |
| `docker/`, `docker-compose.yml` | API image, Postgres, `app` profile | |
| `legacy/oman-maps-2019` | The 2019 project, reference only | |

## 4. Getting started

**Prerequisites:** Node 22 (`.nvmrc`), Docker Desktop, .NET 10 SDK (for C# core tests), Unity 6 LTS (only for the learner app).

```bash
npm install
npm run build                     # all packages + apps
npm test                          # feature + unit tests
npm run db:up                     # Postgres 17 on localhost:5433
npx playwright install chromium   # first time only, before the first E2E run
npm run test:e2e                  # API + Postgres + Chromium end-to-end

# Run it
npm run dev                       # everything: database (if Docker runs), API and web; -- --phone adds a phone
npm run dev:api                   # API alone, restarts when its code changes (`npm run dev` does not), on http://localhost:3000 (in-memory store unless DATABASE_URL is set)
npm run dev:web                   # Web alone (no sign-in without the API), on http://localhost:5173
```

API environment (`apps/api/.env`, never committed):

```ini
DATABASE_URL=postgres://dunialab:dunialab@localhost:5433/dunialab
JWT_SECRET=<32+ random chars>
ANTHROPIC_API_KEY=            # optional; without it the offline rubric checker answers
EXTERNAL_AI_APPROVED=         # "true" only after founder decision D3; until then the key is never used
AI_MODEL=claude-opus-5-5      # default
AI_CONFIDENCE_THRESHOLD=0.75
```

Docker (the same image we deploy):

```bash
docker compose --profile app up -d --build        # Postgres + API on :3000
E2E_API_URL=http://localhost:3000 npm run test:e2e
```

C# core (no Unity needed): `cd apps/unity/Core.Tests && dotnet test`.

## 5. How we work (rules)

All four are mandatory. Details in [`CLAUDE.md`](../CLAUDE.md).

1. **Feature → Unit → E2E.** A feature test in `tests/features/` comes first and fails; unit tests drive the code;
   an E2E test proves the slice. See [engineering/testing-workflow.md](engineering/testing-workflow.md).
2. **Architecture docs move with the code.** Any architectural change updates the Mermaid diagrams and the
   change log in `docs/architecture/`, plus an ADR when a trade-off was made.
3. **Modular from day one.** New grades/subjects/countries are **content packs**, never code edits. No code
   branches on a pack, grade or country. All progress is scoped by `packId`.
4. **Child safety by design.** Minimal data, strict request schemas, AI returns ids only, no child identity to the AI,
   offline fallback for every online step, only approved packs in production.

## 6. Concepts explained

### Experience tiers (A / B / C)
Many budget Android phones in Kenya are **not ARCore-certified**, so one AR-only app would exclude many children.
- **A, Full AR:** ARCore phones. Terrain anchored to the paper (AR Foundation image tracking).
- **B, Scan and pop:** any ~3 GB phone with a camera. Recognise the printed map on the device, then show a 3D model to rotate and tap.
- **C, 2D map:** low-end phones, laptops, the web (`apps/web`).
All tiers share the **same mission and mastery layer**, so results are comparable. Selection: `TierSelector` in `apps/unity/Assets/DuniaLab/Core/Device`.

### Offline-first and event sourcing
The phone never waits for the network during a mission. Every answer becomes an **AttemptEvent** in a local queue.
Sync sends batches; each event has a **client UUID**, so the server stores it once (`ON CONFLICT DO NOTHING`)
no matter how many times a flaky connection resends it. On a shared family phone the queue is **per learner**: a child's
events never move to a sibling; play before a parent signs in is a **guest** session adopted once by the first linked child (storage writes are best-effort: a full or blocked browser storage never stops the app or the guest-id rotation on sign-out). **Mastery is never stored.** It is recomputed by replaying
the events, so phone and server always agree, and a rule change applies retroactively.

### Mastery rules
- **Mastered** = correct on **2 separate days** (Kenyan local days, UTC+3), including **1 accepted explanation**.
- Mastery is **sticky**: a later mistake tightens the review schedule; it never takes "Mastered" away from a child.
- Children see **Practising / Mastered**, never percentages.
- Rules live in `packages/mastery` and are pinned by `fixtures/conformance.json`, which TypeScript **and** C# must pass.

### Spaced review and interleaving
Each skill sits in a **Leitner box** with review intervals of 1, 3, 7, 14 and 30 days. A correct review moves it up one box
(once per day); a wrong one sends it back to box 0. Review sessions **interleave** sub-strands (map skills,
then a physical-feature skill, and so on), which feels harder but improves long-term retention.

### The explanation step and the AI guardrails
The explanation is what separates DuniaLab from AR toys, and it matches the competency-based assessment.
1. The child completes a sentence with **word tiles** (`sentence` in the pack; `checkSentence` in `@dunialab/content`, no AI, no network),
   or writes 1-2 sentences, with a word bank to help. Steps 2-4 are for written answers; both ways share the one-hint rule.
2. **The phone checks first** (`privateChecker`, web). If its own rules accept the answer, nothing is sent. Otherwise a copy goes out without the
   family's nicknames, numbers, emails and links (`privateAnswer` in `@dunialab/content`), at most 40 words; the child's text on screen never changes.
   **Online** (only for parents who consented to the current policy; the client gives up after 3 s and says "Checking..." meanwhile, D9): the API redacts again, including the account's nicknames (no names found out, no AI), then sends the **task, rubric, approved hints, exemplar, locale and answer** (never who the child is)
   to Claude, constrained by **structured outputs** to `{verdict, criteriaMet, hintId, confidence, unsafe}`.
3. `decideFeedback` turns that into exactly one of **accepted / one hint / multiple-choice follow-up**:
   low confidence, off-topic or unsafe never gets "accepted"; unknown ids are discarded; unsafe raises a teacher flag.
4. **Offline / failure:** the deterministic **rubric checker** on the device (teacher-written phrase evidence in English and Kiswahili) returns the same three outcomes.
   An answer that only repeats the question has no idea of its own, so it is not accepted (A10).
**Is it fair?** `npm run marking:check -- <file>` compares a checker with two teachers' marks and gives go, fix or stop for each agreed gate
([brief](briefs/fair-marking.md), [guide](manual-tests/20-fair-marking.md)).

The AI never writes text a child reads, and never decides mastery. Model: `claude-opus-5-5`, effort `low`, configurable.

### Recorded voices
A file in `recordings/<pack id>/` is named `<line>.<language>.<code of the words>.mp3`. `judgeClips` (`@dunialab/content`) uses only files whose code
matches the pack's text today, so a changed sentence drops its old recording by itself. `Listen.tsx` shows a button only where there is one;
opening a mission fetches its recordings for later without a connection. `npm run narration` writes the voice artists' script and lists what is
missing or unusable ([brief](briefs/narration.md)).

**Map of regions** ([brief](briefs/region-atlas.md)): `packages/content/atlases/` holds one atlas per country (what a region is called, its
number, town and facts) and `shapes/` the generated outlines. To add a country: write the atlas with the address and SHA-256 of an open
boundary file, run `node scripts/region-shapes.mjs <atlas id>`, then `npm run validate:content`. The game "find it" (`packages/mission/src/find-it.ts`)
is practice: it makes no learning event. `figures` (each with its source) and `topics` are listed once in the atlas and required of every region;
`rankOf` counts a region's place. The page about a region is drawn beside the map, over the lessons, which stay loaded behind it.
Also on this map ([brief](briefs/map-games.md)): `ratios` are numbers worked out from two figures (read every number with `figureValue`), `fiveSteps`
shades the map, topics with `clue` feed "which region am I?" through `cluesOf`, and `RegionTrip` (`packages/mission/src/region-trip.ts`) is the trip
from neighbour to neighbour. All of it is practice and writes no learning event.

### Content packs (the extension point)
A pack is a JSON file: country, grade, subject, strand, sub-strands, skills (with curriculum outcome and parent label),
map features (coordinates, facts, narration keys), missions and tasks (choice, locate, explain), rubrics, hints,
follow-ups, print target and **review status**. `npm run validate:content` checks the schema and cross-references,
for example that every mission ends in an explanation and every skill can be mastered.

### Learning at home
A pack may hold `challenges` (something to do away from the phone, with a required care line) and a three-minute `homeActivity` for
each skill. `homeSkill` picks one activity for the week: where help is needed first. `apps/web/src/lib/weekly-card.ts` writes the
card and the text to share, which never holds the child's name. Challenges never touch mastery.

### Several children on one phone (ADR-0013)
`apps/web/src/lib/family.ts` keeps the children's names and a salted hash of each child's three pictures, so "Who is playing?"
works offline. `App.tsx` decides who is playing; `FamilyPanel` only asks. Answers given with no name belong to the guest id:
they become an only child's by themselves, and with two or more children the parent says whose they are.
Deleting (`DeleteData.tsx`) always asks for the password, waits for the server, then removes this phone's copy
(`EventQueue.removeLearner`, `removeRecords`, `Family.forget`). A sync that meets a deletion gets 404, never a crash.

### Teacher classes (ADR-0014)
Any account can make a class and gets a code for parents. Only a parent, with their password, can put a child in it, after reading
what the teacher will see. The teacher's table shows nicknames and a status per skill, worked out from the answers each time. The
child's place in the class is the permission: the parent, the teacher, a deleted account or 31 December ends it. Off for real children
until `SCHOOL_CLASSES_APPROVED=true`. Above the table is one thing to **teach again**: the warm-up (`warmUps` in the pack) whose questions the largest share of
the class still misses, once three children have tried them, in words and never in numbers ([brief](briefs/teach-again.md)). Code: `apps/api/src/classes/`, `apps/web/src/components/Classes.tsx`.

### Data protection (Kenya)
We store only: parent email + password hash, consent records, child **nickname + grade + picture-PIN hash**, and learning events.
No real names, birth dates, photos, location, voice or camera images. Consent to the **current policy version**
comes before any child profile. Before the pilot: ODPC registration, a DPIA, and a Kenyan data protection lawyer's review.

## 7. Common tasks (how-to)

**Add a mission to Kenya Explorer**
1. Feature test first if it introduces new behaviour (usually it does not; content does not need code).
2. Edit `packages/content/packs/kenya-explorer.json` (every mission must end with an `explain` task).
3. `npm run build -w @dunialab/content && npm run validate:content && npm test`.
4. Have the teacher-designer review the wording, rubric evidence and Kiswahili.

**Add a new grade or country**
1. Create `packages/content/packs/<id>.json` (copy the shape of `kenya-explorer.json`).
2. Validate. Run `npm run basemap -w @dunialab/web` if the region changed. Run `npm run sync:unity-content`.
3. Nothing else: the API catalog, sync, reports and the web app pick it up automatically.

**Change a mastery rule**
1. Add or adjust a case in `packages/mastery/fixtures/conformance.json` (it fails in TS and C#).
2. Update `packages/mastery/src/engine.ts` **and** `apps/unity/Assets/DuniaLab/Core/Mastery/MasteryEngine.cs`.
3. `npm test` and `dotnet test apps/unity/Core.Tests`. Write an ADR if it changes product behaviour.

**Change the database schema**
1. Edit `apps/api/src/db/schema.ts`, then `npm run db:generate -w @dunialab/api` (creates SQL in `apps/api/drizzle/`).
2. Update `docs/architecture/data-model.md`. Migrations run automatically at API start.

**Test the camera on a real phone (Tier B precursor)**
1. `npm run dev:phone` — serves HTTPS on the LAN and prints the URL to type on the phone.
   The camera API exists only in a *secure context*: `localhost` qualifies, a LAN IP over plain
   HTTP does not, which is why this script exists.
2. On the phone (same Wi-Fi), open the printed `https://<lan-ip>:5173/?check=camera` URL.
   Accept the self-signed certificate warning once ("Advanced" then "Proceed").
3. Tap **Start camera**, then **Take picture**. The 📷 chip in the header toggles the same panel.
4. On this computer, `npm run dev:web` then <http://localhost:5173/?check=camera> works with no
   certificate, because loopback is a secure context.

Nothing is uploaded: the stream and the captured JPEG stay in the page. The E2E test
`tests/e2e/web/camera-device-check.e2e.test.ts` runs Chromium with a synthetic camera and asserts
both that a frame is really decoded and that no request carries image data.
*Full AR on the printed map (Tier A) is a separate step: it needs Unity 6 LTS installed, the ARCore
packages (`DuniaLab > Install required packages`), an Android build and the printed A2 sheet.*

**3D Explorer (in progress; brief: `docs/briefs/3d-explorer.md`)**
Phases 0, 1 and 2 are implemented: decisions, generated assets, and the lazy web viewer.
The viewer raises terrain, supports orbit/zoom and tappable labels, and draws lakes and
static river ribbons. Animated "Show river" is Phase 3; offline caching is Phase 4.
- *Decisions:* [ADR-0008](adr/0008-3d-rendering-stack.md) (three.js in the web app, baked assets) and
  [ADR-0009](adr/0009-geodata-sources-and-3d-assets.md) (data sources, verified licences, how assets are stored).
  Both are **Accepted**. [ADR-0010](adr/0010-web-terrain-rendering.md) records the viewer's
  strided grids, logarithmic depth and dedicated HTML-label portal.
- *Data budgets* are code: `DELIVERY_BUDGET` in `packages/content/src/delivery-budget.ts` (first page load 150 kB gzip
  of JavaScript, first 3D open 3 MB, one HD patch 1.5 MB, one pack 25 MB). Check measurements with
  `deliveryBudgetViolations()`. `tests/e2e/web/bundle-budget.e2e.test.ts` already enforces the first one against the
  real production build.
- *Testing 3D in the browser:* launch Chromium with `launchWebglChromium()` and read what is on screen with
  `screenshotPixels()` + `pixelStats()` (`tests/e2e/support/browser.ts`). Do not read a three.js canvas from page
  script: after the frame it is blank. `tests/e2e/web/webgl2-harness.e2e.test.ts` pins these facts.
- *Elevation data spike:* `npm run spike:cog -w @dunialab/geo` reads one 40 km window around a point from the
  Copernicus elevation data and prints what it cost (about 10 MB of download). Results are recorded in ADR-0009.

**How to see the 3D**
1. Run `npm run dev:web`, open the local URL and tap **Mount Kenya**, then **See in 3D**.
   The land rises; drag to orbit and pinch/scroll to zoom.
2. Use **Whole map** or the header **3D** for the country view. Labels open other places.
   Mountains and the valley use HD patches; lakes use regional terrain; rivers use the overview.
   Opening a river follows its water from source to mouth ([brief](briefs/moving-rivers.md)). `journeyOf` gives the camera,
   `data-flow-progress` and `data-trip` let tests watch it. `WaterSound` makes the sound from filtered noise, with no files.
   A feature with `stops` offers **Travel with questions**: the water waits at `progressTo(stop.at)` until `StopQuestion` is answered.
3. **Map data** shows the source licence notices; **Back to map** returns to 2D.
   Starting a mission also closes 3D. Missing WebGL2 or at most 1 GB reported memory hides
   the 3D controls. Reduced-motion preferences skip the rise and flight.

Assets are served by the `dunialab-content-assets` Vite plugin from the same origin. Production
builds copy only the manifest and its non-preview files into the output directory. The loader
validates JSON, decodes heights without colour/premultiplication changes and limits concurrent
files to four. A failed load or lost graphics context shows an error with a working return path.
Download measurements (production E2E, 2026-11-17): initial JS **148.8 kB gzip**, lazy 3D JS
**252.3 kB gzip**, first whole-map open including manifest and assets **0.749 MB**. Software
Chromium (simulated 4 GB device, medium tier) reached its first mountain frame in **1.36 s**,
overview in **1.13 s** on the targeted run;
these are local test measurements, not phone or mobile-network promises.
Final validation passed: feature/unit tests, typecheck, workspace build, asset verification,
and all **30 E2E tests**, including the real Postgres flows and the five new viewer scenarios.

**Generate or regenerate a pack's 3D assets**
1. `npm run geo:build` (all packs) or `npm run geo:build -- --pack <packId>`.
   The first run downloads open geodata into `.cache/geo/` (gitignored); later runs need no network.
2. Look at `content-assets/<packId>/3d/previews/*.jpg`:
   - `overview.jpg`: the whole map with rivers, lake outlines and the HD patch squares.
   - `river-<id>.jpg`: blue is the traced river, pink the surveyed guide line, black dots the pack's rough line.
   - `lake-<id>.jpg`: the lake outline, its level and area.
   - `patch-<id>.jpg`: each HD close-up.
3. If something is wrong, fix the **pack** (a feature's `anchor`, a river's rough `path`) and regenerate. Never edit files in `content-assets/` by hand.
4. `npm run geo:verify` checks every file's size and SHA-256 against `manifest.json` and the data budgets. The build runs it too and exits 1 on any problem.
5. Commit `content-assets/` (images go through Git LFS automatically). The manifest's `review.status` is `draft` until a teacher has approved the previews; regenerating resets it.

How it works, in one paragraph: the generator reads each pack's map bounds and features and decides what to make from each feature's **kind** (mountains and valleys get an HD patch; rivers with a rough line are traced; lakes are found as flat water in the elevation data). Rivers are traced by flooding the land upward from the sea and remembering the way down, inside a corridor around Natural Earth's surveyed line. Heights are stored as terrain-rgb in lossless WebP; surface colour (elevation tint blended with WorldCover land cover) and relief light are baked into images at a higher resolution than the mesh. Details: `docs/architecture/flows.md` flow 5 and ADR-0009.

What the files are: `tiles/<z>/<x>/<y>/{h,albedo,shade}.webp` (overview and regional levels, standard XYZ tiles), `patches/<featureId>/...` (HD close-ups), `rivers.json`, `lakes.json`, `manifest.json` (the format is `Assets3dManifest` in `packages/content/src/assets3d.ts`). `content-assets/ATTRIBUTION.md` lists the notices we must show; it is generated.

For Unity: `npm run unity -w @dunialab/geo` writes 16-bit RAW heightmaps to `.cache/geo/unity/` from the committed tiles (not committed, because they are derived).

CI: every run verifies sizes, fingerprints and budgets from the Git LFS pointers without downloading the images. The `content-assets` workflow downloads them and checks the real pixels and viewer when assets, the generator, a pack, the web app or its viewer tests change. Viewer E2E explicitly skips pointer-only checkouts.

**Production behaviour you should know about (findings register, 19 Nov 2026)**
- **Only approved lessons in production builds.** A production build of the web app offers only packs whose
  `review.status` is `approved`. Today the Kenya pack is a draft, so `npm run build -w @dunialab/web` shows
  "waiting for teacher approval". For a pilot rehearsal, build with `VITE_ALLOW_DRAFT_CONTENT=true`; the app
  then shows the draft banner. `npm run dev:web` always shows drafts.
- **Packs are validated when the app is built.** An invalid pack fails the build with the reasons (run
  `npm run validate:content`). The browser no longer ships the validation library.
- **Sync sends batches of at most 500 events** (`SYNC_MAX_EVENTS` in `@dunialab/mastery`, shared with the
  API). A failed batch keeps what was not sent for the next try.
- **If the phone cannot save**, progress stays for the session and the app says "not saved on this phone".
  Damaged saved data is set aside under `dunialab.events.v1.damaged`, never deleted.
- **Sign-in and sign-up are rate limited** (5 wrong passwords per account, 30 sign-in attempts per address,
  10 sign-ups per address per hour; `Retry-After` tells the client when). Behind a reverse proxy, set
  `TRUST_PROXY` (for example `1`) so the limits see each visitor's address, not the proxy's.
- **An expired sign-in** signs the parent out with a message; a 401 at the sign-in form is just a wrong password.

**Breaks and carrying on (25 Dec 2026; `docs/briefs/break-and-resume.md`)**
- An unfinished mission shows "Carry on: question n of m" and "Start again". `resumeAt` (`@dunialab/mission`) works the
  place out from the answers really saved; a changed mission starts from the beginning.
- After 20 minutes of play a rest is suggested between questions, then every 10 minutes. Only touches outside the parent
  area count, at most 2 minutes for each; a pause of 10 minutes starts the count again. Numbers: `PLAY_RULES`.
- Two records stay on the phone (`lib/bookmarks.ts`): `dunialab.places.v1` and `dunialab.play.v1`. Never synced.

**Teacher review (25 Dec 2026)**
- `npm run review:sheet` writes `review-packs/<pack>-<version>.html` and `.pdf` (generated, not committed).
- After sign-off: make the corrections in the pack, run it again so the teacher confirms the new content code, then
  set `review.status` to `"approved"` and `reviewedBy`. The code ignores `review`, so approving does not change it.
- Answers are shuffled by the mission session each time a question is asked, so the order in a pack does not matter.

**Motion (25 Dec 2026; `docs/briefs/motion.md`)**
- Every movement teaches or rewards, and nothing waits for one. All of it is CSS at the end of `styles.css`: rules
  describe the end state and keyframes only lead up to it, so "reduce motion" switches movement off safely.
- After an answer on the map, `KenyaMap` moves in on the place for 2.5 s, unless the next question is on the map or
  its answer is that place (`glidesTo` in `lib/map-camera.ts`). Answering or tapping brings the whole map back.
- Rivers follow the real traced line. The build thins `rivers.json` to a few kB per pack
  (`virtual:dunialab-river-lines`); without a valid file the pack's own `path` is drawn.
- "Mastered!" shows on the finished screen only for skills the answers just given have mastered (`newlyMastered`),
  so recovery, a reload or another child never triggers it.

**Quick review (25 Dec 2026; `docs/briefs/spaced-review.md`)**
- When a skill is due, a "Quick review" card appears above the missions. It asks at most five questions, one per
  due skill, with topics mixed. Missions stay available. Everything works offline.
- What is due is worked out from the saved answers every time (`reviewTasks` in `@dunialab/mission`, on top of
  `buildReviewQueue`); nothing is stored as "due". A skill asks for its explanation until one has been accepted,
  then for the question answered longest ago.
- Answers are saved with `context: "review"`. A right answer moves the next review out (1, 3, 7, 14, 30 days), a
  wrong one brings it back tomorrow, and so does a wrong explanation even if the easier follow-up is right.
- To see it on a test phone: play a mission, then open the app the next day (or move the clock forward).

**Durable learning (22 Nov 2026; `docs/briefs/durable-learning.md`)**
- **Two tabs:** every save of the progress store runs inside the browser's cross-tab lock (`navigator.locks`,
  lock `dunialab.events.v1`). The answer is on screen at once; the save follows. Browsers without Web Locks fall
  back to merge-on-write (a tiny window remains there).
- **A new phone:** when a parent picks a child, the app calls `GET /v1/profiles/:id/events?packId=` (pages of
  `SYNC_MAX_EVENTS`, oldest first, `after=<eventId>` for the next page; 404 for anyone but the child's parent)
  and keeps the events as already synced. It shows "Bringing back ...", then how many came back, or a failure
  with Try again.
- **Offline:** production builds register `sw.js` (ADR-0011). After one online visit the app opens with no
  connection and shows "Ready offline". 3D files are cached when first viewed. To reset a test phone: browser
  settings, site data, clear. In Playwright tests, intercept files the worker fetches (3D, app files) with
  `context.route`, not `page.route`.

**Changed by the first CodeRabbit review round (22 Nov 2026; findings register §8)**

- **Drafts are not even in the files.** The build decides which packs the app offers; a withheld pack ships as
  its id only (`virtual:dunialab-packs` exports the selection). One pack folder without `3d/manifest.json`
  ships without 3D, with a warning, instead of failing the build.
- **External AI is off until approved in code:** without `EXTERNAL_AI_APPROVED=true` the API never calls the
  provider, even with `ANTHROPIC_API_KEY` set (decision D3; CR96). The consent lookup has a time limit too (CR91).
- **An empty or incomplete answer from the server is a sync error** (CR92). A batch stays queued unless
  the accepted and duplicate counts are non-negative integers that account for every event in it.
- **Online explanation checks are rationed** (`DEFAULT_RATE_LIMITS`): 40 per parent per hour, 2 at a time
  per parent, 1,000 per deployment per hour. Over any of them, and whenever the consent lookup fails, the
  child gets the device rubric's answer: never an error. A check the server stops waiting for is cancelled
  (`AiGrader.grade(input, { signal })`).
- **A mission bounds its own wait** (`checkerTimeoutMs`; the web app sets `CHECK_WAIT_MS`, 3 s; the server stops first, `AI_TIMEOUT_MS`, 2.5 s), and a second
  press of "Check my answer" gets the first press's result.
- **Sessions:** a late 401 for an older sign-in no longer signs out the newer one; a plain-text 401 still
  ends the session; Sign in and Create account send one request at a time.
- **Signing in (A1):** separate forms (`SignInForm`); every failure is worded by `lib/account.ts`, never shown raw.
  A sign-in is a server record (ADR-0012): sign out here or on all phones, change password, or reset by email. In
  development the reset email is printed in the API's log; production needs a `Mailer` and `APP_URL`.
  In development the web server passes `/v1` to the API (`DUNIALAB_API_URL`, default port 3000).
- **Screens:** the parent area shows "Loading children...", a failure with Try again, or the children; only a
  successful empty list offers Add child. A weekly report shows only for the child and pack it was asked for.
- **Storage:** when the browser gives no storage at all, the app says progress is not saved; a tab whose save
  failed merges with other tabs' saves when it can save again.
- **Content packs** may carry `countryIsoNumeric` (ISO 3166-1 numeric, Kenya "404"); the 2D map highlights
  the home country from it. `country` must be upper case. Repeated criterion or hint ids in one task are refused.
- **Tools:** `npm run validate:content` now runs `scripts/validate-content.mjs` (packages stay pure).
  `npm run sync:unity-content` copies approved packs only (`--allow-drafts` for local development) and removes
  packs no longer in the source. `npm run dev:phone` prints the port Vite really chose.
- **Geodata generator:** the sea is water connected to the edge of the data, so land below sea level keeps its
  tiles and an inland basin is never a river's mouth; rivers keep their outlet and meet lakes at the surface;
  lake search ranks by km and looks past puddles. A 403 from a data mirror is not cached; each mirror has its own
  cache; a missing GLO-30 land tile falls back to GLO-90; downloaded river lines are checked before caching.
  `--params` is checked before any old asset is deleted. `geo:verify` also checks every named tile and every
  recorded size. The Kenya assets were regenerated: the Tana now traces 758.9 km (was 751).

**Running the E2E suite against the Docker image**
`docker compose --profile app up -d --build`, then `E2E_API_URL=http://localhost:3000 E2E_REQUIRE_DB=1 npm run test:e2e`.
The image runs in production mode with the real rate limits, so a second run within an hour fails sign-ups
with 429 (10 sign-ups per address per hour). That is the limit working. Restart the API container between
repeated runs: `docker compose --profile app restart api`. CI uses a fresh container each run.

**Windows: "Vitest failed to find the runner"**
Fixed at the root: every test script starts Vitest through `scripts/vitest.mjs`. The cause was not the folder but the path
Node used to start Vitest: from a terminal in `c:\dev\...` (lower-case drive letter, VS Code's default) npm starts it as
`c:\...`, while the tests' own imports resolve to `C:\...`, so Vitest was loaded twice. The launcher starts it through its
true-case path. To run Vitest by hand use `npm run vitest -- run --project features <file>`, not `npx vitest`.
`tests/e2e/tooling/vitest-launcher.e2e.test.ts` proves the fix on Windows and reports if it is ever no longer needed.

**Use the real AI locally (synthetic answers only):** put `ANTHROPIC_API_KEY` and `EXTERNAL_AI_APPROVED=true`
in `apps/api/.env` and restart `npm run dev:api`. Sign in to the web app with a test parent account. In the
Family area, check the consent box and add a synthetic child; this records consent for the current policy
version (default `2026-11`). Then run the explanation check with a synthetic answer. Without consent to
the current policy version, the check uses the local rubric instead of Claude. Without
`EXTERNAL_AI_APPROVED=true` the key is ignored: until founder decision D3, no child's answer may reach the
provider (findings register CR96). Never set it on a deployment with real children before D3.

## 8. Status and roadmap

For the 19 November baseline, remaining features, decision dependencies and dated delivery
forecast, see the [weekly feature delivery plan](product/weekly-delivery-plan.md).
It distinguishes current implementation from completed release evidence; the historical
foundation table and original 11-week sequence below are not a current completion forecast.

Done on 2026-11-07 (foundation):

| Area | State |
|---|---|
| Monorepo, legacy archived, CI | Done |
| Content schema, validator, Kenya Explorer pack (draft, 6 missions, EN/SW) | Done (**needs teacher review**) |
| Mastery engine (TS) + conformance fixtures; C# port passing them | Done |
| Mission session package | Done |
| API: auth, consent, profiles, sync, report, catalog, AI check with guardrails | Done |
| Postgres schema + migrations, Docker image | Done |
| Web Tier C: 2D map, missions, offline queue, parent area | Done (MVP quality) |
| Unity: project skeleton, package bootstrap, Tier A anchor scaffold | Scaffold (not yet opened in an editor) |

Next, mapped to the product definition's 11-week build (mid-Nov 2026 to end of Jan 2027):

1. **Week 1:** Test the 20 most common pilot-family phones (ARCore support, Tier B performance) and use the results to set the tier split.
2. **Week 1-2:** Tier B spike: on-device recognition of the A2 map (OpenCV-based vs licensed SDK). This is the pitch demo.
3. Unity: mission runner (port of `@dunialab/mission`), offline queue + sync client, 3D Kenya terrain, Addressables pack.
4. **AI eval harness:** 50+ real, teacher-marked explanations per rubric; measure the five AI gates (product definition) and cost per check.
5. Recorded English/Kiswahili narration; Localization tables.
6. Teacher class view (basic class mastery table); parent report link by SMS/WhatsApp.
7. Before any child uses it: DPIA, ODPC registration, lawyer review, account deletion + retention job, rate limiting.
8. Pilot: usability (2 schools, 3 weeks), then outcomes (4 schools, 6 weeks), Term 1 2027.

## 9. Open questions

- Share of Grade 4-6 learners in private schools (KNBS / Ministry statistics).
- Hosting region and cross-border transfer safeguards for children's data (lawyer).
- Confirmed Term 1 2027 dates.
- Tier B recognition approach and its licence cost.
- Real AI cost per explanation check; whether a smaller model passes the five gates (founder's decision, with eval data).

## 10. Glossary

| Term | Meaning |
|---|---|
| **CBC** | Kenya's Competency-Based Curriculum: assessment asks learners to apply and explain |
| **KICD** | Kenya Institute of Curriculum Development: approves curriculum content |
| **KNEC** | Kenya National Examinations Council: school-based assessments |
| **ODPC** | Office of the Data Protection Commissioner (Kenya) |
| **DPIA** | Data protection impact assessment |
| **Strand / sub-strand** | Curriculum units. Strand 1.0 has sub-strands 1.1-1.4 |
| **Skill** | A learning outcome we track mastery for; belongs to a sub-strand |
| **Content pack** | JSON describing one curriculum unit; the unit of growth |
| **AttemptEvent** | One recorded answer; the only thing synced |
| **Leitner box** | Spaced-repetition bucket that sets the next review interval |
| **Interleaving** | Mixing topics in review instead of repeating one |
| **Tier A/B/C** | Full AR / scan-and-pop 3D / flat 2D map |
| **Port / adapter** | An interface (port) the core depends on, and a swappable implementation (adapter) |
| **Exemplar** | A model answer written by the teacher |
| **Follow-up** | The multiple-choice question used when an explanation cannot be accepted |
