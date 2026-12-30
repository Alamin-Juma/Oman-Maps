# Brief: durable learning on the web (two tabs, a new phone, offline reopening)

**Test it by hand:** [09-progress-is-never-lost](../manual-tests/09-progress-is-never-lost.md).
**For:** an agent or engineer building in this repo.
**Status:** **approved by the founder, 22 November 2026** ("do the complete durable-learning"), with the
recommended answers to the three questions below: A uses Web Locks; B recovers automatically with a visible
"recovering" state; C may add `vite-plugin-pwa`, subject to its ADR and the first-load budget. Ready to build.
**Branch:** `feat/3d-explorer` for now (the founder decides whether this moves to its own branch). Do not push.

Weekly plan: W4 (reliable local storage) and W5 (download once, reopen offline, recover), pulled forward while
founder decisions D1, D4 and D5 are open. Findings register: **R3** (two tabs), **CR22** (its untested window),
**R5** (a new phone shows no progress), **P2** (no offline reopening), **T2** (no real offline E2E), and **R6**
(mission resume, which waits for **D6** and is out of scope here).

---

## 0. Where older documents are now wrong

| Document | What it says | What is true now | Following the old one would cause |
|---|---|---|---|
| `apps/web/src/lib/queue.ts` (comment on `write`) | "The full fix is IndexedDB transactions" | This brief recommends Web Locks around the existing storage instead (section 1); IndexedDB stays the later option if storage size becomes the limit | A storage migration nobody needs yet, with a risk of losing saved events |
| Findings register R3 | "Residual window deferred" | Part A closes it | Leaving CR22 deferred after the fix ships |
| `docs/technical-guide.md` | The web app needs the network to open | Part C makes it reopen offline after one visit | Testers reporting "no internet, no app" as expected behaviour |

## 1. What we are building, in one paragraph

Three parts that ship separately, in this order. **A. Two tabs never lose each other's answers:** every write
to the progress store happens inside a cross-tab exclusive lock (the browser's Web Locks API,
`navigator.locks`), so the read-merge-write in `EventQueue` can no longer interleave between tabs. The data
stays in the same `localStorage` key, so no migration. **B. A new phone gets its progress back:** a new
read-only API endpoint returns one child's synced events for one pack, and the web app merges them into the
local queue as already synced, so the progress panel agrees with the parent's report. **C. The app reopens
offline:** a service worker caches the app shell and the packs the build offers, so a phone that opened the
app once can reopen it with no connection; plus the real offline E2E (T2). **Shape:** no database schema
change; one new API endpoint (B); no content-pack change; no change to the event format; a new web
dependency for C (an ADR first). Mission resume (R6) and the picture-PIN unlock (D5) are **not** in this brief.

## 2. Read these first

- `apps/web/src/lib/queue.ts`: `EventQueue`, `mergeQueues`, `safeStorage`, `browserStorage`. Part A changes `write`.
- `tests/features/web/progress-is-kept-and-synced.feature.test.ts`: the concurrency scenarios (R3, CR20) and
  the storage-failure scenarios (R1, CR21). Part A must keep every one green.
- `apps/web/src/lib/sync.ts` and `@dunialab/mastery`'s `SYNC_MAX_EVENTS`: the batch rule Part B mirrors.
- `apps/api/src/progress/progress.controller.ts` (`POST /v1/sync`, `GET /v1/profiles/:id/report`): Part B's
  endpoint copies their ownership check exactly. `Store.listEvents(profileId, packId)` already exists.
- `apps/web/vite.config.ts`: which packs and 3D files the build offers. Part C caches exactly those.
- `tests/e2e/web/tier-c-two-day-mastery.e2e.test.ts`: plays with the network cut (CR50). Part C extends it.

## 3. Rules you will otherwise break

1. **Test first** (CLAUDE.md §1): the failing feature test, then the failing unit test, then code, then E2E.
   Every test is a file. A failing test is fixed in the code.
2. **Progress is never lost silently** (R1): if the lock or the write fails, the queue keeps the events in
   memory and the "not saved on this phone" warning shows. A lock must never be a new way to lose data.
3. **An event's owner never changes** once it belongs to a child (shared-device rule); recovery (B) must not
   adopt, re-own or duplicate events. `eventId` is the identity.
4. **Every query is scoped by `packId`** and by the parent who owns the profile (CLAUDE.md §3, §4). A parent
   can never read another family's events; prove it with a positive control first.
