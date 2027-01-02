# Manual test guides

Automated tests prove the pieces; a person clicking proves the product. Every serious bug in the
earlier project these practices come from was found by someone clicking after a green test suite.

## Start here

1. Open Docker Desktop, then run `npm run dev` in the project folder.
   If another project uses port 3000, the API takes the next free one and says so; nothing else changes.
2. Open http://localhost:5173 in a new private window, so old tests do not get in the way.
3. Pick a guide, follow it from the top and tick each step.
4. Press Ctrl+C in the terminal when you finish. `npm run db:down` also stops the database.

| Guide | Feature | Minutes |
|---|---|---|
| [01](01-missions.md) | Missions and explanations | 10 |
| [02](02-map-and-3d.md) | The map and the 3D view | 5 |
| [03](03-quick-review.md) | Quick review the next day | 5 |
| [04](04-motion.md) | Movement on the map | 5 |
| [05](05-breaks-and-carrying-on.md) | Breaks, and carrying on later | 7 |
| [06](06-sign-up-and-sign-in.md) | Creating an account and signing in | 7 |
| [07](07-passwords-and-phones.md) | Forgotten password, signing out other phones | 10 |
| [08](08-children-and-weekly-report.md) | Children, saving progress, weekly report | 10 |
| [09](09-progress-is-never-lost.md) | New phone, two tabs, no internet | 12 |
| [10](10-camera-check.md) | Camera check | 5 |
| [11](11-teacher-review-pack.md) | The teacher's review pack | 5 |
| [12](12-who-is-playing.md) | Several children on one phone, each with secret pictures | 10 |
| [13](13-deleting-data.md) | Deleting a child, the account, or everything on the phone | 7 |
| [14](14-sentence-builder.md) | Explaining with word tiles instead of typing | 5 |
| [15](15-explorer-challenges.md) | Explorer challenges to do at home | 5 |
| [16](16-weekly-card.md) | The parent's weekly card, and sharing it | 7 |
| [17](17-teacher-classes.md) | A teacher's class, and a parent deciding to join or leave it | 12 |
| [18](18-private-answers.md) | What a child writes stays on the phone, or leaves without names and numbers | 7 |
| [19](19-teach-again.md) | One thing for a teacher to teach again, with a five-minute warm-up | 10 |
| [20](20-fair-marking.md) | Does the app mark explanations as fairly as two teachers? | 5 |
| [21](21-narration.md) | Listening to the lessons, and the script for the voice artists | 10 |
| [22](22-counties.md) | The map of all 47 counties, a page about each, and the game "find it" | 12 |
| [23](23-moving-rivers.md) | Rivers that move in 3D, with the sound of water, and questions on the way | 8 |
| [24](24-map-games.md) | Colour the map, compare two counties, guess from clues, travel across the country | 12 |
| [00](00-walkthrough.md) | The whole product in one go, before every release and demo | 20 |

## What to report

The guide and step number, what you saw, a screenshot, and any red text in the terminal.

## Rules for writing them

- **Every feature ships with its guide, in the same change** (founder, 30 December 2026). It is not done without one.
- Copy [`_template.md`](_template.md) to `NN-feature.md`, add it to the table above, and link it from the
  feature's brief. `tests/features/tooling/manual-guides.feature.test.ts` fails if that is forgotten.
- Write it from the **running app**, not from the brief: walk every step first, and copy the words on the screen.
- Plain English: which screen, what to press, what appears. When a screen changes, its guide changes too.

## The kinds of "nothing on screen", and how to tell them apart

Telling these apart is the most useful thing a tester can report.

| What you see | What it means | How to tell |
|---|---|---|
| A refusal message, **no retry button** | **Refused.** The rule is working | You are signed in as someone not allowed to see it |
| An error message **with a retry button** | **Failed.** A request did not complete | Retry sometimes works; the API log has the error |
| "Nothing here yet" plus what makes something appear | **Genuinely empty.** The load worked | The count shows `0`, not `—` |
| "Not saved on this phone" | **Storage failed.** Progress is only in memory | Private browsing, or a full phone |
| A refusal for something you know you are allowed | **Possibly a stale server.** An old process is still answering | Check for a leftover API process on port 3000 and restart it from the current build. Do not change code to work around it |

## Accounts and setup

There are no fixed test accounts. Create a parent account in the app; use made-up names only, never a
real child's. Use separate browsers (not tabs) to act as two different families, because tabs share
one sign-in.
