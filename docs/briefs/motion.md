# Brief: motion that teaches

**Test it by hand:** [04-motion](../manual-tests/04-motion.md).
**For:** an engineer or agent building the web app (Tier C).
**Status:** **approved by the founder, 25 December 2026**; built the same day (ledger).
**Demo:** open [`motion-demo.html`](motion-demo.html) in a browser. It shows the feel, not the final code.
**Branch:** `feat/3d-explorer`, already checked out. Do not create another, do not push.

## 0. Where older documents are now wrong

None. The 3D view already respects "reduce motion"; this brief brings the same rule to the rest of the app.

## 1. What we are building, in one paragraph

Today nothing in the 2D app moves. We add three things: every touch responds, the map moves to show the
answer, and mastering a skill is the biggest moment in the app. **Every movement either teaches or rewards.**
No API, database, content-pack or event change. No new dependency: CSS and the browser's own animation API.

## 2. Read these first

- `apps/web/src/components/KenyaMap.tsx` (the map), `MissionPlayer.tsx` (answers), `ProgressPanel.tsx` (skills).
- `apps/web/src/App.tsx`: `reveal`, `play`, and where events are saved and recovered.
- `apps/web/src/three/load.ts`: how the river file is found through the manifest and validated.
- `computeSkillStates` in `packages/mastery`: the only source of "mastered".

## 3. Rules you will otherwise break

1. **Never wait for a movement.** Answers are saved, and the next question can be answered, at once. No logic
   hangs on an animation finishing.
2. **Reduce motion means no movement, not less information.** Every end state (tick, highlight, whole river,
   full badge) appears immediately.
3. **Wrong answers are gentle.** No shaking screen, no red, no buzzer. The place wobbles slightly, then the map
   shows the right one.
4. **Never give away the next answer.** A new question on the map starts with the whole map in view.
5. **Mastery is celebrated once, when it is earned.** Never on reload, sign-in, recovery or changing child.
6. **Nothing loops while a child is reading**, and nothing flashes.
7. **No place names in code.** The glide uses the feature's anchor; the river uses `kind: "river"`.
8. **Only move and fade** (`transform`, `opacity`), plus the drawn line of the river, tick and badge.

## 4. What to build, in order

Feature test first, then unit, then code, then E2E. Each step can ship on its own.

1. **Motion settings** in `styles.css`: three speeds (140, 260, 700 ms) and three curves, as in the demo, with
   one `prefers-reduced-motion` block that switches movement off.
2. **Touch:** buttons press down; the feedback banner arrives softly and its tick draws itself; a tapped place
   pulses; a right one hops, a wrong one wobbles.
3. **The map glides** to the place just revealed, then returns by itself after about 2.5 seconds, or at once
   when the child taps or a new map question starts. The target position is a pure function in
   `apps/web/src/lib/map-camera.ts`, clamped so the map never shows an empty edge.
4. **The river draws itself** from source to sea when it is revealed or tapped. It uses the real traced line
   from the generated river file, **written into the app by the build** (changed while building, see Outcome).
   If that file is missing or invalid, it uses the simple line in the pack.
5. **The mastery moment:** a badge per skill in "My progress". `newlyMastered(before, after)` in
   `apps/web/src/lib/mastery-moment.ts` compares skill states around the answers just given. The finished
   screen shows the badge filling, with the skill's name. A finished mission without mastery stays modest.

## 5. Edge cases: every row is a required behaviour

| Case | Required behaviour | Test that proves it |
|---|---|---|
| Phone set to reduce motion | Same end states, nothing running | E2E: no running animations, same text and marks |
| Child answers quickly, mid-glide | The answer counts; the map goes home | E2E |
| Next question is also on the map | Whole map in view before the child must look for it | E2E |
| Place at the edge of the map | Glide is clamped, no empty edge | Unit, `map-camera` |
| Offline | The real line is part of the app; nothing is fetched | E2E, no requests while playing |
| River file missing or invalid at build | The pack's simple line draws | Unit |
| The next answer is the place just found | The map does not move in on it | Feature, E2E |
| Two skills mastered together | Both badges, one celebration | Unit, component |
| Recovery on a new phone brings mastered skills | Badges already full, no celebration | Feature |
| Changing child during a celebration | It ends; the other child sees only their own badges | E2E |
| Exit during any movement | Clean stop, no late state change | E2E |
| Screen reader or keyboard | Movement is hidden from it; the words carry the news | E2E, by role |

## 6. Contracts touched

None. The river file is read as it is, through its existing schema.

## 7. Definition of done

- [ ] Feature, unit and E2E tests written first and seen failing; each new check sabotaged, then restored
- [ ] First page load stays inside `DELIVERY_BUDGET.initialJsGzipBytes`
- [ ] `npm run build`, `typecheck`, `test`, `test:e2e` pass
- [ ] **Smooth on a real budget Android phone.** Only a person can check this. Until then: "not proven".
- [ ] Technical guide, flows, change log, ledger and walkthrough updated; new Kiswahili text flagged for review
- [ ] Rollback: revert the commit; no data is affected

## 8. Not in this brief

Sound, 3D clouds and water, the Tana journey (after the pilot), points, streaks or leaderboards.

## 9. Git

Stage by name, check `git diff --cached --stat`, commit with `--no-gpg-sign`, do not push.

## 10. Your summary must contain

What changed, the tests and sabotage results, the measured first-load size, and anything here that was wrong.

## Outcome (25 December 2026)

Built. Two things here were wrong or missing: fetching the river file would have broken "playing makes no request",
so the build includes the line instead; and rule 4 also had to cover choice questions whose answer is the place
just found. Not proven: smoothness on a real budget Android phone.
