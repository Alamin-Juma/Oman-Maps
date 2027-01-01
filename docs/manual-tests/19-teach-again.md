# What to teach again: how to test it by hand

**What this proves:** a teacher gets one useful thing to do at the start of a lesson, about the class and never about one child.
**Takes:** about 10 minutes. **Checked against the running app:** 1 January 2027.

## Start

In a terminal in the project folder:

```powershell
npm run dev
```

Wait for `DuniaLab API on`. Docker Desktop must be open. You play two people, in **two separate windows**, as in
[guide 17](17-teacher-classes.md):

- **Teacher:** http://localhost:5173 in a normal window. Create an account, press **For teachers** and make a class. Keep the code.
- **Parent:** http://localhost:5173 in a **private window**. Create another account.

## Steps

| # | Do this | You should see | OK? |
|---|---|---|---|
| 1 | **Parent:** Add `Amani` ([guide 12](12-who-is-playing.md), step 2). Open **Compass quest**, press **South** (it is wrong), press **Exit**, then **Sync now** | "Synced: 1 new" | ☐ |
| 2 | **Parent:** Press **School class**, type the code, press **See the class** and let Amani join | The line about what the teacher sees ends with "what the class as a whole should practise again" | ☐ |
| 3 | **Teacher:** Press **Open the table** | Above the table, "What to teach again" and "Not enough answers yet. We wait until 3 children have tried the same questions..." | ☐ |
| 4 | **Parent:** Press **Add another child**, add `Baraka`, and do steps 1 and 2 again for Baraka, with **South** | "Baraka is now in ..." | ☐ |
| 5 | **Parent:** The same for `Zuri`, but press **North** (it is right) | "Zuri is now in ..." | ☐ |
| 6 | **Teacher:** Press **Hide the table**, then **Open the table** | "Uses north, south, east and west on a map", "At least half of the children who tried this are not sure yet.", a likely mix-up, three steps for 5 minutes, and what to listen for | ☐ |
| 7 | **Teacher:** Press **Kiswahili** at the top | The card is called "Cha kufundisha tena" and all of it is in Kiswahili | ☐ |
| 8 | Read the card as if you teach tomorrow | You could do it with a board and the children, and nothing to buy | ☐ |

## Must not happen

- A child's name, a number of children or a percentage in the card.
- A suggestion when only one child is unsure.

## Known, not a bug

- The mix-up is the *likely* one. We store that an answer was wrong, not which answer it was.
- The words are drafts. The teacher's review pack ([guide 11](11-teacher-review-pack.md)) has all of them at the end.

Something different? Note the step number, what you saw, and take a screenshot ([how to report](README.md#what-to-report)).
