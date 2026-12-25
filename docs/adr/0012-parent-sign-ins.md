# 0012. A server record for every parent sign-in

- **Status:** Accepted (25 December 2026; decision D4, approved by the founder)
- **Date:** 2026-12-25

## Context
A signed token alone was valid for 30 days and nothing could end it (S4): not signing out, not a changed password, not
a lost phone. The web app and the Unity app both send a bearer token, and children play offline for days.

## Decision
- The token names a row in `parent_sessions`, and every protected request checks that row. No row, no access. Ending a
  sign-in deletes the row. It ends after 30 days without use; "last used" is written at most once an hour.
- If the row cannot be checked, the answer is **503**, never 401: an outage must not sign families out.
- Changing the password ends every other sign-in; a reset ends all of them. Both happen in one transaction, and a sign-in
  that was checking the old password at that moment is refused (row lock).
- A reset link holds 32 random bytes, works once, for 30 minutes. Only its SHA-256 hash is stored, one per parent. The
  link carries it after `#`, which browsers do not send to web servers.
- Email goes through a `Mailer` port. Development prints the email; **production without an email service refuses
  resets (501)**, because a link in a log would be a way in.

**Not chosen:** short tokens with refresh tokens (more moving parts, and access continues until expiry). A cookie that
scripts cannot read, as in AfyaCare, is better for the web app, but needs the web app and API on one site: decide with
hosting. It would point to the same row.

## Consequences
- One small extra database read for each protected request.
- Tokens issued before this change are refused once; the parent signs in again. Progress on the phone is kept.
- A phone that signs out with no connection forgets its token; the row ends after 30 days without use.
- Diagrams: `data-model.md`, `flows.md` (11), components in `README.md`.
