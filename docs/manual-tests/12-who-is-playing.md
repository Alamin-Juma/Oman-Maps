# Who is playing? Several children on one phone: how to test it by hand

**What this proves:** each child opens their own progress with three secret pictures, even with no internet.
**Takes:** about 10 minutes. **Checked against the running app:** 1 January 2027.

## Start

In a terminal in the project folder:

```powershell
npm run dev
```

Wait for `DuniaLab API on :3000`, then open http://localhost:5173 in a **new private window**. Docker Desktop must be open.

## Steps

### Two children

| # | Do this | You should see | OK? |
|---|---|---|---|
| 1 | In **Parent area** create an account with a made-up email | A consent box, a nickname box and 12 pictures | ☐ |
| 2 | Tick the box, type `Amani`, tap the lion, the mango and the drum, press **Add child** | "Playing: Amani" at the top of the panel, with **Switch child** | ☐ |
| 3 | Press **Add another child**. Tick the box (it is empty again), type `Baraka`, tap the sun, the fish and the ball, press **Add child** | "Playing: Baraka" | ☐ |
| 4 | Reload the page | "Who is playing?" with a button for each child | ☐ |
| 5 | Press **Amani**, then tap the drum, the lion and the mango (a different order) | "Playing: Amani" | ☐ |
| 6 | Open **Compass quest**, answer one question, press **Exit**, then **Switch child** and open Baraka | No "Carry on" for Baraka | ☐ |
| 7 | Switch back to Amani | "Carry on: question 2 of 4" | ☐ |

### A guesser

| # | Do this | You should see | OK? |
|---|---|---|---|
| 8 | Press **Switch child**, then **Amani**, and tap three wrong pictures | "Not those pictures. Try again." | ☐ |
| 9 | Do it two more times | "Wait 30 seconds, then try again.", counting down, and the pictures cannot be tapped | ☐ |
| 10 | Reload at once, press **Amani** and tap the right pictures | It still asks to wait | ☐ |
| 11 | After 30 seconds, tap the right pictures | "Playing: Amani" | ☐ |

### Forgotten pictures, and answers without a name

| # | Do this | You should see | OK? |
|---|---|---|---|
| 12 | Press **Switch child**, **Amani**, **Forgot the pictures?** Type a wrong password, choose three new pictures, press **Save new pictures** | "That password is not right. Nothing was changed." | ☐ |
| 13 | Type the right password and save again | "Playing: Amani". The old pictures no longer work; the new ones do | ☐ |
| 14 | Press **Switch child**. Without choosing a name, answer one question of a mission and press **Exit**. Then open Baraka | In **Parent area**: "1 answer was given before a child was chosen. Whose are they?" | ☐ |
| 15 | Press **Baraka's** | The question goes away, and **Sync now** counts one more | ☐ |

### No internet

| # | Do this | You should see | OK? |
|---|---|---|---|
| 16 | Follow "The built app" in [guide 09](09-progress-is-never-lost.md), sign in there and open both children once. Then press F12, **Network**, **Offline**, and reload | "Who is playing?" still asks, and the pictures still work | ☐ |

## Must not happen

- One child's progress opens without their pictures.
- Answers given without a name go to one of two children without asking the parent.
- A child is stopped from playing: missions always work without a name.

## Known, not a bug

- After ten minutes with the app out of sight, it asks again who is playing. The unfinished question is kept.
- The first time a child is opened on a new phone, it needs the internet once.
- The pictures keep brothers and sisters apart. They do not stop a person who is determined and has the phone.

Something different? Note the step number, what you saw, and take a screenshot ([how to report](README.md#what-to-report)).
