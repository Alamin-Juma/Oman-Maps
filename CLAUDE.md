# DuniaLab: rules for working in this repo

DuniaLab turns printed, curriculum-mapped maps into guided learning missions on any Android phone.
MVP: Kenya Grade 5 Social Studies, Strand 1 (sub-strands 1.1 and 1.3), six missions.
**Source of truth:** `docs/product/product-definition.md`. Keep it current: when a decision changes the product
(scope, roadmap, features, pricing, data rules), update this file in the same change. The `.docx` beside it is the
original, kept for reference only; never edit it.
**Start here:** `docs/technical-guide.md`, then `docs/architecture/`.

## Non-negotiable rules

### 1. Test-driven: the test is the specification (Feature → Unit → Code → E2E)
Full rule: `docs/engineering/testing-workflow.md`. The order is fixed:
1. **Validate first with a failing test.** Write the **feature test** in `tests/features/<area>/*.feature.test.ts`
   (Given/When/Then, public API only). Run it and **see it fail for the right reason** before any code exists.
2. **Then the unit test** for the code you are about to write (`packages/*/test`, `apps/*/test`). See it fail.
3. **Then the implementation**, the smallest code that makes both pass.
4. **Then the E2E test** in `tests/e2e/` against the real system (`npm run db:up`, built API or Docker image).
A feature is not done without all of them. Logic implemented in two languages (mastery rules: TS + C#) is
specified by shared JSON fixtures; change the fixture first.

**Every test is a file in the repo, never only a check run in an agent's session.** The failing feature
test, the failing unit test assertions and the final E2E test are all written into their folders
(`tests/features/`, `packages/*/test` or `apps/*/test`, `tests/e2e/`) and committed with the change, so
anyone can run them again and CI runs them on every push. A one-off probe (a `curl`, a throwaway script,
a background command) may help an agent investigate, but it is **never** evidence: if a result matters,
it becomes a test file first, and the ledger names that file.

**A failing test is fixed in the CODE, never by editing the test to match the code.** When a test fails:
- Assume the code is wrong. Find where the code fails the requirement and change the code.
- Change a test **only** when you can show the test itself is wrong: it asserts something the product
  definition, an ADR or the brief does not require, or it is broken as a test (wrong argument, wrong
  setup, flaky timing, measuring the wrong build). "The code does X, so the test should expect X" is
  never a reason.
- Every such test change is recorded in `docs/engineering/ledger.md` ("Test changes after a failure")
  with: the test, what failed, the evidence that the test (not the code) was wrong, and what changed.
  It is reviewed like any other finding. Silence is not allowed.
- Never weaken a test to make it pass: no loosening a number, deleting an assertion, adding a skip,
  raising a budget or widening a tolerance without that recorded evidence.

### 2. Architecture docs are updated with every architectural change
Any new/removed component, data store, external service, cross-component call, data flow or extension point
must, **in the same change**:
- update the affected Mermaid diagram(s) in `docs/architecture/` (`README.md`, `flows.md`, `data-model.md`),
- add a line to the **Architecture change log** in `docs/architecture/README.md`,
- add an ADR in `docs/adr/` if a decision with trade-offs was made.
Schema changes always update `docs/architecture/data-model.md`.

### 3. Modular from day one: new grades/subjects/countries are content drops
- Curriculum-specific data lives only in **content packs** (`packages/content/packs/*.json`), validated by `npm run validate:content`.
- **Never** branch code on a pack id, grade, subject or country. All progress is scoped by `packId`.
- The API depends on ports (`Store`, `AiGrader`), not concrete adapters. Apps never import each other.
- `packages/*` stay pure (no I/O, no framework).
- If growth would require editing POC code, stop and add an extension point instead (and update the "Extension points" table).

### 4. Child safety and data protection (product definition)
- Collect only: parent account, child nickname + grade + picture PIN, learning events. Request schemas are `.strict()`.
- No free AI conversation. The AI only returns ids (criteria, approved hint) + verdict/confidence; `decideFeedback` decides.
- Nothing identifying a child is ever sent to the AI. No camera image leaves the device.
- Every online step has an offline fallback; a mission never waits on the network.
- Only `review.status = "approved"` packs ship to children in production.

### 5. How we work: briefs, reviews, git (adopted 2026-11-19; reasons in `docs/engineering/findings-register.md` §5)
- **Brief before build.** A feature is written up from `docs/briefs/_template.md` and reviewed for *product*
  pass/fail before any agent implements it. Fixing a wrong design in prose costs an edit; in code, a rewrite.
- **Every review finding gets a status** in `docs/engineering/findings-register.md`: fixed (with the test
  that fails without it), declined (with a reason from this codebase), or deferred (with cost and trigger).
  Silence is not a status. Verify a finding against the code before agreeing or disagreeing.
- **Prove a new check can fail.** Break it on purpose, watch its test go red, restore it, then `git diff`
  to confirm the restore. Every "X is hidden or refused" test first asserts X is visible to someone allowed.
- **Every screen tells the truth.** Loading, failed, refused, empty, partial, truncated and "not saved on
  this phone" never look alike; each gets a component test.
- **Git:** stage files **by name** (never `git add -A` or `git add .`); check `git diff --cached --stat`
  before every commit; agents do not push: a human reviews, runs the code, then pushes.
- **Main is stable.** Shipped behaviour changes only on an explicit product decision. Never weaken or skip
  a failing test, widen a permission, or remove a guard to make new work fit. If existing behaviour is
  wrong, say so and stop on that part.
- **Leave no server running**, and stop only the processes your task started. A stale server can imitate
  a permission or data bug; check for one before changing code.
- **Every feature ships with a manual test guide in the same change** (`docs/manual-tests/NN-feature.md`): after
  `npm run dev`, which screen to open, what to press, what should appear, in plain English. Walk every step in the
  running app before writing it, link it from the feature's brief, and update it when a screen changes. Not done without it.

### 6. Every change is recorded, and the docs move with it
Each piece of work, in the same change, before it is called done:
1. **Ledger:** add an entry to `docs/engineering/ledger.md`: date, what changed and why, the tests that
   prove it (feature, unit, E2E), the files touched, findings closed, and any test changed after a failure.
2. **Docs that describe what changed:** `docs/technical-guide.md` (behaviour), `docs/architecture/`
   (rule 2), `docs/engineering/findings-register.md` (statuses), `CLAUDE.md` (new rules, commands, repo map).
3. **Then the plans, if affected:** `docs/product/weekly-delivery-plan.md` (what was delivered in which week,
   what moved) and `docs/product/product-definition.md` (only when a product decision changed).
A change without its ledger entry is not done, whatever the tests say.

## Repo map
```
packages/content   pack schema, validator, offline rubric checker, packs/*.json
packages/mastery   mastery rules, spaced review, weekly summary, fixtures/conformance.json
packages/mission   tier-agnostic mission session (tasks, one hint, follow-up, events); quick-review question
                   choice, resume and break rules (fixtures/*.json: change them first, C# will share them);
                   map games: find-it.ts, region-trip.ts (practice only, no learning event)
apps/api           NestJS 12 + Drizzle + Postgres; ports: Store, AiGrader; ContentRegistry
apps/web           React + Vite: Tier C 2D map + parent report
apps/web/src/three lazy 3D viewer: pure planner, bounded same-origin loader, terrain/water + orbit, rivers that
                   flow (river-journey.ts) and water sound made on the phone (water-sound.ts)
tools/geo          geodata generator for 3D assets (ADR-0009); does I/O, so it is not in packages/.
                   Pure core (river tracing, lakes, baking) behind source ports; remote adapters; CLI
content-assets     GENERATED 3D assets per pack (tiles, patches, rivers, lakes, previews, manifest).
                   Never edit by hand: change the pack or the generator and run `npm run geo:build`.
                   Images are in Git LFS
apps/unity         Unity 6 LTS learner app (Tier A AR, Tier B scan-and-pop);
                   Assets/DuniaLab/Core is plain C# tested by Core.Tests (`dotnet test`)
tests/features     acceptance specs (written first)
tests/e2e          end-to-end against the real system (support/browser.ts: WebGL2 launch + pixel read-back)
docs/              product, architecture (diagrams), adr, engineering, technical-guide, briefs
packages/content/atlases   map of a country's regions: words by hand, shapes/ generated (`node scripts/region-shapes.mjs <atlas id>`)
recordings         recorded voices per pack (Git LFS); a file's name holds a code of the words it reads (`npm run narration`)
legacy/            2019 Oman Maps (reference only, never built)
```

## Commands
```
npm install
npm run build                 # all workspaces
npm test                      # feature + unit tests
npm run db:up                 # Postgres on :5433 (docker compose)
npm run test:e2e              # E2E (spawns built API against Postgres); E2E_REQUIRE_DB=1 fails instead of skipping
npm run typecheck             # all workspaces + the root tests (typecheck:tests)
npm run validate:content      # validate content packs and region atlases (scripts/validate-content.mjs)
npm run review:sheet          # printable teacher review of every pack, in review-packs/ (not committed)
npm run marking:check -- <file>   # is the checker as fair as two teachers? (marking/ is never committed: children's words)
npm run narration             # script for the voice artists (review-packs/), and a check of recordings/<pack id>/
npm run sync:unity-content    # copy APPROVED packs into Unity (--allow-drafts: local development only)
npm run dev                   # database (if Docker runs), API and web together; `-- --phone` for a phone on the Wi-Fi
npm run dev:api               # API on :3000, restarts when API code changes (`npm run dev` does not)
npm run dev:web               # web on :5173 (sign-in needs the API too)
npm run dev:phone             # web over HTTPS on the LAN (real-phone camera testing)
npm run geo:build              # generate 3D assets for every pack (first run downloads open geodata into .cache/geo)
npm run geo:build -- --pack <id>   # ...for one pack
npm run geo:verify             # check content-assets against manifests, fingerprints and data budgets
npm run vitest -- <args>       # run Vitest directly (use this, not `npx vitest`: see Conventions)
docker compose --profile app up -d --build   # API image + Postgres; then E2E_API_URL=http://localhost:3000 npm run test:e2e
```

## Conventions
- TypeScript 7, ESM, `strict` + `noUncheckedIndexedAccess`. Relative imports end in `.js`.
- Nest DI uses explicit `@Inject(TOKEN)`. Validate all input with zod (`common/zod.ts#parse`).
- Claude API: default model `claude-opus-5-5`, configurable via `AI_MODEL`; structured outputs; never send child identity.
- Production web builds offer approved packs only, and draft content is not even bundled; `VITE_ALLOW_DRAFT_CONTENT=true`
  is for rehearsals and tests. Test-only overrides: `DUNIALAB_PACKS_DIR`, `DUNIALAB_ASSETS_DIR`, `DUNIALAB_UNITY_PACKS_DIR`.
  Browser E2E builds set `NODE_ENV=production` (under Vitest it is `test`, which bundles React's dev mode).
- A deployment for real children sets `SERVING_CHILDREN=true` (API) and `VITE_SERVING_CHILDREN=true` (web build): both then
  refuse drafts and non-https addresses. See `docs/engineering/runbook.md` (also: restoring a backup without bringing deleted children back).
- A teacher reads a child only through a `class_members` row (ADR-0014): never add another way. Classes are off for real children until `SCHOOL_CLASSES_APPROVED=true`.
- Destructive parent actions ask for the password through `PasswordConfirmation.require`; log ids, never names.
- The sync batch limit is `SYNC_MAX_EVENTS` (`@dunialab/mastery`); never hard-code 500 anywhere.
- Paid AI checks are rationed by `DEFAULT_RATE_LIMITS` (`aiChecksPerParent`, `aiConcurrentPerParent`,
  `aiChecksPerDeployment`); over any limit the child gets the local rubric, never an error.
- Production web builds register a service worker (ADR-0011). In browser E2E, intercept app or 3D files with
  `context.route`: `page.route` cannot see requests the worker makes.
- When reading a test run, read the "Test Files" line too: a failing `beforeAll` reports its tests as
  "skipped" while the file (and the run) fails.
- Data budgets live in `DELIVERY_BUDGET` (`packages/content/src/delivery-budget.ts`); never hard-code a size limit elsewhere.
- Tests always start through `scripts/vitest.mjs` (all `npm test*` scripts do). On Windows, a terminal in
  `c:\...` (lower-case drive, VS Code's default) makes a directly started Vitest load itself twice and fail
  with "failed to find the runner"; the launcher starts it through its true-case path. Do not call `npx vitest`.
- The generator never names a pack, feature or place: behaviour comes from `feature.kind` and data
  (a feature test greps `tools/geo/src` for place names).
- Commit only when asked. Every change gets a ledger entry and its docs in the same change (rule 6).
