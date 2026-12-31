# The parent's weekly card: how to test it by hand

**What this proves:** a parent sees the week at a glance, gets one thing to do with their child, and can share it safely.
**Takes:** about 7 minutes. **Checked against the running app:** 1 January 2027.

## Start

In a terminal in the project folder:

```powershell
npm run dev
```

Wait for `DuniaLab API on :3000`, then open http://localhost:5173 in a **new private window**. Docker Desktop must be open.
Create an account and add `Amani` ([guide 12](12-who-is-playing.md), steps 1 and 2).

## Steps

| # | Do this | You should see | OK? |
|---|---|---|---|
| 1 | In **Parent area** press **Weekly report** | "Amani:" with this week's dates, "No missions this week. A new week is a new start." and "Do this together (3 minutes)" | ☐ |
| 2 | Open **Compass quest**, press **North**, then **Exit** | On the card: "1 answer on this phone is not counted yet..." | ☐ |
| 3 | Press **Sync now**, then **Weekly report** | "Active days: 1", "Still practising: Uses north, south, east and west on a map", and an activity about east and west | ☐ |
| 4 | Look at the end of the card | "This is practice in the app, not a school assessment." | ☐ |
| 5 | Press **Share** | On a phone or in Chrome on Windows: the list of apps to share with. Elsewhere: "The text is copied. Paste it into WhatsApp or an SMS." | ☐ |
| 6 | Paste it somewhere | The week, the activity and the "not a school assessment" line, and **no child's name** | ☐ |
| 7 | Press **Kiswahili**, then **Ripoti ya wiki** | The whole card in Kiswahili | ☐ |

## Must not happen

- Minutes, percentages or blame.
- The child's name in the shared text.
- Anything is sent before you choose where.

## Known, not a bug

- The card stays in the language it was opened in until you open it again.
- It is not sent by itself every week yet: that needs an SMS or WhatsApp service to be chosen.

Something different? Note the step number, what you saw, and take a screenshot ([how to report](README.md#what-to-report)).
