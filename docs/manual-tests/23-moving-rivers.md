# Rivers that move, with the sound of water: how to test it by hand

**What this proves:** a child sees a river run from its source to the sea, hears it, can switch the sound off, and can answer questions on the way.
**Takes:** about 8 minutes. **Checked against the running app:** 2 January 2027, in a browser on a computer. The sound was measured, not listened to, and no real phone was tried.

## Start

Open PowerShell:

```powershell
cd C:\dev\personal\Oman-Maps
npm run dev
```

Open http://localhost:5173 in a **new private window**. Turn the computer's sound on. You do not need to sign in.

## Steps

| # | Do this | You should see | OK? |
|---|---|---|---|
| 1 | Tap **River Tana**, then **See in 3D** | The land rises. Then "This is where the river starts: its source." and you hear a stream | ☐ |
| 2 | Watch | Blue water with a white front runs on, and the camera follows. "Water always flows downhill." The sound grows deeper | ☐ |
| 3 | Press **Water sound: on** | The button says **Water sound: off**, and it is silent. The river keeps moving | ☐ |
| 4 | Press it again and wait for the end (about half a minute in all) | "This is the river's mouth: here it meets the sea." You hear waves | ☐ |
| 5 | Press **See the whole river** | The camera goes back until the whole river shows, with arrows moving towards the sea | ☐ |
| 6 | Press **Follow the river** | The journey starts again at the source | ☐ |
| 7 | Press **Kiswahili**, then **English** | The button and the sentence change language | ☐ |
| 8 | Switch the sound off, reload the page, tap **The Kenyan coast (Indian Ocean)** and **See in 3D** | The sound is still off. Switch it on: waves | ☐ |
| 9 | Go back and open **Mount Kenya** in 3D | No sound button: there is no water to hear | ☐ |
| 10 | Open **River Tana** in 3D again and press **Travel with questions** | The water starts at the source, stops, and "Question 1 of 4" appears | ☐ |
| 11 | Wait a little | The water does not go on without you | ☐ |
| 12 | Choose a wrong answer | "Not quite.", a tick on the right answer, and why | ☐ |
| 13 | Press **Go on** and answer the other three | After the last one the river reaches the sea: "You answered every question on the way. Well done!" | ☐ |

## Must not happen

- Sound after you go back to the map, or while the page is hidden.
- Water running uphill, or into the sea before it reaches the coast.

## Known, not a bug

- The questions are drafts until a teacher approves them.
- If the computer or phone is set to reduce movement, the whole river shows at once and there is no journey. The questions then come one after the other.
- The river is drawn wider than it really is, so that it can be seen.

Something different? Note the step number, what you saw, and take a screenshot ([how to report](README.md#what-to-report)).
