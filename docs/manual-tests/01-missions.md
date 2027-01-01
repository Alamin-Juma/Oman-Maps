# Missions and explanations: how to test it by hand

**What this proves:** a child can play a mission, is helped when stuck, and is never left at a dead end.
**Takes:** about 10 minutes. **Checked against the running app:** 30 December 2026.

## Start

In a terminal in the project folder:

```powershell
npm run dev
```

Wait for `DuniaLab API on :3000`, then open http://localhost:5173 in a **new private window**. Docker Desktop must be open.

## Steps

### A good run

| # | Do this | You should see | OK? |
|---|---|---|---|
| 1 | Look at the right side of the page | A **Missions** list in two groups (1.1 and 1.3) with six missions, and a yellow "Draft content" banner at the top | ☐ |
| 2 | Press **The map is broken!** | "1 / 4" and the question "Which part of a map tells you what the map is about?" | ☐ |
| 3 | Press **The title** | A green message that starts "The title tells you what the map shows", and the counter says 2 / 4 | ☐ |
| 4 | Press any answer except **In the key** | A kind message that explains the key. No "wrong!", and the mission moves on | ☐ |
| 5 | Press **The compass** | 4 / 4, and a sentence with gaps and word tiles to fill them (more in [guide 14](14-sentence-builder.md)) | ☐ |
| 6 | Press **I will write it myself**, type `Without a key I cannot tell what the symbols mean and without a scale I cannot work out the distance` and press **Check my answer** | "Great explanation!" and "Mission complete! 🎉" | ☐ |
| 7 | Press **Back to missions** and look at **My progress** | "Knows the parts of a map and what they are for" now says **Practising** | ☐ |

### A child who is stuck

| # | Do this | You should see | OK? |
|---|---|---|---|
| 8 | Start **The map is broken!** again and answer the first three questions | The sentence with gaps. The answers may be in a different order from last time | ☐ |
| 9 | Press **I will write it myself**, type `I do not know` and press **Check my answer** | A hint that starts with 💡 | ☐ |
| 10 | Type `I still do not know` and press **Check my answer** | "Let's try this question instead." and three answers to choose from | ☐ |
| 11 | Press **The key explains symbols; the scale shows real distance** | "Mission complete! 🎉" | ☐ |

### Finding places on the map

| # | Do this | You should see | OK? |
|---|---|---|---|
| 12 | Start **Compass quest** and press **North** | "👆 Tap it on the map" | ☐ |
| 13 | Tap **Mombasa**, on the coast | A green message, and the next question | ☐ |
| 14 | Press **Kiswahili** at the top | The page is in Kiswahili and you are still on the same question. Press **English** to go back | ☐ |

## Must not happen

- A child gets stuck on a question with no way forward.
- The counter jumps two questions at once.
- A mission says it is complete before the last question.

## Answers for the other missions

On the map you can tap a place's symbol or its name.

| Mission | Answers |
|---|---|
| Compass quest | North; tap Mombasa; West; explain: `A compass shows which way is north, south, east and west, so we can find places and describe where they are` |
| Scale detective | 150 km; 450 km; They are 100 km apart in real life; explain: `Real places are much too big to fit on paper, so the scale tells us the real distance` |
| The mountains | tap Mount Kenya; Mount Kenya; tap Mount Elgon; explain: `Mount Kenya is very high, and the higher you go the cooler it gets` |
| Lakes and the Rift Valley | tap Lake Victoria; tap the Great Rift Valley; Lake Turkana; explain: `The floor of the Rift Valley is lower than the land around it, so water flows down and collects` |
| Rivers and the coast | River Tana; tap River Tana; tap "The Kenyan coast (Indian Ocean)"; explain: `People need water for drinking and farming, and they earn a living from fishing and trade` |

Something different? Note the step number, what you saw, and take a screenshot ([how to report](README.md#what-to-report)).
