# Breaks and carrying on: how to test it by hand

**What this proves:** a child can stop and continue later, and is asked to rest after about 20 minutes.
**Takes:** about 7 minutes. **Checked against the running app:** 30 December 2026.

## Start

In a terminal in the project folder:

```powershell
npm run dev
```

Wait for `DuniaLab API on :3000`, then open http://localhost:5173 in a **new private window**. Docker Desktop must be open.

## Steps

### Carrying on

| # | Do this | You should see | OK? |
|---|---|---|---|
| 1 | Start **The map is broken!** and answer two questions | "3 / 4" | ☐ |
| 2 | Press **← Exit** | The mission says "Carry on: question 3 of 4", with **Start again** below it | ☐ |
| 3 | Close the tab. In the same private window open http://localhost:5173 again | It still says "Carry on: question 3 of 4". Keep one private tab open, because closing the last one erases everything | ☐ |
| 4 | Press the mission | Question 3, not question 1 | ☐ |
| 5 | Press **← Exit**, then **Start again** | Question 1 | ☐ |

### The break

| # | Do this | You should see | OK? |
|---|---|---|---|
| 6 | Go back to the missions and start **Scale detective** | "1 / 4" | ☐ |
| 7 | Press F12, choose **Console**, paste the line under "Shortcut" below and press Enter. Then press **150 km** | "Time for a rest!" with two buttons, **Take a break** and **Keep playing** | ☐ |
| 8 | Press **Take a break** | "Enjoy your rest! Come back when you are ready.", and Scale detective says "Carry on: question 2 of 4" | ☐ |
| 9 | Carry on with Scale detective, paste the line again, and press **450 km**. This time press **Keep playing** | The mission goes on from the next question | ☐ |

## Must not happen

- An answer is lost because of a break.
- The child is stopped from playing. The break is a suggestion, not a lock.
- The same break card returns straight after **Keep playing**. It may come back after 10 more minutes of play.

## Shortcut: pretend enough time has passed

Paste it while a mission is open. If Chrome refuses the paste, type `allow pasting` first.

```js
localStorage.setItem("dunialab.play.v1", JSON.stringify(JSON.parse(localStorage.getItem("dunialab.play.v1")).map(x => ({ ...x, activeMs: x.nextBreakMs }))))
```

## Known, not a bug

- A mission half finished as a guest starts from question 1 after a parent adds a child. The answers already given are kept.
- No break is offered when only one question is left.

Something different? Note the step number, what you saw, and take a screenshot ([how to report](README.md#what-to-report)).
