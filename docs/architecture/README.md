# DuniaLab Architecture

> **Rule:** every architectural change updates this folder **in the same PR**:
> the diagram(s) it affects and a line in the [change log](#architecture-change-log).
> An "architectural change" is any new or removed component, data store, external
> service, cross-component call, data flow, or extension point.
> See [`CLAUDE.md`](../../CLAUDE.md) and [ADR-0004](../adr/0004-content-packs-are-the-extension-point.md).

Diagrams are [Mermaid](https://mermaid.js.org): text in Markdown, rendered by GitHub
and VS Code, and reviewed in diffs like code.

| Doc | What it shows |
|---|---|
| This page | System context, components and "what touches what", extension points |
| [flows.md](flows.md) | Sequence diagrams for the key runtime flows |
| [data-model.md](data-model.md) | Database tables and what we deliberately do **not** store |

---

## 1. System context

Who and what DuniaLab talks to.

```mermaid
flowchart LR
  child([Child, Grade 5])
  parent([Parent])
  teacher([Teacher])
  map[/Printed A2 Kenya Explorer map/]

  subgraph phone[Family Android phone]
    unity[Learner app, PLANNED<br/>Unity: Tier A full AR / Tier B scan-and-pop<br/>scaffolding only today: register P4]
  end
  subgraph browser[Any browser]
    web[Web app<br/>Tier C 2D map + parent report<br/>opens offline: service worker, ADR-0011]
  end

  api[DuniaLab API<br/>NestJS]
  db[(PostgreSQL)]
  claude[[Claude API<br/>explanation grading only]]
  sms[[SMS / WhatsApp link<br/>planned]]

  child -- points phone at --> map
  child --> unity
  child --> web
  parent --> web
  teacher --> web
  unity -- HTTPS: sync, check, catalog --> api
  web -- HTTPS --> api
  api --> db
  api -- task + rubric + answer only --> claude
  api -. weekly report link .-> sms
  sms -.-> parent
```

**Boundaries that matter**

- **No camera image leaves the phone.** Map recognition runs on the device. The web camera
  device check (Tier B precursor) holds its stream locally and draws to a local canvas; it has no
  API client, and an E2E test asserts no request carries a frame.
- **Claude is never sent the child's identity, but the answer text can contain it.** It receives the task, rubric, approved hints, exemplar, locale and the answer text, never a profile id, nickname or grade, and only for parents who consented to the current policy. The phone sends nothing it can accept by itself; otherwise nicknames of the family's children, numbers, emails and links are **removed on the phone, and again by the API**. Any other name or a school typed into the answer is **not** removed: redaction is data minimisation, not a guarantee. Whether external grading may run at all until that is solved is founder decision **D3** (findings register S3, CR5); external AI stays off until then. Online checks are rationed per parent and per deployment, and cancelled when the server stops waiting (CR7).
- **Open geodata is used at build time only.** The generator (`tools/geo`) downloads elevation and land-cover data on a developer machine; learners' devices only ever fetch our own generated files from our own origin (ADR-0009).
- **A mission never waits on the network.** The only online step (the AI check) has an offline fallback.

---

## 2. Components: what touches what

```mermaid
flowchart TB
  subgraph packages[Shared packages: pure, no I/O]
    content["@dunialab/content<br/>pack schema, validator,<br/>offline rubric checker"]
    mastery["@dunialab/mastery<br/>fixed mastery rules,<br/>spaced review, weekly summary"]
    mission["@dunialab/mission<br/>mission session state machine<br/>(tasks, 1 hint, follow-up, events)"]
    packs[/"content packs (JSON)<br/>kenya-explorer.json, ..."/]
    fixtures[/"mastery conformance<br/>fixtures (JSON)"/]
  end

  subgraph api[apps/api: NestJS]
    registry[ContentRegistry<br/>loads every pack in a folder]
    ctrls[Controllers<br/>auth, family, progress, classes,<br/>explanations, catalog]
    decide[decideFeedback<br/>AI guardrails]
    storePort{{Store port}}
    graderPort{{AiGrader port}}
    mailPort{{Mailer port}}
    logMailer[LogMailer<br/>development only]
    pgStore[PostgresStore]
    memStore[InMemoryStore<br/>tests/demo]
    claudeGrader[ClaudeGrader]
  end

  subgraph web[apps/web: React + Vite]
    tierC[Tier C 2D map + mission player]
    queue[Offline event queue<br/>localStorage]
    basemap[/Regional basemap<br/>generated from world-atlas/]
    camcheck[Camera device check<br/>getUserMedia + canvas<br/>frames never leave the phone]
  end

  subgraph unity[apps/unity: Unity 6 LTS]
    csMastery[C# mastery engine<br/>DuniaLab.Core, no UnityEngine]
    tierSel[Tier selector A/B/C]
    tiers[Tier A / Tier B scenes]
    addr[Addressables content bundles]
  end
  coreTests[[Core.Tests<br/>dotnet test, no Unity licence]]

  db[(PostgreSQL)]
  claudeApi[[Claude API]]

  packs --> content
  content --> registry
  registry --> ctrls
  mastery --> ctrls
  ctrls --> decide --> content
  ctrls --> storePort
  storePort --> pgStore --> db
  storePort --> memStore
  ctrls --> mailPort --> logMailer
  ctrls --> graderPort --> claudeGrader --> claudeApi

  content --> mission
  mastery --> mission
  mission --> tierC
  mastery --> tierC
  packs -- bundled at build --> tierC
  basemap --> tierC
  cam[[Phone camera]] --> camcheck
  tierC --> queue
  queue -- HTTP sync --> ctrls
  tierC -- HTTP check --> ctrls

  packs -. synced by scripts/sync-unity-content .-> addr

  %% 3D Explorer (ADR-0008, ADR-0009). Dashed = planned, built in later phases of docs/briefs/3d-explorer.md
  subgraph geo[tools/geo: geodata generator]
    geoplan[Plan: what to make<br/>from bounds + feature KIND]
    geosrc{{Source ports<br/>elevation, land cover, guide rivers}}
    georemote[Remote adapters<br/>range reads, retries, disk cache]
    geocore[Pure core: river tracing, lakes,<br/>baking heights, colour, relief light]
    geoverify[verify: manifest, fingerprints,<br/>budgets, LFS pointers]
  end
  opendata[[Open geodata, build time only<br/>Copernicus DEM, WorldCover, Natural Earth]]
  assets3d[/"content-assets/&lt;packId&gt;/3d<br/>tiles, patches, rivers.json, lakes.json,<br/>previews, manifest.json (images in Git LFS)"/]
  manifestSchema["Assets3dManifest schema<br/>(in @dunialab/content)"]
  viewer3d[3D viewer, lazy chunk<br/>pure planner + loader + three.js<br/>rise, orbit, moving rivers,<br/>water sound made on the phone, pack facts]
  assetserver[Vite content-assets plugin<br/>manifest allowlist, no previews<br/>dev route + production copy]
  budget["DELIVERY_BUDGET<br/>data budgets as code<br/>(in @dunialab/content)"]

  opendata -- HTTPS range reads --> georemote
  georemote --> geosrc
  packs -- bounds + features --> geoplan
  geoplan --> geocore
  geosrc --> geocore
  geocore --> assets3d
  geoverify --> assets3d
  manifestSchema --> geocore
  manifestSchema --> geoverify
  manifestSchema --> viewer3d
  assets3d --> assetserver
  assetserver -- same-origin JSON + WebP, max 4 loads --> viewer3d
  tierC -- "See in 3D / whole map; no mission running" --> viewer3d
  viewer3d -- "Back to map / no WebGL2 / failure" --> tierC
  assets3d -. RAW heightmaps .-> addr
  budget -- enforced on every build and in CI --> geoverify
  budget -- bundle test --> tierC
  fixtures -. same cases must pass .-> coreTests
  coreTests --> csMastery
  fixtures --> mastery
  mission -. same flow, ported to C# .-> tiers
  tierSel --> tiers
  tiers --> csMastery
  tiers -- HTTP --> ctrls
```

### Dependency rules

1. `packages/*` are **pure**: no network, no database, no framework. Every app can use them.
2. Apps depend on packages, **never on each other** (they talk over HTTP).
3. The API depends on **ports** (`Store`, `AiGrader`, `Mailer`), not on Postgres or Claude directly. Adapters are chosen once, in `main.ts` / `app.factory.ts`.
4. Logic that exists in two languages (mastery rules in TypeScript and C#) is specified by **shared JSON fixtures**. Change the fixture first.

---

## 3. Extension points (how DuniaLab grows without touching the POC)

Built in from day one, so new grades, subjects and countries are **content drops**, not rewrites.

| To add... | You change | You do NOT change |
|---|---|---|
| A new grade / subject / country (e.g. Grade 6 East Africa, Tanzania) | Add a pack JSON to the packs folder (+ its print target and 3D assets for Unity) | API, web, mastery engine |
| A mission or task to an existing pack | The pack JSON; run `npm run validate:content` | Any code |
| A new task type (e.g. drag-and-drop) | `packages/content` schema + `packages/mission` + each client renderer | API sync/mastery (they only see events) |
| A new region's basemap (web) | `npm run basemap -w @dunialab/web` after adding the pack | Map component |
| A new language | Add the locale to `LocalizedText` and translate packs | Mastery, sync |
| 3D terrain, rivers and lakes for a new pack (ADR-0009) | `npm run geo:build`; review `previews/`; commit `content-assets/<packId>/3d` | Generator code, 3D viewer |
| HD close-ups for another kind of feature | `patchKmByKind` in `tools/geo/src/plan.ts` (a kind and a size in km) | Any id-specific code (there is none) |
| A different elevation or land-cover provider | A new adapter for the source ports in `tools/geo/src/plan.ts` | The generator core, the manifest |
| An email service (password reset) | A `Mailer` adapter, chosen in `main.ts` | Controllers |
| A different AI provider | A new `AiGrader` adapter | Controllers, guardrails |
| A different database | A new `Store` adapter | Controllers |
| A new mastery rule | A fixture case, then TypeScript + C# | Content packs |

Guarded by the feature test `tests/features/api/new-grade-is-a-content-drop.feature.test.ts`.

---

## Architecture change log

Newest first. One line per change; link the PR/ADR.

| Date | Change | Diagrams updated | Ref |
|---|---|---|---|
| 2027-01-02 | **Map games**: pure trip rules in `packages/mission/src/region-trip.ts`; optional `ratios` and `clue` in an atlas and `stops` on a pack feature (additions, older files stay valid). Everything runs on the phone; no learning event, request, API or database change | Components | [map games](../briefs/map-games.md) |
| 2027-01-02 | **Moving rivers and region pages**: the 3D view follows a river's water (`three/river-journey.ts`, from the existing `rivers.json`) and makes water sound on the phone with Web Audio (`three/water-sound.ts`). New phone-only setting `dunialab.water-sound.v1`. The region atlas gains optional `figures` (with sources) and `topics`; its page takes the place of the lessons beside the map. No new request, service, API or database change | Components | [moving rivers](../briefs/moving-rivers.md), [region atlas](../briefs/region-atlas.md) |
| 2027-01-02 | **Region atlas** (map of all counties): content in `packages/content/atlases/<id>.json`, outlines generated by `scripts/region-shapes.mjs` from an open boundary file (checked by SHA-256). The web build validates both and offers the atlas of its packs' country as a separate lazy file (`virtual:dunialab-atlases`), with lakes and rivers from `content-assets`. What a child found stays on the phone (`dunialab.regions.v1`). No API, event or database change |
| 2027-01-02 | **Recorded voices**: files in `recordings/<pack id>/` (Git LFS), named by the words they read. The web build offers only those that match the pack (`virtual:dunialab-narration`), under `content-assets/<pack id>/audio/`, kept offline by the service worker. `narrationKey` left the pack schema. New limits in `DELIVERY_BUDGET` | none | [brief](../briefs/narration.md) |
| 2027-01-01 | **Fair-marking check**: `scripts/check-marking.mjs` over pure code in `@dunialab/content` (`marking.ts`). Reads a local file, writes a local report, calls nothing | none | [brief](../briefs/fair-marking.md) |
| 2027-01-01 | **What to teach again**: optional `warmUps` in a content pack, for teachers. The class table answer gains `teachAgain` and `goingWell`, worked out from stored answers in `apps/api/src/classes/teach-again.ts`. The web build leaves words for teachers and parents out of the children's download. No schema change | none | [brief](../briefs/teach-again.md) |
| 2027-01-01 | **Private answers**: the phone checks an explanation first and sends only a cleaned copy (`privateChecker` in web, `privateAnswer` in `@dunialab/content`); the API also removes the account's nicknames before the AI. No schema or route change | Flows (1) | [ADR-0005, amended](../adr/0005-ai-guardrails.md) |
| 2027-01-01 | **Teacher classes**: tables `classes` and `class_members`, `ClassesController` and `ClassPlacesController`, and the class screens in the web app. A place in a class is the teacher's only permission. Off for real children until `SCHOOL_CLASSES_APPROVED` | Components, Data model, Flows (14) | [ADR-0014](../adr/0014-a-class-place-is-the-permission.md) |
| 2027-01-01 | **Things to do at home**: optional `challenges` and `skills[].homeActivity` in a content pack; "done" is a small local record, never synced. The report answer gains `activity`, chosen by `homeSkill` in `@dunialab/mastery` | none | [challenges](../briefs/explorer-challenges.md), [card](../briefs/weekly-card.md) |
| 2027-01-01 | **Word-tile sentences**: optional `sentence` in an explain question of a content pack; checked by pure code in `@dunialab/content`, played by `@dunialab/mission`. No request, store or component added | none | [brief](../briefs/sentence-builder.md) |
| 2027-01-01 | **Children's pictures are checked on the phone** (`family.ts`: a salted hash and wrong tries); the server checks once per new phone. New API routes: check and replace pictures, delete a child, delete the account, current consent. No schema change | Flows 12 and 13 | [0013](../adr/0013-pictures-checked-on-the-phone.md) |
| 2027-01-01 | **A deployment can be marked as serving children** (`SERVING_CHILDREN`, `VITE_SERVING_CHILDREN`): it then refuses drafts and unsafe addresses. Migrations take a database lock, so several API copies can start together | none | [runbook](../engineering/runbook.md) |
| 2026-12-25 | **Parent sign-ins have server records**; password change and reset; `Mailer` port; tables `parent_sessions`, `password_resets` | Components, flow 11, data model | [0012](../adr/0012-parent-sign-ins.md) |
| 2026-12-25 | **Development proxy**: the web development server passes `/v1` to the API, so page and API share one address (also from a phone). Production is unchanged | none (development only) | [ledger](../engineering/ledger.md) |
| 2026-12-25 | **Carrying on a mission, and break suggestions**: pure `resumeAt` and play-time rules in `@dunialab/mission` (shared fixtures for the later C# version); two small local records in the web app, never synced | Flow 10 | [brief](../briefs/break-and-resume.md) |
| 2026-12-25 | **Real rivers on the 2D map**: the web build reads each offered pack's generated `rivers.json` and writes a light line into the app (`virtual:dunialab-river-lines`). No new request, component or store; the pack's own path is the fallback | None changed | [brief](../briefs/motion.md) |
| 2026-12-25 | **Quick review** (spaced review reaches the child): `reviewTasks` and `createReviewSession` in `@dunialab/mission`, specified by a shared fixture for the later C# version; the session now plays any list of tasks, not only a pack's mission. Mastery rule: a follow-up no longer counts as a successful review (TypeScript and C#) | Flow 9 | [brief](../briefs/spaced-review.md) |
| 2026-11-22 | Durable learning (brief `docs/briefs/durable-learning.md`): the web event queue saves inside the browser's **cross-tab lock** (Web Locks; merge-on-write fallback); new read-only endpoint **`GET /v1/profiles/:id/events`** for recovering progress on a new phone; a **service worker** (offline shell: app precached, 3D cached on first view, API never cached; ADR-0011) | Flows 2, 7, 8; context diagram (web app) | [ADR-0011](../adr/0011-web-offline-shell.md) |
| 2026-11-22 | First CodeRabbit review round (findings register §8): **AI admission control** in the explanations controller (per-parent allowance and concurrency, deployment cap, cancellation through the `AiGrader` port's `signal`); **build-time pack selection** (`virtual:dunialab-packs` exports the selection, drafts never bundled in production); content-pack field **`countryIsoNumeric`** (P9: no country table in the app); **content validator moved** from `packages/content` to `scripts/validate-content.mjs`; Unity sync copies approved packs only; generator **ocean mask** (sea = connected to the data edge), source-scoped geodata caches, GLO-90 fallback | Context diagram (Unity learner app marked planned) | [findings register](../engineering/findings-register.md) |
| 2026-11-19 | Review fixes (findings register): **sync contract** `SYNC_MAX_EVENTS` shared by API and clients via `@dunialab/mastery`, with an API body limit sized from it; web **batched sync**; **sign-in/sign-up rate limiter** in the API (`AttemptLimiter`, `TRUST_PROXY`); web **session scope** (sign-out and expired sign-in drop late answers); **content packs validated at build time** (invalid pack fails the build; production offers approved packs only and ships only their 3D files); first load 150.4 -> 121.7 kB | Flows (sync) | [findings register](../engineering/findings-register.md) |
| 2026-11-17 | 3D Explorer, Phase 2: lazy web viewer, pure scene planner, bounded same-origin loader and Vite manifest allowlist (dev serving / production copy, previews excluded). Terrain rise, orbit, labels, lake surfaces and static rivers; localized facts and source notices; 2D fallback and mission isolation. WebGL E2E and first-open budget enforced | Components, Flow 6 | [ADR-0008](../adr/0008-3d-rendering-stack.md), [ADR-0010](../adr/0010-web-terrain-rendering.md) |
| 2026-11-16 | 3D Explorer, Phase 0 (decisions and spikes): `tools/geo` workspace with a one-window Copernicus DEM spike; data budgets as code (`DELIVERY_BUDGET` in `@dunialab/content`) with a production-bundle test; E2E WebGL2 harness (SwiftShader, screenshot read-back). Planned, not built: generator, `content-assets/`, 3D viewer. Open geodata is a **build-time** source only; nothing new is contacted at runtime | Components, Extension points | [ADR-0008](../adr/0008-3d-rendering-stack.md), [ADR-0009](../adr/0009-geodata-sources-and-3d-assets.md) (both Proposed) |
| 2026-11-08 | Web camera device check (Tier B scan-and-pop precursor): `getUserMedia` + local canvas capture, no network path; HTTPS dev server (`npm run dev:phone`) so a real phone has a secure context | Context, Components | `apps/web/src/components/CameraCheck.tsx` |
| 2026-11-07 | PR #1 review: AI egress gate (current-policy consent required; phone/email/URL redaction before the provider); web queue ownership per learner (guest events adopted once, per-session guest id rotated on sign-out); dev ports bound to loopback; CI least-privilege token | Context, Flows | [ADR-0005](../adr/0005-ai-guardrails.md) amendment |
| 2026-11-07 | CI pipeline: build + features + unit, C# core via dotnet, E2E (Postgres service + Chromium), Docker build | n/a (pipeline) | `.github/workflows/ci.yml` |
| 2026-11-07 | Web Tier C: bundled packs, offline event queue, regional basemap (world-atlas cut to pack bounds) | Components | `apps/web` |
| 2026-11-07 | `@dunialab/mission`: tier-agnostic mission session shared by web and (ported) Unity | Components, Flows | ADR-0004 |
| 2026-11-07 | Unity `DuniaLab.Core` (plain C#) + `Core.Tests` (dotnet) running the shared mastery fixtures; tier selector | Components | ADR-0002, ADR-0003 |
| 2026-11-07 | API container image (`docker/api.Dockerfile`) and compose `app` profile for E2E | Context | this PR |
| 2026-11-07 | Content registry + catalog: packs are the extension point; progress scoped by `packId` | Components, Extension points | [ADR-0004](../adr/0004-content-packs-are-the-extension-point.md) |
| 2026-11-07 | AI grading behind `AiGrader` port with guardrails + offline fallback | Context, Components, Flows | [ADR-0005](../adr/0005-ai-guardrails.md) |
| 2026-11-07 | Event-sourced mastery with shared TS/C# conformance fixtures | Components, Flows, Data model | [ADR-0003](../adr/0003-event-sourced-mastery.md) |
| 2026-11-07 | Monorepo created; 2019 Oman Maps archived to `legacy/` | All | [ADR-0001](../adr/0001-rebuild-as-monorepo.md) |
