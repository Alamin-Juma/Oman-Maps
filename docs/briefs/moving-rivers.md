# Brief: rivers that move, with the sound of water

**Test it by hand:** [23-moving-rivers](../manual-tests/23-moving-rivers.md).
**Status:** built 2 January 2027. The founder asked for moving 3D rivers with sound, "in a way one can mute". This is Phase 3 ("Show river") of [3d-explorer](3d-explorer.md).
**Branch:** `feat/3d-explorer`.

## 0. Where older documents are now wrong

| Document | What it says | What is true now |
|---|---|---|
| `3d-explorer.md`, Phase 3 | A separate **Show river** button | Opening a river in 3D starts the journey; **Follow the river** plays it again |
| `motion.md` | Sound comes after the pilot | Water sound exists in the 3D view only. Missions still make no sound of their own |

## 1. What we are building, in one paragraph

Opening a river in 3D follows its water from the source to the mouth, with the camera behind it. Arrows on the water show which way
it flows. The phone makes the sound of a stream, then a wide river, then waves. One button switches the sound off, and it stays off.
No schema, API or asset change, and nothing new to download.

## 2. Read these first

`apps/web/src/three/river-journey.ts` (path and camera), `water-sound.ts` (mix, setting, sound), `plan.ts` (`journey`, `sound`, `distanceFor`), `Viewer3D.tsx`.

## 3. Rules you will otherwise break

1. No place names in `apps/web/src/three/`. What moves and what is heard come from the kind of place and the asset manifest.
2. No lengths or heights from the terrain on screen: numbers shown to children are the pack's approved facts.
3. Sound is never needed to learn anything. It makes way for a recorded voice, and stops when the page is hidden or closed.
4. The sound setting is about the phone, not about a child, and is never sent.
5. Lessons never depend on 3D.

## 5. Edge cases: every row is a required behaviour

| Case | Required behaviour | Test that proves it |
|---|---|---|
| Movement switched off on the phone | The whole river at once, still; the arrows stay, no journey | feature and E2E `rivers-that-move` |
| Sound switched off | Silent at the loudspeaker, also the next time | E2E `rivers-that-move` (measured) |
| A recorded voice reads | The water goes silent, then returns | E2E `narration` |
| The phone cannot save | The river opens; the setting lasts for this visit | feature |
| A phone without sound support | No error; the river still moves | not tested |
| A river that ends in a lake | The words say "lake", with quieter waves | unit `river-journey` |
| A phone held upright | The whole river fits | feature |
| Low land at the coast | Never hidden by the sea | E2E `rivers-that-move` |
| A mountain, a city, the whole country | No sound button | feature |

## 7. Not built

Stops with questions came the same day: [map-games](map-games.md). Not built: a storyteller (Journey of the Tana, W13-W15). Frame rate on a cheap phone has not been measured.
