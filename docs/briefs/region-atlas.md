# Brief: tap a county and learn (the region atlas)

**For:** the engineer or agent who builds it.
**Status:** built 2 January 2027. The founder asked for "all counties, maps, tap and learn". The words are drafts until a teacher approves them.
**Branch:** `feat/3d-explorer`.

## 0. Where older documents are now wrong

| Document | What it says | What is true now | Following the old one would cause |
|---|---|---|---|
| `docs/product/weekly-delivery-plan.md`, later work | Counties come after the pilot | The map of all counties is built; **choosing a child's own county is still not** | Building it twice, or storing where a child lives without the impact assessment |

## 1. What we are building, in one paragraph

A second map: every county of the country, each one tappable. A tap shows its number, its county town, what it is known for and
its neighbours. **Find it** is a short game: ten counties to find, two tries each, and a wrong tap answers with a compass
direction ("Look further to the north-east"). The word "county" is content: another country brings its own atlas with its own word.
Shape: **a new content file format** (`RegionAtlas`) and a generated outline file. No database, API or event change.

## 2. Read these first

- `packages/content/src/atlas.ts`: the format and its rules. `packages/content/atlases/`: the content.
- `packages/mission/src/find-it.ts`: the game. `apps/web/src/components/RegionAtlas.tsx`: the screen.
- `scripts/region-shapes.mjs`: makes the outlines from the open boundary file the atlas names.

## 3. Rules you will otherwise break

1. No code names a county, a town or a country. Not even the word "county".
2. **The game is practice, never assessment.** It writes no learning event, moves no skill and is not in any report: counties are
   Grade 4 work in Kenya, and this pack is Grade 5.
3. What a child can find stays on the phone, per child, and is removed with the child.
4. Never ask for or store the child's own county. That needs the impact assessment first.
5. Draft atlases follow the same gate as draft packs: never in a real production build.
6. The outlines are a separate download from the first page (data budget), but are saved for offline use with the app.
7. Shared borders must be simplified together, or the map shows gaps between neighbours.

## 4. What to build, in order

1. Format, validator, `npm run validate:content`. 2. Outlines. 3. The 47 entries. 4. The game rules. 5. The screen.
6. The teacher's review sheet. Each with its feature test first.

## 5. Edge cases: every row is a required behaviour

| Case | Required behaviour | Test that proves it |
|---|---|---|
| A county is too small to tap on a phone | The map zooms (buttons, two fingers) and drags; zooming keeps names the same size | `region-atlas.e2e` |
| Wrong tap | Says which one was tapped and which way to look; the second wrong tap shows it, and the child taps it to go on | `find-it.feature` |
| Same wrong county tapped twice | Counts as two tries: the child has chosen twice | `find-it.feature` |
| Everything already found | The round is still ten, oldest first | `find-it.feature` |
| Shared phone | Each child has their own count; a guest's count moves to the child the guest turns out to be | `region-record` unit, `region-atlas.e2e` |
| Storage full or blocked | The game still works; the count is for this visit only and the screen says so | `region-record` unit |
| No connection | Opens, once the app is ready offline | `region-atlas.e2e` |
| Reduced motion | The map jumps instead of gliding | `region-atlas.e2e` |
| Atlas is a draft | Labelled as a draft; left out of a real production build, with its button | `region-atlas.feature` |
| No atlas for the pack's country | No button | `region-atlas.feature` |

## 6. Contracts touched

New: `packages/content/atlases/<id>.json` and `packages/content/atlases/shapes/<id>.json`, read by the web app only. Packs, events and
the API are unchanged. Outlines: geoBoundaries gbOpen (source RCMRD), marked Public Domain by the publisher.

### Added 2 January 2027: a page about each region

The founder asked for "so detailed per county and everything one can learn from them", in place of the lessons on the right.

- The atlas lists **figures** (each with its source) and **topics**; every region must have all of them, or `npm run validate:content` refuses it.
- A region's place ("2 of 47") is counted from the figures, never typed.
- The page is hidden during the game, because it would give answers away.
- Figures: 2019 census, Volume I, table 2.4. Each size was checked against the population density printed beside it, and the totals against the table's.
- **The sentences are drafts from general knowledge, not from a cited source.** A teacher must check every one.

Later the same day: colours by number, comparing, clues and travel ([map-games](map-games.md)).

## 7. Definition of done

Manual guide: [22-counties.md](../manual-tests/22-counties.md). Tests: `tests/features/content/region-atlas`,
`tests/features/mission/find-it`, `tests/e2e/web/region-atlas`. Rollback: delete the atlas file; the button goes with it.

## 8. For the teacher

Check every fact and both languages (`npm run review:sheet` makes the sheet). The county towns that people disagree about are
Laikipia, Kirinyaga, Taita Taveta and Vihiga. Look closely at sentences about peoples and their history
(Murang'a, Nandi, Siaya, Nyamira, Narok), and at facts that change, such as the two northern white rhinos. Check also how the northern border is drawn (the Ilemi area).
