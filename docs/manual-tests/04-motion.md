# Movement on the map: how to test it by hand

**What this proves:** the movements help a child understand, and nobody has to wait for them. Best on a cheap Android phone.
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
| 1 | Tap **River Tana** | The river draws itself from the highlands to the sea | ☐ |
| 2 | Start **Compass quest** and press **North**. Then tap **Mombasa** | The map moves gently to Mombasa and comes back by itself | ☐ |
| 3 | Press an answer while the map is still moving | It works at once. You never have to wait | ☐ |
| 4 | Finish a mission ([answers](01-missions.md)) | A small celebration with "Mission complete! 🎉" | ☐ |
| 5 | Turn on "reduce motion" (Windows: Settings, Accessibility, Visual effects, Animation effects off). Reload and tap **River Tana** again | The river is simply there, with no movement. Turn the setting back on afterwards | ☐ |

## Must not happen

- The map stays zoomed in after an answer.
- Movement stutters. On a cheap phone, please note the phone's name: this has not been tried on a real one yet.

Something different? Note the step number, what you saw, and take a screenshot ([how to report](README.md#what-to-report)).
