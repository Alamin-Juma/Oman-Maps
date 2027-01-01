# Adding a child, saving progress and the weekly report: how to test it by hand

**What this proves:** a child's work reaches the parent, and two families on one phone never mix.
**Takes:** about 10 minutes. **Checked against the running app:** 30 December 2026.

## Start

In a terminal in the project folder:

```powershell
npm run dev
```

Wait for `DuniaLab API on :3000`, then open http://localhost:5173 in a **new private window**. Docker Desktop must be open.

## Steps

### One family

| # | Do this | You should see | OK? |
|---|---|---|---|
| 1 | As a guest, play **The map is broken!** to the end ([answers](01-missions.md)) | "Mission complete! 🎉" | ☐ |
| 2 | In **Parent area** create an account with a new made-up email | The consent sentence, a nickname box and 12 pictures | ☐ |
| 3 | Try to press **Add child** before filling anything in | The button does nothing | ☐ |
| 4 | Tick the consent box, type `Amani`, choose three pictures and press **Add child** | "Playing: Amani" at the top, "Amani (Grade 5)" is chosen, and **Sync now** shows a number: the guest's work now belongs to Amani. If the mission was still open it has closed; an unfinished one says "Carry on" | ☐ |
| 5 | Press **Sync now** | "Synced: ... new, 0 already saved", and the number becomes 0 | ☐ |
| 6 | Press **Weekly report** | "Amani:" with this week's dates, "Active days: 1" and the skill under "Still practising" (more in [guide 16](16-weekly-card.md)) | ☐ |

### A second family on the same phone

| # | Do this | You should see | OK? |
|---|---|---|---|
| 7 | Press **Sign out** | My progress says "Not started" everywhere | ☐ |
| 8 | Create a second account with another made-up email | An empty consent box and no children | ☐ |
| 9 | Look for Amani anywhere on the page | Nothing: no name, no progress, no half-finished missions | ☐ |
| 10 | Sign out, sign in to the first account, choose Amani and tap Amani's three pictures | Amani's progress is back | ☐ |

## Must not happen

- Any trace of one family in the other's account. Report this one at once.
- A child can be added without consent.

## Known, not a bug

- Use made-up names only, never a real child's.

Something different? Note the step number, what you saw, and take a screenshot ([how to report](README.md#what-to-report)).
