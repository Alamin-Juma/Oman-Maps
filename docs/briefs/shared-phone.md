# Brief: several children on one phone, each behind their own pictures

**Test it by hand:** [12-who-is-playing](../manual-tests/12-who-is-playing.md).
**For:** the engineer or agent who builds it.
**Status:** **approved by the founder, 1 January 2027** ("accept all the best recommendations"): decision D5 as recommended.
**Branch:** `feat/3d-explorer`.

## 0. Where older documents are now wrong

None. Two gaps the register did not name: the app could only ever add **one** child, and with no connection nobody could
choose a child at all, because the list only came from the server.

## 1. What we are building

A family can add several children. When the app opens, a card asks **"Who is playing?"**; the child taps their name and
their three secret pictures. It works with no connection. No database change: the pictures' hash already exists.

## 2. Read these first

`apps/web/src/components/FamilyPanel.tsx`, `apps/web/src/lib/queue.ts` (who owns an answer), `apps/api/src/family/`.

## 3. Rules you will otherwise break

- The phone keeps a salted hash of the pictures, never the pictures. This is a fence between siblings, not a lock against
  someone who controls the phone: there are only 220 choices. Say so; do not pretend otherwise.
- An answer's owner never changes. With two or more children, guest answers are never given to a child silently.
- Nothing here may stop a child from playing: without a name they play as a guest.
- Signing out removes the family's names and hashes from the phone, never the answers.

## 4. Edge cases: every row is a required behaviour

| Case | Required behaviour | Test |
|---|---|---|
| The app is opened again, or comes back after 10 minutes out of sight | Asks who is playing; the unfinished question is kept | feature, E2E |
| Wrong pictures | Says so kindly; after 3 wrong tries, a 30-second wait that a reload does not skip | feature, E2E |
| The order of the pictures | Does not matter | API feature, feature |
| First time on a new phone | The server checks once (10 tries in 15 minutes), then the phone remembers | API feature, feature |
| First time on a new phone, no connection | Says it needs the internet once; the child can play as a guest | feature |
| Pictures forgotten | The parent types their password and picks new ones; needs a connection | API feature, E2E |
| Pictures changed on another phone | The old ones stop working here once this phone has been online | feature |
| Guest answers and two or more children | The parent is asked whose they are | E2E |

**Offline reset of the pictures is not built:** it would need something that proves the parent offline, which means keeping
a secret on the phone. Playing as a guest covers the gap.

## 5. Contracts touched

`GET /v1/profiles` answers gain `picturesTag` (changes when the pictures change; reveals nothing). New:
`POST /v1/profiles/:id/pictures/check`, `POST /v1/profiles/:id/pictures`. Older clients keep working.
