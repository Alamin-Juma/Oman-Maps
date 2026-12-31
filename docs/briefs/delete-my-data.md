# Brief: a parent can delete a child or the whole account, and see what they agreed to

**Test it by hand:** [13-deleting-data](../manual-tests/13-deleting-data.md).
**For:** the engineer or agent who builds it.
**Status:** **approved by the founder, 1 January 2027** ("accept all the best recommendations"): decision D1, the parts
that need nobody else. **Not built, on purpose:** automatic deletion after 12 months without use. It needs a reminder that
really arrives (an email service) and counsel's confirmation of the period.
**Branch:** `feat/3d-explorer`.

## 1. What we are building

In "Account and password", a parent can delete one child, or the whole account, by typing their password. It happens at
once and cannot be undone. A parent also sees when they agreed to the policy, and agrees again when the policy changes.
No database change: everything a family owns already hangs from the account and is removed with it.

## 2. Rules you will otherwise break

- The password is asked every time: a child holding the phone must not be able to delete anything.
- A phone that was offline must never bring a deleted child back: its answers are refused.
- Deleting leaves no names in the log, only that it happened and the id, so a restored backup can be cleaned again.
- "Deleted" is said only after the server confirms it.

## 3. Differences from the recommendation in D1

It offered to keep progress on the phone after deletion. Kept answers would belong to nobody, be invisible and be
impossible to remove later, so this phone's copy always goes too. Other phones say the child was deleted and offer a button
to remove the copy there. A signed-out phone can always "Delete everything saved on this phone".

## 4. Edge cases: every row is a required behaviour

| Case | Required behaviour | Test |
|---|---|---|
| Wrong password | Nothing is deleted; 5 wrong tries, then a wait | API feature, E2E |
| Another family's child | "Not found", nothing deleted | API feature |
| No connection | Says it needs the internet; nothing is deleted anywhere | E2E |
| Answers arriving for a deleted child, even at the same moment | Refused as "not found" | API feature, E2E (database) |
| The account is deleted | Every phone is signed out; the email can be used again for a new, empty account | API feature |
| A backup is restored | The ids in the log are deleted again before it goes live: `docs/engineering/runbook.md` | written procedure |

## 5. Contracts touched

New: `POST /v1/profiles/:id/delete`, `POST /v1/auth/delete-account`, `GET /v1/consents/current`.
