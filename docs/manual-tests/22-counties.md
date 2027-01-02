# The map of counties: how to test it by hand

**What this proves:** a child can tap any of the 47 counties, read a whole page about it, and play "find it", also on a small phone.
**Takes:** about 12 minutes. **Checked against the running app:** 2 January 2027, in a browser at phone size. Zooming with two fingers on a real phone was not tried.

## Start

Open PowerShell:

```powershell
cd C:\dev\personal\Oman-Maps
npm run dev
```

If `npm run dev` was already running before this version, stop it with Ctrl+C and start it again.
Open http://localhost:5173 in a **new private window**. You do not need to sign in.

## Steps

| # | Do this | You should see | OK? |
|---|---|---|---|
| 1 | Press **Counties** at the top | A coloured map, "You can find 0 of 47", and a note that a teacher has not approved the words. The lessons on the right make way for "Choose a county" | ☐ |
| 2 | Tap **Turkana** | It turns green with its town, Lodwar. On the right (on a phone: under the map) is its page: 926,976 people, 68,232.9 square km, "Place 2 of 47", 14 people for each square km, then the land, weather, farming and work, animals, places and stories, a question to talk about, and its neighbours | ☐ |
| 3 | Press the neighbour **Marsabit** | The map and the page move to Marsabit, and the page starts at the top | ☐ |
| 4 | Press **Kiswahili**, then **English** | The same county in the other language, and back | ☐ |
| 5 | Choose **The whole map** in the list. Press **+** three times, then drag the map | It goes closer, more names appear, and dragging does not choose a county | ☐ |
| 6 | Choose **Vihiga** in the list | The map moves to this small county | ☐ |
| 7 | Press **Play: find it** | "Question 1 of 10", a county to find, and no names on the map. The county pages are gone until the game ends | ☐ |
| 8 | Tap a wrong county | Its name, and which way to look, such as "Look further to the north" | ☐ |
| 9 | Tap a wrong county again | The right one is shown. Nothing happens until you tap it | ☐ |
| 10 | Tap it, press **Next**, and finish the ten | How many you found at the first tap, and the ones that come back next time | ☐ |
| 11 | Reload the page and press **Counties** | The same number of counties found | ☐ |
| 12 | Press **Back to map** and look at **My progress** | The lessons are back, and nothing in them has changed: this game is practice | ☐ |

## Must not happen

- A name or a colour that gives the answer away during the game.
- A question about where the child lives, or a request for the phone's location.
- The number of counties found in a parent's or teacher's report.

## Known, not a bug

- The words are drafts. `npm run review:sheet` writes the teacher's sheet: `C:\dev\personal\Oman-Maps\review-packs\kenya-counties-0.3.0.html`.
- The numbers of people and the sizes are from the 2019 census of the Kenya National Bureau of Statistics. Sizes count land, not lakes.
- Colouring the map, clues and travel have their own guide: [24](24-map-games.md).
- Only Lake Turkana, Lake Victoria and the River Tana are drawn: they are the ones our lessons already have.

Something different? Note the step number, what you saw, and take a screenshot ([how to report](README.md#what-to-report)).