5. **Child data rules** (CLAUDE.md §4): the endpoint returns learning events only; no new fields are collected.
6. **Offline-first:** nothing in a mission waits on the lock or on the network. Taking the lock must not
   block a child's answer from appearing on screen.
7. **Only approved packs are cached in production** (S1, CR2): the service worker caches what the build
   offers, nothing else; the draft override is a rehearsal setting, not a cache rule.
8. **Main is stable** (CLAUDE.md §5): the queue's existing behaviour and tests stay; no test is weakened to
   fit the new design.
9. **A new dependency (C) needs an ADR** and the first-load budget (`DELIVERY_BUDGET.initialJsGzipBytes`)
   still holds.

## 4. What to build, in order

**Part A: two tabs (ships alone; W4).**
1. Feature test (`progress-is-kept-and-synced.feature.test.ts`): two queues on one storage with a shared
   lock; tab two saves **inside** tab one's write window (between the re-read and the save, exactly CR22's
   window). Both answers survive. It must fail on today's code.
2. Unit tests (`apps/web/test/queue-durability.test.ts`): writes run inside the lock; a lock that is not
   available falls back to today's merge and still reports the residual risk; a lock failure keeps events in
   memory with `notSaved`.
3. Code: a small `LockManagerLike` port (`request(name, fn)`), the browser's `navigator.locks` in
   production, injected in tests. `EventQueue` keeps its synchronous reads and in-memory view; each change is
   applied to memory at once (the screen never waits) and persisted by a locked read-merge-write. Where the
   browser has no Web Locks, keep today's behaviour (documented as the residual).
4. E2E (`tests/e2e/web/two-tabs.e2e.test.ts`): two real tabs of one browser context play at the same time;
   after both finish, a fresh tab sees every answer from both.

**Part B: a new phone gets its progress back (ships alone; W5).**
5. Feature test (API): `GET /v1/profiles/:id/events?packId=` returns the child's events for that pack,
   oldest first, at most `SYNC_MAX_EVENTS` per page with a cursor; another parent gets 404 (positive control:
   the owner gets 200); a missing `packId` is 400; strict query schema.
6. Feature test (web): on a fresh queue, recovered events appear as synced, are not re-sent, and the
   progress panel agrees with the report; events already on the phone are not duplicated; unsynced local
   events are kept and still sent.
