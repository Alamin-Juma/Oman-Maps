# Brief: spaced review in the child's flow

**Test it by hand:** [03-quick-review](../manual-tests/03-quick-review.md).
**For:** an agent or engineer building in this repo.
**Status:** **approved by the founder, 25 December 2026**, with the recommended answers to all three questions;
built the same day (ledger).
**Branch:** `feat/3d-explorer`, already checked out. Do not create another, do not push.

Weekly plan: W7, first bullet (queue item 8). Findings register: **P1**, "spaced review is built but children
never receive it". No founder decision (D1-D14) blocks it.

---

## 0. Where older documents are now wrong

| Document | What it says | What is true now | Following the old one would cause |
|---|---|---|---|
| Findings register P1 | "Wire review into the mission list (due items first)" | A review is its own short session above the mission list, not a reordered list (section 1) | Replaying a whole 4-task mission to review one skill |

## 1. What we are building, in one paragraph

When a child has skills due for review, the app shows a **"Quick review"** card above the missions: "3 things
to remember today". Tapping it plays one short session: **one question per due skill, at most five**, mixing
sub-strands, taken from tasks the child has already met in the pack. Answers are saved like mission answers,
marked `context: "review"`, so the existing mastery rules schedule the next review. Missions stay available:
review is offered first, never forced. **Shape:** no database, API, event-format or content-pack change. The
only package change is that `@dunialab/mission` can play a chosen list of tasks as well as a whole mission.

## 2. Read these first

- `packages/mastery/src/review.ts`: `buildReviewQueue(states, today, topics, limit = 5)`. Decides **what** is due.
- `packages/mastery/src/engine.ts`, `apply`: a correct review moves a skill up one box (once a day), a wrong
  one sends it to box 0; the next review is 1, 3, 7, 14 or 30 days later.
- `packages/mission/src/session.ts`: `context` already exists; tasks come from `pack.missions` today.
- `apps/web/src/components/MissionPlayer.tsx` and `App.tsx`: the player to reuse, and where the card goes.
- `tests/e2e/web/tier-c-two-day-mastery.e2e.test.ts`: how to move the clock between days.

## 3. Rules you will otherwise break

1. **Test first** (CLAUDE.md §1): feature test red, unit test red, code, E2E. Every test is a file.
2. **The mastery rules do not change here.** If one must, change `packages/mastery/fixtures/conformance.json`
   first, then TypeScript and C# together (see question 1).
3. **Never name a pack, skill or grade in code.** Topics come from each skill's `subStrandId`.
4. **"Today" is the child's local day** (`localDay`, UTC+3), not UTC: at 1 a.m. in Nairobi it is already today.
5. **Works fully offline** and never waits on the network, like a mission.
6. **Reviews belong to one child.** Use the same player key and late-result guard as missions (CR24).
7. **Honest wording.** A review is practice. No scores, no "you are behind", no counts of missed days.

## 4. What to build, in order

1. **Choosing the questions (pure, `packages/mission`).** `reviewTasks(pack, items, events)`: for each due
   skill, one task, chosen in this order:
   - the skill's explanation task, if the child has never had an explanation accepted for it (mastery needs one);
   - otherwise the task answered longest ago, so the question changes from review to review.
   Ties break by pack order. The same input always gives the same questions.
2. **Playing them.** `createReviewSession({ pack, tasks, profileId })`: the existing session over that list,
   with `context: "review"`. Same one hint, follow-up and time limit as a mission.
3. **The card and the session (web).** The card appears only when something is due. The end screen says what
   was practised and when to come back ("Next review: Thursday").
4. **E2E.** Day 1: play a mission. Day 2 (clock moved): the card appears; play it; the card goes away; the
   saved events carry `context: "review"`. Then the same again with the network cut.

## 5. Edge cases: every row is a required behaviour

| Case | Required behaviour | Test that proves it |
|---|---|---|
| Nothing due, or a brand-new child | No card at all | Feature |
| More than five skills due | The five most overdue, sub-strands mixed; the rest next time | Feature |
| Only one skill due | A one-question session | Unit |
| Due skill no longer in the pack (content updated) | Skipped; never a crash or an empty question | Unit |
| Child leaves part-way | Answers given are kept; the remaining skills are still due | Feature |
| A mission practised a due skill earlier today | No longer due today (existing rule: any activity reschedules it) | Feature |
| Locate question | Played on the 2D map, as in a mission; closes the 3D view if open | E2E |
| Child switched during a review | The review closes; nothing is saved to the other child | Feature |
| Progress recovered on a new phone | Reviews due on the old phone are due on the new one | Feature |
| Midnight passes during a review | Each answer counts for the day it was given | Unit |

## 6. Contracts touched

- `@dunialab/mission`: new `createReviewSession` and `reviewTasks`; `createMissionSession` is unchanged.
- Events: `context: "review"` is already accepted by the web queue, the API and C#. Nothing to migrate.
- Unity (W15 with option A) must build the same review from the same inputs. `reviewTasks` therefore gets a
  shared JSON fixture now, so the C# version has a specification to meet.

## 7. Definition of done

- [ ] Feature, unit and E2E tests written first and seen failing; each new check sabotaged and restored
- [ ] A shared fixture for question choice
- [ ] `npm run build`, `typecheck`, `npm test`, and E2E with `E2E_REQUIRE_DB=1` all pass
- [ ] First-load budget still holds (`DELIVERY_BUDGET.initialJsGzipBytes`)
- [ ] English and Kiswahili text; Kiswahili marked for the language reviewer
- [ ] P1 closed; ledger; technical guide; `flows.md`; walkthrough step added; weekly plan W7
- [ ] Rollback: remove the card. Review events already saved stay valid

## 8. Never do these

| Do not | Because |
|---|---|
| Block missions until the review is done | Review is offered; forcing it punishes the child for returning |
| Invent new questions | Only teacher-reviewed tasks reach children |
| Store a "due" flag | What is due is always worked out from the events |
| `git add -A`, push, or switch branches | CLAUDE.md §5 |

## Questions for the founder's review

1. **When a child explains wrongly in a review but gets the easier follow-up question right**, today's rule
   counts that as a successful review and waits 3 days. Should it come back tomorrow instead?
   *Recommended: tomorrow, because the child did not manage the explanation. This changes a mastery rule, so it
   starts with the shared fixture, then both languages.*
2. **At most five questions, one per skill.** Right length for Grade 5? *Recommended: yes; the pack has six skills.*
3. **Should the review card come first, above the missions?** *Recommended: yes, but skippable.*

## Outcome (25 December 2026)

Built as written. Question 1 changed a mastery rule, in the shared fixture first, then TypeScript and C#: in a
review, the follow-up after a wrong explanation no longer moves the skill up, so it returns the next day.
Still open: the language reviewer checks the new Kiswahili text, and the C# question choice comes with the
Unity learner app (`packages/mission/fixtures/review-choice.json` is its specification).
