# Runbook: putting DuniaLab in front of children, and keeping it safe there

For whoever deploys the API and the web app. Hosting is not chosen yet; these steps do not depend on it.

## Settings for a deployment that serves children

| Where | Setting | What it does |
|---|---|---|
| API | `NODE_ENV=production`, `SERVING_CHILDREN=true` | The API refuses to start if drafts are allowed (`ALLOW_DRAFT_CONTENT=true`) or `APP_URL` is not `https://` |
| Web build | `VITE_SERVING_CHILDREN=true`, `VITE_API_URL=https://...` | The build stops if drafts are allowed or the API's address is missing or not `https://` |
| API | `SCHOOL_CLASSES_APPROVED` (leave out) | Teacher classes stay off until the lawyer has settled who is responsible for the data, the school or DuniaLab (D7). Then set it to `true` |
| API | `AI_TIMEOUT_MS` (default 2,500) | How long the server waits for the AI. The app waits 3 seconds, then uses the rubric on the phone |

Rehearsals and demos leave both `SERVING_CHILDREN` settings out, and may then show drafts, clearly labelled.

Several copies of the API can start together: the first one updates the database while the others wait.

## Restoring a backup

A backup still holds children who were deleted, and children who were taken out of a class, after it was made. **They must be deleted again before anyone can connect.**

1. Keep the API stopped. Restore the backup.
2. Collect the ids deleted since the backup's date from the API's log. Each deletion writes one line, with no names:
   `deleted on request:` and then `child <id>`, `account <id>`, `class <id>` or `class place <id>`.
3. Delete them again. Everything a child or account owns goes with it:

   ```sql
   DELETE FROM child_profiles WHERE id IN ('<child id>', '...');
   DELETE FROM parents WHERE id IN ('<account id>', '...');
   DELETE FROM classes WHERE id IN ('<class id>', '...');
   DELETE FROM class_members WHERE id IN ('<class place id>', '...');
   ```

4. Check that none is left (`SELECT count(*) ...` with the same lists must give 0). Then start the API.

## A teacher has left the school and did not close the class

Any parent can take their child out in the app. A class also ends by itself on 31 December. To end one now, first agree with the school
in writing which class it is, then find it and delete it. No child loses any progress.

```sql
SELECT c.id, c.school_name, c.class_name, c.created_at, count(m.id) AS children
FROM classes c LEFT JOIN class_members m ON m.class_id = c.id WHERE c.school_name ILIKE '%<school>%' GROUP BY c.id;
DELETE FROM classes WHERE id = '<class id>';
```

So the log must be kept at least as long as the oldest backup, and stored apart from the database. **Not rehearsed yet:** the
rehearsal is in week 11 of the plan. How long backups are kept waits for hosting and counsel (D1).
