# Progress is never lost: how to test it by hand

**What this proves:** work survives a new phone, two tabs and no internet.
**Takes:** about 12 minutes. **Checked against the running app:** 30 December 2026.

## Start

In a terminal in the project folder:

```powershell
npm run dev
```

Wait for `DuniaLab API on :3000`, then open http://localhost:5173 in a **new private window**. Docker Desktop must be open.

## Steps

### A new phone

| # | Do this | You should see | OK? |
|---|---|---|---|
| 1 | Do steps 1 to 5 of [guide 08](08-children-and-weekly-report.md) | Amani has synced progress | ☐ |
| 2 | Open a **different browser**, sign in to the same account, choose Amani and tap Amani's three pictures | My progress shows the same **Practising** skill | ☐ |

### Two tabs

| # | Do this | You should see | OK? |
|---|---|---|---|
| 3 | In a new private window open http://localhost:5173 in two tabs | The missions in both | ☐ |
| 4 | In tab 1 start **The map is broken!** and press **The title**. In tab 2 start **Scale detective** and press **150 km** | Both accept the answer | ☐ |
| 5 | Press **← Exit** in both, then reload tab 1 | **Both** missions say "Carry on: question 2 of 4" | ☐ |

### No internet (needs the built app)

| # | Do this | You should see | OK? |
|---|---|---|---|
| 6 | Leave `npm run dev` running. In a second terminal run the commands under "The built app" below, then open http://localhost:4173 | The app, and after a few seconds "✓ Ready offline" at the top | ☐ |
| 7 | Press F12, choose **Network**, and change "No throttling" to **Offline**. Reload the page | The app still opens | ☐ |
| 8 | Play **The map is broken!** to the end | Every answer is checked at once, and the mission completes | ☐ |
| 9 | Change back to "No throttling" and reload | The progress is still there | ☐ |

## Must not happen

- An answer disappears.
- A mission waits for the internet.

## The built app

```powershell
$env:VITE_ALLOW_DRAFT_CONTENT="true"; npm run build -w @dunialab/web; Remove-Item Env:VITE_ALLOW_DRAFT_CONTENT
npm exec -w @dunialab/web -- vite preview --port 4173
```

Press Ctrl+C in that terminal when you finish.

## Known, not a bug

- "Ready offline" never appears on port 5173: only the built app opens without internet.
- Signing in needs the internet. Playing does not.

Something different? Note the step number, what you saw, and take a screenshot ([how to report](README.md#what-to-report)).
