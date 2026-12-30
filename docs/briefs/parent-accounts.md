# Brief: parent accounts that can be recovered and switched off

**Test it by hand:** [06-sign-up-and-sign-in](../manual-tests/06-sign-up-and-sign-in.md), [07-passwords-and-phones](../manual-tests/07-passwords-and-phones.md).
**For:** the engineer or agent who builds it.
**Status:** **approved by the founder, 25 December 2026**; steps 1 to 3 built the same day.

## 0. Where older documents are now wrong

None. This carries out the recommendation in decision D4 of the
[findings register](../engineering/findings-register.md) (S4) and adds password reset, which no document covers.

## 1. What we are building, and the two decisions

Today a parent who forgets the password is locked out for good, and a stolen or lost phone stays signed in for
30 days with no way to stop it. This adds both missing pieces. It changes the **database schema** and the **API**.

| Decision | Recommendation |
|---|---|
| **1. Sign-in records (D4)** | The server keeps a record of each sign-in and checks it on every request. Parents get "Sign out on all phones". A sign-in ends after 30 days without use, and when the password changes |
| **2. Password reset** | By a link sent to the parent's email: works once, for 30 minutes. Needs an email-sending service, chosen by the founder. SMS is easier for many Kenyan parents but costs money per message and means storing phone numbers: later, if the pilot asks for it |

Decision 1 needs nothing from outside and can ship alone.

## 2. Read these first

`apps/api/src/auth/`, `apps/api/src/store/store.ts`, `apps/web/src/lib/session.ts`, `apps/web/src/lib/account.ts`.

What AfyaCare teaches, and what we do differently:

| AfyaCare | DuniaLab |
|---|---|
| Sign-in and sign-up are separate, with plain messages | Done, 25 December (A1) |
| "Cannot reach the server" is never confused with a wrong password | Done, 25 December (A1) |
| A changed password or removed person ends open sessions | Decision 1 |
| The session is a cookie that page scripts cannot read | Move the web app to it with decision 1, **if** the web app and API share one site. The Unity app keeps a token; both point to the same sign-in record |
| An administrator resets passwords | We have no administrator for parents, so decision 2 |
| A username, with email optional | We keep email: it is what makes a reset possible |

## 3. Rules you will otherwise break

- Store only a hash of a reset link. A session id alone opens nothing: the token around it is signed.
- A reset request gives the same answer whether or not the email has an account.
- An outage while checking a sign-in is **not** a sign-out: online requests fail, missions keep working offline.
- Signing out never deletes a child's unsent answers.
- No child data in any email. Rate limits apply to reset requests, per address and per account.

## 4. What to build, in order

1. Table `parent_sessions` (id, parent, created, last used; ending deletes the row); sign-in creates one; the guard checks it.
2. `POST /v1/auth/logout`, `POST /v1/auth/logout-all`, `POST /v1/auth/change-password`; screens for them.
3. Port `Mailer` with a development adapter that writes to the log; table `password_resets`; the two reset screens.
4. The real email adapter, once the service is chosen.

Steps 1 and 2 can ship on their own.

## 5. Edge cases: every row is a required behaviour

| Case | Required behaviour | Test |
|---|---|---|
| Signed out everywhere on phone A | Phone B's next request is refused, and it says the sign-in ended | API feature, E2E |
| A copied token used after sign-out | Refused | API feature |
| Database unavailable during the check | 503, still signed in, missions work | API feature, E2E |
| Reset link used twice, or after 30 minutes | Refused, with a way to ask again | API feature |
| Password changed | Every other sign-in ends | API feature |
| Phones signed in before this ships | Asked to sign in once more; progress on the phone is kept | E2E |

## 6. Contracts touched

New endpoints above. Sign-in and sign-up answers stay the same for the Unity app.

## 7. Definition of done

- [ ] Feature tests first and seen failing; unit and E2E added; every new check broken on purpose
- [ ] Data model, flows, change log and an ADR for the session design; register S4 and D4 updated; ledger entry

## Outcome (25 December 2026)

Steps 1 to 3 are built (ADR-0012). **Still open:** step 4, the real email service, which the founder chooses before the
pilot; and the cookie for the web app, to decide with hosting.
