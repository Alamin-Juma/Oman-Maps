# Colour the map, clues and travel: how to test it by hand

**What this proves:** a child can compare counties by their numbers, guess a county from facts, and travel across the country through its neighbours.
**Takes:** about 12 minutes. **Checked against the running app:** 2 January 2027, in a browser at phone and laptop size. No real phone was tried.

## Start

Open PowerShell:

```powershell
cd C:\dev\personal\Oman-Maps
npm run dev
```

If `npm run dev` was already running before this version, stop it with Ctrl+C and start it again.
Open http://localhost:5173 in a **new private window** and press **Counties**. You do not need to sign in.

## Steps

| # | Do this | You should see | OK? |
|---|---|---|---|
| 1 | Under **Colour the map by**, choose **People for each square km** | Dark counties in the west and around Nairobi, pale ones in the north. Five colours with their numbers above the map | ☐ |
| 2 | Look at the right (on a phone: under the map) | The most: Nairobi, Mombasa, Vihiga. The least: Marsabit, Tana River, Isiolo | ☐ |
| 3 | Choose **Land** | Now the large northern counties are dark | ☐ |
| 4 | Choose **Turkana** in the list, then under **Compare with** choose **Nairobi** | Two bars for each number: Turkana green, Nairobi orange. Turkana has far more land, Nairobi far more people | ☐ |
| 5 | Under **Colour the map by**, choose **Counties** | The usual colours are back | ☐ |
| 6 | Press **Play: clues** | "Which county is this?", two facts, and no names on the map | ☐ |
| 7 | Tap a wrong county | Its name, which way to look, and a third fact | ☐ |
| 8 | Tap a wrong county again | The right one is shown, with its name | ☐ |
| 9 | Tap it, press **Next**, and finish the five | How many you found at the first tap. Press **Explore the map**: "You can find ..." has not changed | ☐ |
| 10 | Press **Play: travel** | "Travel to" a county in orange. You are in the dark green one | ☐ |
| 11 | Tap a county far away from you | "... does not touch ..." and you stay where you are | ☐ |
| 12 | Tap a neighbour | The map comes closer, a dotted line follows you, and **Your trip** tells something about the place | ☐ |
| 13 | Tap the county you came from | You are back there, and the line is gone | ☐ |
| 14 | Go on until you arrive. **The whole map** shows everything again | "You reached ...!", how many borders you crossed, and the shortest way if yours was longer | ☐ |
| 15 | Press **Kiswahili** | The same in Kiswahili | ☐ |

## Must not happen

- A clue that says the name of the county or its town.
- Anything from these games in **My progress** or in a report.

## Known, not a bug

- The facts are drafts. `npm run review:sheet` writes the teacher's sheet: `C:\dev\personal\Oman-Maps\review-packs\kenya-counties-0.3.0.html`. Clues are marked "(clue)".
- People for each square km is worked out from the 2019 census: people divided by land.

Something different? Note the step number, what you saw, and take a screenshot ([how to report](README.md#what-to-report)).
