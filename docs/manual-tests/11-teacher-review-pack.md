# The teacher's review pack: how to test it by hand

**What this proves:** a teacher can check every question on paper.
**Takes:** about 5 minutes. **Checked against the running app:** 30 December 2026.

## Start

You do not need the app for this one, except to compare. In the project folder:

```powershell
npm run review:sheet
```

It prints where the PDF is.

## Steps

| # | Do this | You should see | OK? |
|---|---|---|---|
| 1 | Open the newest PDF in the `review-packs` folder | A printable document | ☐ |
| 2 | Compare a mission with the app | Every question, answer, hint and explanation is there, in English and Kiswahili | ☐ |
| 3 | Look for the places to write | Room for the teacher's decision, corrections and name | ☐ |
| 4 | Note the content code on it, then run the command again | The same code, because the lessons did not change | ☐ |

## Must not happen

- A question in the app that is missing from the PDF.

Something different? Note the step number, what you saw, and take a screenshot ([how to report](README.md#what-to-report)).
