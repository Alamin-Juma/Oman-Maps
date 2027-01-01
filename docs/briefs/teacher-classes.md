# Brief: teacher classes

**Test it by hand:** [17-teacher-classes](../manual-tests/17-teacher-classes.md).
**For:** the engineer or agent who builds it.
**Status:** **approved by the founder, 1 January 2027** (decision D7, as recommended; closes P6 in part).
**Not decided here:** who is legally responsible for the data, the school or DuniaLab. That waits for the lawyer, so on a deployment
serving children the whole feature stays off until `SCHOOL_CLASSES_APPROVED=true`.
**Branch:** `feat/3d-explorer`.

## 1. What we are building

A teacher makes a class and gets a short code to give to parents. A parent types the code, sees the school and class, and decides
whether their child joins. The teacher then sees one table: each child's nickname and, for each skill, "Not started", "Practising" or
"Mastered". It is a table, not a classroom platform.

## 2. Rules you will otherwise break

- **The parent decides, never the teacher.** A teacher cannot search for, add or invite a child. Joining needs the parent's password,
  because it shows a child's learning to someone else and a child may be holding the phone.
- Added 1 January 2027: one thing for the whole class to practise again, without names or numbers ([brief](teach-again.md)).
- **The teacher sees nothing else:** no parent email, no answers, no explanations, no child id, no number that ranks children.
- **Before joining, the parent is told** the school, the class, exactly what the teacher will see, and that DuniaLab has not checked
  who made the class.
- Every wrong, old, stopped or replaced code gets the same answer. Someone else's class is "not found".
- Leaving is one press, with no password: stopping sharing must be easier than starting.
- A teacher has an ordinary account. There is no second kind of sign-in.
- A class ends by itself on 31 December, so a teacher who leaves without closing it does not keep access for ever.

## 3. Edge cases: every row is a required behaviour

| Case | Required behaviour | Test |
|---|---|---|
| Code typed in small letters, with spaces or without the dash | Works | feature |
| Code older than 14 days, stopped, or replaced by a new one | "This code does not work"; children already in the class stay | feature, E2E |
| Someone guesses codes | Refused after 20 tries in 15 minutes per parent | feature |
| The same child joins twice | One place in the class | feature, E2E |
| Two children with the same nickname | Two rows, told apart by the day they joined | feature |
| Parent takes the child out, deletes the child or the account | The row is gone the next time the teacher opens the table | feature, E2E |
| Teacher deletes their account, or closes the class | Nobody can open the table; the parent no longer sees the class; no child loses any progress | feature, E2E |
| The class year ends | As if closed | feature |
| Child has no synced answers | "Nothing received yet", never "failed" or a row of zeros | feature, web |
| Child's last answer is more than two weeks old | The day is shown and marked as old: the phone may not have synced | web |
| No children yet / loading / could not load | Three different messages | web, E2E |
| 120 children already in the class | "This class is full" | feature |
| Feature not switched on for this deployment | The app does not offer it, and the API refuses it | feature |

## 4. Contracts touched

- Tables `classes` and `class_members` (ADR-0014). Both go when the teacher, the child or the class goes.
- `GET/POST /v1/classes`, `POST /v1/classes/:id/code`, `/code/stop`, `/close`, `/members/:memberId/remove`, `GET /v1/classes/:id/table`.
- `POST /v1/class-codes/look`, `/join`; `GET /v1/class-memberships`, `POST /v1/class-memberships/:id/leave`.
