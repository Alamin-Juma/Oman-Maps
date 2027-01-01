# Teacher classes: how to test it by hand

**What this proves:** a parent decides whether a teacher sees their child, and the teacher sees only nicknames and skills.
**Takes:** about 12 minutes. **Checked against the running app:** 1 January 2027.

## Start

In a terminal in the project folder:

```powershell
npm run dev
```

Wait for `DuniaLab API on :3000`. Docker Desktop must be open. You play two people, so you need **two separate windows**:

- **Teacher:** http://localhost:5173 in a normal window. Create an account, for example `teacher@example.com`.
- **Parent:** http://localhost:5173 in a **private window**. Create another account and add `Amani` and `Zuri`
  ([guide 12](12-who-is-playing.md), steps 1 and 2).

## Steps

| # | Do this | You should see | OK? |
|---|---|---|---|
| 1 | **Teacher:** In **Parent area** press **For teachers**. Type a school and a class name, press **Make the class** | A card with the class and a code such as `BCDF-2345`, with the day it stops working | ☐ |
| 2 | **Teacher:** Press **Open the table** | "No children yet. Give the class code to the parents." | ☐ |
| 3 | **Parent:** Press **School class**, type `ZZZZ-ZZZZ`, press **See the class** | "This code does not work. It may be old. Ask the teacher for a new one." | ☐ |
| 4 | **Parent:** Type the real code in small letters without the dash, press **See the class** | The school and the class | ☐ |
| 5 | **Parent:** Choose `Amani` | What the teacher will see, what they will not see, and that DuniaLab has not checked who made the class | ☐ |
| 6 | **Parent:** Type a wrong password, press **Yes, let Amani join** | "That password is not right. Nothing was changed." | ☐ |
| 7 | **Parent:** Type the right password, press it again | "Amani is now in ..." and a line saying since when | ☐ |
| 8 | **Parent:** Open Amani, answer one question in **Compass quest**, press **Exit**, then **Sync now** | "Synced: 1 new" | ☐ |
| 9 | **Teacher:** Press **Hide the table**, then **Open the table** | One row, Amani, with "Practising" once and today's date. **No Zuri** | ☐ |
| 10 | **Teacher:** Press **Stop this code** | "No code is working now. Children already in the class stay." | ☐ |
| 11 | **Parent:** Press **Take Amani out of this class** | "Amani is out of the class. The teacher can no longer see their progress." | ☐ |
| 12 | **Teacher:** Hide and open the table again | "No children yet" | ☐ |
| 13 | **Teacher:** Press **Close this class**, type your password, press **Close the class** | The class is gone. Amani's progress on the parent's side is unchanged | ☐ |

## Must not happen

- The teacher sees a parent's email, an answer, an explanation, a percentage, or a child nobody added.
- A child joins a class without the parent's password.
- A table that could not load says "No children yet".

## Known, not a bug

- The table does not change by itself while it is open. Hide it and open it again.
- A class ends by itself on 31 December.
- On a site for real children this whole part is hidden until the lawyer's answer about schools.

Something different? Note the step number, what you saw, and take a screenshot ([how to report](README.md#what-to-report)).
