# 0013. A child's pictures are checked on the phone

- **Status:** Accepted (1 January 2027; decision D5, approved by the founder)
- **Date:** 2027-01-01

## Context
Several children share the parent's phone. Each has three secret pictures out of twelve, chosen when the child is added,
but nothing ever asked for them (S6). Children often play with no connection, so the server cannot be the one to check.

## Decision
- The phone keeps, for each child, a salted PBKDF2 hash (100,000 rounds) of the pictures: never the pictures. It is made when
  the pictures are chosen, or after the server has checked them once on that phone (10 tries in 15 minutes).
- Each child's `picturesTag` from the server changes when the pictures change. The phone then forgets its hash.
- The order of the pictures does not matter. Three wrong tries mean a 30-second wait, saved so a reload does not skip it.
- The app asks when it opens, when the child is switched, and after 10 minutes out of sight.
- Only the parent's password, checked by the server, can replace the pictures.
- Playing without a name is always possible. With two or more children, those answers are given to a child only by the parent.

**This is a fence between siblings, not a lock.** Twelve pictures give 220 choices: someone who controls the phone can try them
all, and can read the answers stored on it. We say so instead of pretending.

**Not chosen:** asking the server every time (no play offline); an offline reset by the parent (it needs a parent's secret kept on
the phone); encrypting each child's answers with the pictures (220 choices protect nothing, and forgotten pictures would lose work).

## Consequences
- No database change: the server already stored a hash of the pictures.
- Signing out, or an ended sign-in, removes names and hashes from the phone, but not the answers.
- The Unity app needs the same rules when it gets children's profiles.
- Diagrams: `flows.md` (12, 13), components in `README.md`.
