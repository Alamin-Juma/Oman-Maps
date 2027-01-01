# Private answers: how to test it by hand

**What this proves:** what a child writes stays on the phone when it can, and leaves without names or numbers when it cannot.
**Takes:** about 7 minutes. **Checked against the running app:** 1 January 2027.

## Start

In a terminal in the project folder:

```powershell
npm run dev
```

Wait for `DuniaLab API on`, then open http://localhost:5173 in a **new private window**. Docker Desktop must be open.
Create an account and add `Amani` ([guide 12](12-who-is-playing.md), steps 1 and 2).

## Steps

| # | Do this | You should see | OK? |
|---|---|---|---|
| 1 | Press F12, open the **Network** tab and type `check` in its filter box | An empty list. This is where anything that leaves the phone shows up | ☐ |
| 2 | Press **The map is broken!** and answer **The title**, **In the key**, **The compass**. Then press **I will write it myself** | A box to write in | ☐ |
| 3 | Type `Amani got lost, call 0712 345 678` and press **Check my answer** | A hint that starts with 💡, and a line named `check` in the Network tab | ☐ |
| 4 | Click that line and open **Payload** | `[removed] got lost, call [removed]`. No name and no number | ☐ |
| 5 | In the box, type more than 40 words (type `lost ` and copy it many times) | "Use 40 words or fewer. You have 41." (with your own count), and **Check my answer** cannot be pressed | ☐ |
| 6 | Press **Kiswahili** at the top, then **English** | The same message in Kiswahili: "Tumia maneno 40 au machache. Umeandika 41." | ☐ |
| 7 | Replace it with `Without a key I cannot tell what the symbols mean and without a scale I cannot work out the distance` and press **Check my answer** | "Great explanation!" and **no new line** in the Network tab: the phone was satisfied, so nothing was sent | ☐ |

## Must not happen

- The child's nickname, a phone number, an email or a link in the Payload.
- The words in the box change by themselves.
- A new `check` line for an answer the phone accepts.

## Known, not a bug

- Another person's name, or a school's name, is not recognised. That is one reason answers do not go to an outside AI yet.
- "Seven one two" written as words is not taken out.

Something different? Note the step number, what you saw, and take a screenshot ([how to report](README.md#what-to-report)).
