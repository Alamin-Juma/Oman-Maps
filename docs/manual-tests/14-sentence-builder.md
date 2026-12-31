# Explaining with word tiles: how to test it by hand

**What this proves:** a child who finds typing hard can still explain "why", with no internet and no AI.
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
| 1 | Open **The map is broken!** and press **The title**, **In the key**, **The compass** | "4 / 4", a sentence with two empty spaces and four word tiles. **Check my sentence** cannot be pressed yet | ☐ |
| 2 | Press **map title**, then press it again inside the sentence | It goes into the first space, then back to the tiles | ☐ |
| 3 | Press **symbols**, then **direction**, then **Check my sentence** | A hint that starts with 💡 about a journey. "symbols" stays, "direction" goes back | ☐ |
| 4 | Press **Kiswahili** at the top | The same sentence in Kiswahili, with "alama" still in its place | ☐ |
| 5 | Press **English**, then **distance**, then **Check my sentence** | "Great explanation!" and "Mission complete! 🎉" | ☐ |
| 6 | Play it again. At the sentence, choose **direction** and **map title** and check. Do the same a second time | First the hint, then "Let's try this question instead." with three answers | ☐ |
| 7 | Play it again and press **I will write it myself** | The text box, with **Use the word tiles** to go back | ☐ |
| 8 | Play each other mission to its last question ([answers](01-missions.md)) | Each one has its own sentence | ☐ |

The right tiles: Compass quest *direction, find places*. Scale detective *much too big, real distance*. Mountains *higher up, cooler*.
Lakes *lower, flows into it*. Rivers and the coast *farming, fishing*, in either order.

## Must not happen

- A second hint, or "wrong!".
- The tiles move while you are choosing.

## Known, not a bug

- The tiles are in a new order each time you play.
- The sentences are drafts until a teacher has checked them; they are in the [review pack](11-teacher-review-pack.md).

Something different? Note the step number, what you saw, and take a screenshot ([how to report](README.md#what-to-report)).
