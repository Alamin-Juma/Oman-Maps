# The map and the 3D view: how to test it by hand

**What this proves:** a child can explore the map and see a place in 3D.
**Takes:** about 5 minutes. **Checked against the running app:** 30 December 2026.

## Start

In a terminal in the project folder:

```powershell
npm run dev
```

Wait for `DuniaLab API on :3000`, then open http://localhost:5173 in a **new private window**. Docker Desktop must be open.

## Steps

| # | Do this | You should see | OK? |
|---|---|---|---|
| 1 | Tap **Mount Kenya** on the map | A card with facts about the mountain and a **See in 3D** button | ☐ |
| 2 | Close the card with **×**. Tap the words **The Kenyan coast (Indian Ocean)**, then close it and tap **Mount Kenya** again | The coast's card, then the mountain's card: names work as well as symbols | ☐ |
| 3 | Press **See in 3D** | "Loading 3D...", then the mountain as a 3D landscape with its name on it | ☐ |
| 4 | Drag with the mouse, then use the mouse wheel (on a phone: one finger, then two) | The view turns, then moves closer and further away | ☐ |
| 5 | Press **Map data** | The credits for the map data (Copernicus) | ☐ |
| 6 | Press **Whole map** | The whole country in 3D | ☐ |
| 7 | Press **Back to map** | The flat map again | ☐ |
| 8 | Tap **River Tana**, then **See in 3D** | The river runs through its landscape ([guide 23](23-moving-rivers.md) tests this) | ☐ |
| 9 | Go back to the map and press **3D** at the top of the page | The whole country in 3D | ☐ |

## Must not happen

- A blank or black picture with no message.
- No way back to the flat map.

## Known, not a bug

- A computer or phone that cannot show 3D has no **See in 3D** button. The flat map and every mission must still work.

Something different? Note the step number, what you saw, and take a screenshot ([how to report](README.md#what-to-report)).