7. Unit tests, then code: the endpoint (copying the report endpoint's ownership check), `DuniaApi.events`,
   and `EventQueue.addSynced(packId, events)`, which inserts only unknown `eventId`s, marked synced.
8. E2E (`tests/e2e/web/new-phone.e2e.test.ts`): play and sync on context A; sign in on a fresh context B;
   the progress panel shows the same mastery; sync on B sends nothing new.

**Part C: reopening offline (needs an ADR first; W5).**
9. ADR: the service-worker approach (`vite-plugin-pwa`/Workbox, or a small hand-written worker), its cache
   versioning, update and storage-full behaviour, and its effect on the first-load budget.
10. Feature and unit tests for the cache list (exactly the offered packs and shipped 3D files, never
    previews or drafts in production), then the code.
11. E2E (T2): load once online; cut the network; **reload**; play a mission; reconnect; sync; the report
    shows the play. A second case: reopen with a newer build available updates without losing queued events.

## 5. Edge cases: every row is a required behaviour

| Case | Required behaviour | Test that proves it |
|---|---|---|
| Two tabs save in the same instant | Both events kept | Part A feature + E2E |
| Browser without Web Locks | Today's merge (residual window documented) and the app still works | Part A unit |
| The lock request itself fails | Events stay in memory; "not saved" shows | Part A unit |
| Storage full while holding the lock | Same as today (R1): in memory, warning shown | Existing R1 scenarios stay green |
| A tab is closed mid-write | The lock is released by the browser; the other tab continues | Part A E2E (close one tab) |
| Recovered event already on the phone | Not duplicated (same `eventId`) | Part B web feature |
| Phone has unsynced events when recovery runs | Kept, still sent at the next sync | Part B web feature |
| More than `SYNC_MAX_EVENTS` events on the server | Paged; all arrive | Part B API feature |
| Another family's child id | 404, nothing returned; owner gets 200 first | Part B API feature |
| Recovery while offline | Says it needs a connection; nothing changes | Part B web feature |
| Offline reload before the first full visit | Says the app has not been downloaded yet, honestly | Part C E2E |
| A new build while offline | Old version keeps working; update on reconnect; queue untouched | Part C E2E |
| Production build, draft pack present | Not cached | Part C feature |

## 6. Contracts touched

- **New API endpoint (B):** `GET /v1/profiles/:id/events?packId=<id>&after=<eventId>`; parent-authenticated;
  response `{ events: AttemptEvent[], next: string | null }`; strict query schema. Read only. Clients: web
  now, Unity later (W13). `docs/architecture/flows.md` gets the recovery sequence.
- **Web storage (A):** unchanged key and format (`dunialab.events.v1`); old data works as is.
- **Service worker (C):** a new cache, versioned by build; removable by unregistering. ADR and architecture
  diagram update.
- **No change** to the database schema, content packs, the event format or `POST /v1/sync`.

## 7. Definition of done

- [ ] For each part: feature test written first and seen failing; unit and E2E tests added
- [ ] Every new check broken on purpose and seen failing, then restored (`git diff` confirms)
- [ ] Positive controls on the endpoint's "another family is refused" test
- [ ] Database E2E run with `E2E_REQUIRE_DB=1`, not skipped
- [ ] `npm run build`, `npm run typecheck`, `npm test`, `npm run test:e2e` all pass
- [ ] Screens: "not saved", "recovering progress", "needs a connection" and "not downloaded yet" each look
      different, with a test each (CLAUDE.md §5)
- [ ] Findings register: R3, CR22, R5, P2, T2 statuses; ledger entry; technical guide; architecture (flows,
      change log); weekly plan
- [ ] Rollback: A falls back to today's behaviour without Web Locks; B is an extra endpoint the app can stop
      calling; C ships a "kill switch" worker that unregisters itself

## 8. Never do these

| Do not | Because |
|---|---|
| `git add -A` / `git add .` | It sweeps unrelated files into the commit; stage by name |
| Push, or create or switch branches without the founder | A human reviews and runs the code first |
| Weaken, skip or delete a failing test | It is the reason that bug has not come back |
| Migrate the stored events to a new format or store | Not needed for Part A; a migration is a new way to lose data |
| Make the child's answer wait for the lock or the network | Missions never wait (product rule) |
| Return events for a profile the caller does not own | One family's learning data is never another's |
| Cache draft packs or previews in a production build | Only approved content reaches children (S1) |
| Leave a server or browser running | A stale process imitates real bugs for the next person |

## 9. Git

```bash
git status --short
git add <file> <file>          # by name
git diff --cached --stat
git commit --no-gpg-sign -m "<message>"
```

## 10. Your summary must contain

- What changed, and decisions you made (especially any you disagreed with).
- Tests added, and "I broke each new check and watched it fail".
- Evidence from running it: two tabs, a fresh browser recovering progress, an offline reload.
- Three ways this could break, each handled or accepted with a reason.
- Anything in this brief that turned out wrong. Say so; do not quietly work around it.

## Questions for the founder's review

1. **Part A mechanism:** Web Locks around the existing storage (recommended: smallest change, no migration,
   supported by current Chrome on Android) or a move to IndexedDB now (more work and a migration; only
   needed if a phone's progress outgrows about 5 MB, roughly 25,000 answers)?
2. **Part B:** recover automatically when a parent selects a child on a phone with no progress for them, or
   only on a "Restore progress" button? (Recommended: automatically, with a visible "recovering" state.)
3. **Part C:** may it add `vite-plugin-pwa` (Workbox), subject to the ADR and the first-load budget?

## Outcome (22 November 2026)

Built and tested the same day (ledger entry of 22 November). What turned out different from this brief:
- **Part C does not use `vite-plugin-pwa`.** Its support for Vite 8 could not be confirmed, and a hand-written
  worker of about 60 lines gives exact control over what is cached (ADR-0011).
- **"Not downloaded yet" cannot be shown by the app.** Before the first online visit there is no app on the
  phone to show anything; the browser's offline page appears. The app instead says when it **is** ready offline.
- **The Node tests cannot reproduce two real threads.** They prove the protocol (every save inside the lock,
  the stored list read inside it); the two-tab E2E proves it in a real browser.
- **Precached files must be matched ignoring `Vary`.** Module scripts are requested in CORS mode and servers
  answer `Vary: Origin`; found by the offline E2E, not by the unit test's stand-in cache.

