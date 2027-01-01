# 0014. A child's place in a class is the teacher's permission

- **Status:** Accepted (1 January 2027; decision D7, approved by the founder; the school's legal role is still open)
- **Date:** 2027-01-01

## Context
The MVP promises teachers a basic class table. Until now only a child's own parent could read anything about the child (P6).

## Decision
- Two tables: `classes` and `class_members`. **A row in `class_members` is the permission.** Every read by a teacher goes through it,
  so removing the row ends the access at once; there is no second flag to keep in step.
- Only the parent creates the row, with their password, after seeing the school, the class and what will be shown.
- The rows go with the class, the child, or either account (cascade), and a class is deleted after 31 December.
- A teacher is an ordinary account. We do not check who they are, and the parent is told so.
- Codes: 8 characters from 27, 14 days, one per class, 20 tries in 15 minutes per parent. They are stored readable, because the teacher
  must see them again; a code alone shows only a school and class name.
- The table's answer has a place id, never the child's id.
- With `SERVING_CHILDREN=true`, classes stay off until `SCHOOL_CLASSES_APPROVED=true`.
- The school's name belongs to the class and is never stored on a child, so the rule on children's data stands (CR16).

**Not chosen:** a teacher role with its own sign-in (a second account system for one table); teachers adding children (the parent must
decide); school administrators (nothing in the MVP needs one; for a teacher who leaves, see the runbook).

## Consequences
- Skills are worked out from the answers at each opening. 120 children is the limit of a class, so this stays small.
- The count of tries is in memory, per API process, like every other limit.
- Restoring a backup can bring back places a parent had ended: their ids are logged, and the runbook removes them again.
- Diagrams: `data-model.md`, `flows.md` (14), components in `README.md`.
