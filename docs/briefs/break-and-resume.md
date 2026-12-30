# Brief: a gentle break, and carrying on from the same question

**Test it by hand:** [05-breaks-and-carrying-on](../manual-tests/05-breaks-and-carrying-on.md).
**For:** an agent or engineer building in this repo.
**Status:** **approved by the founder, 25 December 2026**, with both recommended answers.
**Branch:** `feat/3d-explorer`, already checked out. Do not create another, do not push.

Weekly plan: W7 (session/break behaviour) and the resume part of W5. Findings register: **R6**, decision **D6**.

## Questions for the founder

| | Question | Recommendation |
|---|---|---|
| 1 | A child stops in the middle of a mission. When may they carry on from the same question? (This is D6) | **Any day, as long as that mission's content has not changed.** "Start again" is always offered too |
| 2 | At the break, may the child keep playing? | **Yes, never locked out.** The app suggests a break again after 10 more minutes |

## 0. Where older documents are now wrong

| Document | What it says | What becomes true | Following the old one would cause |
|---|---|---|---|
| Product definition, Wellbeing | "Sessions **capped** at about 20 minutes" | A break is **suggested** at about 20 minutes. Change this line in the same change, if question 2 is approved | A lock-out in the middle of a mission |

## 1. What we are building, in one paragraph

After about 20 minutes of real play, the app lets the child finish the question they are on, then suggests a
break: "You have worked hard. Time for a rest!" They can **take a break** or **keep playing**. If a mission is
unfinished, for a break, a closed app or a flat battery, the missions list later offers **"Carry on: question 3
of 4"**. **Shape:** two small records on the phone. No database, API, event-format or content-pack change.

## 2. Read these first

- `packages/mission/src/session.ts`: position, phase and hint live only in memory today.
- `apps/web/src/App.tsx` and `components/MissionPlayer.tsx`: where a mission starts, ends and changes child.
- `apps/web/src/lib/queue.ts`: the saved answers, the one source of truth for what was answered.
- `packages/content/src/review-sheet.ts`, `canonical`: comparing content without depending on key order.

## 3. Rules you will otherwise break

1. **The saved answers decide the position.** The bookmark holds which mission, which child, which answers were
   given this time, a code for that mission's content and any hint being shown. The question number is worked out
   from those of them that were really saved, so a crash can neither repeat an answer nor skip a question.
2. **Never interrupt a question**, a hint or its follow-up. The break comes between questions, and not when only one
   question is left: finishing feels better.
3. **Count play, not the clock.** Time counts only while the page is visible and was touched in the last 2 minutes.
4. **Play time stays on the phone.** It is never synced, reported or shown to a parent (reports show learning, not
   time spent), and only today's is kept.
5. **Never a punishment.** No countdown, no lock, no "you have played too long".
6. **Bookmark and play time belong to one child.** A brother or sister never sees or inherits them.
7. **Logic is pure** and specified by shared fixtures, so the Unity app follows the same rules.

## 4. What to build, in order

Feature test first, then unit, then code, then E2E. Steps 1-2 can ship without 3-4.

1. **Resume (pure, `packages/mission`).** `resumeAt(mission, bookmark, events)` gives the question, phase and hint, or
   nothing when the mission changed or was finished. `createMissionSession` accepts that position. Fixture first.
2. **Resume (web).** Save the bookmark when a mission starts and when a hint is shown; remove it when the mission is
   finished. The list shows "Carry on" and "Start again".
3. **Play time (pure, `packages/mission`).** A small counter: active time in, "suggest a break" out. A rest of 10
   minutes or more starts it again from zero.
4. **The break screen (web)**, between questions, on the finished screen or in the missions list. English and
   Kiswahili, readable by a screen reader, no movement under "reduce motion".

## 5. Edge cases: every row is a required behaviour

| Case | Required behaviour | Test that proves it |
|---|---|---|
| Closed in the middle, reopened offline | Carries on from the same question | E2E, offline |
| Stopped after a wrong explanation, before the follow-up | Resumes at the follow-up; the wrong answer is not saved twice | Feature, E2E |
| Stopped while a hint is shown | The same hint again; never a second one | Feature |
| Crash after an answer was saved | That question is not asked again | Unit |
| Mission content changed since | "Carry on" is not offered; answers already given still count | Feature |
| Child or sign-in changes | Only that child's bookmark and play time | E2E |
| Several unfinished missions | Each can be carried on | Unit |
| Phone storage full or blocked | Playing works; the app never offers a place it did not save | Unit |
| Phone left open on the table | Idle time does not count | Unit |
| Phone clock moved back or forward | No false break, no negative time | Unit |
| Two tabs open | Time is not counted twice | Unit |
| "Keep playing" | Play goes on at once; suggested again after 10 minutes | E2E |
| Break due in the middle of a question | Waits until it is answered | E2E |

## 6. Contracts touched

None that leave the phone. New local records: the bookmark and today's play time. Without them the app behaves as today.

## 7. Definition of done

- [ ] Feature, unit and E2E tests written first and seen failing; each new check sabotaged, then restored
- [ ] First page load stays inside `DELIVERY_BUDGET.initialJsGzipBytes`
- [ ] `npm run build`, `typecheck`, `test`, `test:e2e` (with `E2E_REQUIRE_DB=1`) pass
- [ ] Product definition (Wellbeing), technical guide, flows, change log, register (R6, D6), ledger and walkthrough
      updated; new Kiswahili text flagged for the language reviewer
- [ ] Rollback: revert the commit; leftover records are ignored

## 8. Not in this brief

Parent controls for the time limit, daily limits, carrying on from another phone, resuming a quick review (it is
short, and what is left simply stays due).

## 9. Git

Stage by name, check `git diff --cached --stat`, commit with `--no-gpg-sign`, do not push.

## 10. Your summary must contain

What changed, the tests and sabotage results, and anything here that turned out wrong.

## Outcome (25 December 2026)

Built. One change while building: the bookmark first held a start time, which a wrong phone clock would have broken; it
now lists the answers given this time. Known limit: a place kept as a guest is not carried over when a parent links a
child (the answers are).
