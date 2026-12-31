# Explorer challenges at home: how to test it by hand

**What this proves:** a child gets safe, clear things to do away from the phone, with no internet.
**Takes:** about 5 minutes. **Checked against the running app:** 1 January 2027.

## Start

In a terminal in the project folder:

```powershell
npm run dev
```

Wait for `DuniaLab API on :3000`, then open http://localhost:5173 in a **new private window**. Docker Desktop must be open.

## Steps

| # | Do this | You should see | OK? |
|---|---|---|---|
| 1 | Look under the missions | "Explorer challenges" with **Make a map of a room** and **Make a valley and a lake** | ☐ |
| 2 | Open **Make a valley and a lake** | "You need", a yellow "Take care:" box about asking an adult, and four steps | ☐ |
| 3 | Press **Back** | No "Done": reading is not doing | ☐ |
| 4 | Open it again, press **I did it!** and choose **On top of the hills** | The explanation that water runs down to the lowest place, and "Well done for doing it!" | ☐ |
| 5 | Press **Back**, then reload the page | "✓ Done" is still on that challenge | ☐ |
| 6 | Look at **My progress** | Nothing changed: challenges are practice, not proof | ☐ |
| 7 | Press **Kiswahili** and open **Chora ramani ya chumba** | Everything in Kiswahili | ☐ |

## Must not happen

- A challenge asks for a photo, a name or a place.
- A skill becomes "Mastered" because of a challenge.

## Known, not a bug

- "Done" is remembered on this phone only, for each child.
- The words are drafts until a teacher has checked them; they are in the [review pack](11-teacher-review-pack.md).

Something different? Note the step number, what you saw, and take a screenshot ([how to report](README.md#what-to-report)).
