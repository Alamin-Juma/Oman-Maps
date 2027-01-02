# Brief: four more ways to learn from the map

**Test it by hand:** [24-map-games](../manual-tests/24-map-games.md), and steps 10-13 of [23-moving-rivers](../manual-tests/23-moving-rivers.md).
**Status:** built 2 January 2027. The founder asked for four more features "on the same", after the map of counties. All words are drafts until a teacher approves them.
**Branch:** `feat/3d-explorer`.

## 0. Where older documents are now wrong

| Document | What it says | What is true now |
|---|---|---|
| `moving-rivers.md` §7 | Stops with questions are not built | Built. A storyteller, and ending in the child's own explanation, are still not |
| `region-atlas.md` | One game, "find it" | Three games: find it, clues, travel |

## 1. What we are building, in one paragraph

**Colour the map:** the map is shaded by people, land, or people for each square km, with the three most and the three least; and a
region's page can be compared with another's. **Clues:** the child reads two facts and taps the region they are about; a wrong tap
brings one more. **Travel:** the child goes from one region to another through its neighbours, and sees the shortest way at the end.
**River questions:** the water stops at a few places and waits until the child has answered. No database, API or event change.

## 2. Read these first

`packages/mission/src/region-trip.ts` (travel), `packages/content/src/atlas.ts` (`allFigures`, `figureValue`, `cluesOf`),
`apps/web/src/lib/atlas-layout.ts` (`fiveSteps`), `components/{RegionAtlas,RegionPage}.tsx`, `three/StopQuestion.tsx`.

## 3. Rules you will otherwise break

1. No code names a place, or the word "county". Questions, clues and ratios are content.
2. All four are practice: no learning event, no skill moved, nothing in a report, no points or streaks.
3. A clue never says the name of the region or its town. The validator refuses a region with fewer than two clues.
4. The clue game does not change "You can find N of 47": not knowing a fact is not the same as not knowing where a place is.
5. Worked-out numbers come from the sourced figures and are never typed.
6. Opening a river still plays the whole journey. The questions start only when the child asks for them.

## 5. Edge cases: every row is a required behaviour

| Case | Required behaviour | Test that proves it |
|---|---|---|
| Two regions with the same number | The same shade | unit `atlas-layout` |
| Clues push the map down on a small phone | The place being shown is brought onto the screen | E2E `region-atlas` |
| The child taps a region that is not next door | Says the two do not touch; the traveller stays | E2E `region-atlas` |
| The child taps a place already on the way | Goes back to it | feature `travel-the-map` |
| An island, or a map where nothing touches | Never chosen for a trip; no travel button | unit `region-trip` (the choice) |
| The child goes the long way | Arrives, and sees the shortest way | feature `travel-the-map` |
| A wrong answer on the river | "Not quite", the right answer marked, and why | E2E `rivers-that-move` |
| Movement switched off on the phone | The same questions, one after the other, and the river stays still | E2E `rivers-that-move` |
| A stop that is not on the river, or has no right answer | Refused by `npm run validate:content` or the feature test | feature `river-questions` |

## 6. Contracts touched

Atlas: optional `ratios`, and `clue` on a topic. Pack: optional `stops` on a feature with a path. Both are additions; older files stay valid.

## 7. Not built

Reading the questions aloud, the child's own explanation at the end of the river, and remembering results of these games.

## 8. For the teacher

Check the four river questions and every line marked "(clue)" on the review sheets (`npm run review:sheet`). Is a clue true of only one county?
