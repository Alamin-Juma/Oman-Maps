# Quick review: how to test it by hand

**What this proves:** what a child learned comes back the next day.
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
| 1 | Play **The map is broken!** to the end ([answers](01-missions.md)) | "Mission complete! 🎉" | ☐ |
| 2 | Go back to the missions | **No** "Quick review" card yet: it is still the same day | ☐ |
| 3 | Press F12, choose **Console**, paste the line under "Shortcut" below and press Enter. Reload the page | A card above the missions: "Quick review" and "1 thing to remember today" | ☐ |
| 4 | Press **Start review** | "1 / 1" and one question from yesterday's mission | ☐ |
| 5 | Answer it ([answers](01-missions.md)) | "Review done! 👏" | ☐ |
| 6 | Press **Back to missions** | The review card is gone | ☐ |

## Must not happen

- The card appears on the same day as the mission.
- The card is still there after the review is finished.

## Shortcut: pretend the mission was yesterday

This changes only the private window you are testing in. Do it as a guest, before signing in. If Chrome
refuses the paste, type `allow pasting` first.

```js
localStorage.setItem("dunialab.events.v1", JSON.stringify(JSON.parse(localStorage.getItem("dunialab.events.v1")).map(s => ({ ...s, event: { ...s.event, occurredAt: new Date(Date.parse(s.event.occurredAt) - 864e5).toISOString() } }))))
```

Something different? Note the step number, what you saw, and take a screenshot ([how to report](README.md#what-to-report)).
