# Deleting a child, an account, or everything on the phone: how to test it by hand

**What this proves:** a parent can really delete what DuniaLab keeps, and a child holding the phone cannot.
**Takes:** about 7 minutes. **Checked against the running app:** 1 January 2027.

## Start

In a terminal in the project folder:

```powershell
npm run dev
```

Wait for `DuniaLab API on :3000`, then open http://localhost:5173 in a **new private window**. Docker Desktop must be open.
Create an account with a made-up email and add two children, `Amani` and `Baraka` ([guide 12](12-who-is-playing.md), steps 1 to 3).

## Steps

### One child

| # | Do this | You should see | OK? |
|---|---|---|---|
| 1 | Open Amani, answer one question of a mission and press **Exit** | "Carry on: question 2 of ..." | ☐ |
| 2 | In **Parent area** open **Account and password** | "You agreed to our data promise on" and today's date | ☐ |
| 3 | Press **Delete Amani's data** | "This deletes Amani's name and all their answers, everywhere. It cannot be undone." | ☐ |
| 4 | Type a wrong password and press **Delete for ever** | "That password is not right. Nothing was changed." | ☐ |
| 5 | Press Ctrl+C in the terminal, type the right password and press **Delete for ever** | "We cannot reach DuniaLab right now..." and Amani is still there | ☐ |
| 6 | Run `npm run dev` again, wait for it, and press **Delete for ever** | "Amani's data is deleted." and only Baraka is left | ☐ |

### Another phone

| # | Do this | You should see | OK? |
|---|---|---|---|
| 7 | In a different browser, sign in to the same account and open Baraka | "Playing: Baraka" | ☐ |
| 8 | In the first browser delete Baraka's data | "Baraka's data is deleted." | ☐ |
| 9 | Reload the second browser | "Baraka was deleted from the account on another phone." | ☐ |
| 10 | Press **Delete Baraka's answers from this phone** | The message goes away | ☐ |

### The account, and the phone

| # | Do this | You should see | OK? |
|---|---|---|---|
| 11 | Open **Account and password**, press **Delete the whole account**, type the password and press **Delete for ever** | You are signed out | ☐ |
| 12 | Try to sign in with the same email | "That email and password do not match. Check both and try again." | ☐ |
| 13 | Answer one question without signing in, press **Exit**, then press **Delete everything saved on this phone** | "1 answer was never sent and will be lost.", with **Yes, delete** and **No** | ☐ |
| 14 | Press **Yes, delete** | The page opens fresh: no "Carry on", everything "Not started" | ☐ |

## Must not happen

- Anything is deleted without the password (steps 3 to 11).
- "Deleted" appears when the server did not confirm it.
- A deleted child comes back, on any phone.

## Known, not a bug

- Accounts nobody uses are not deleted by themselves yet: that needs an email service and a lawyer's answer on the period.
- After several wrong passwords in a row there is a wait of some minutes.

Something different? Note the step number, what you saw, and take a screenshot ([how to report](README.md#what-to-report)).
