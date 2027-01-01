# Brief: listening to the lessons

**Test it by hand:** [21-narration](../manual-tests/21-narration.md).
**For:** the engineer or agent who builds it, and the voice artists.
**Status:** **approved by the founder** (in the MVP, finding P3, weekly plan W7), built 2 January 2027. No real recording exists yet.
**Not decided here:** who records, and in which accents. No computer voice is used: that would be a product decision.
**Branch:** `feat/3d-explorer`.

## 1. What we are building

A child who reads slowly presses **Listen** beside a question, a hint, the words after an answer, a mission's introduction or a place, and hears
a recorded person read it. One command makes the script for the voice artists and says what is still missing.

## 2. Rules you will otherwise break

- **No recording, no button.** Never a button that does nothing, and never a computer voice in its place.
- **A recording belongs to exact words.** Its file name holds a code of the text, so when a teacher changes a sentence the old recording stops
  being used by itself. A child never hears something other than what is on the screen.
- The words stay on the screen. Sound is help, never the only way.
- Nothing plays by itself. One recording at a time; it stops when the child goes on, changes language or presses **Stop**.
- Recordings are data, in `recordings/<pack id>/`. Code never names a place or a mission. They ship only with a pack the app may offer.
- Mobile data costs families money: 150 kB for a recording, 1 MB for a mission in one language. Opening a mission fetches its recordings
  so they work offline, but not when the phone is set to save data.

## 3. Edge cases: every row is a required behaviour

| Case | Required behaviour | Test |
|---|---|---|
| No recording for these words or this language | No button | feature, E2E |
| The text changed after the recording | Not used; the command names it as old | feature, E2E |
| A file with another name, one that is not sound, or one that is too big | Not used; the command says which and why | feature |
| The recording cannot be loaded | "No sound just now. You can read it." | E2E |
| No connection, mission opened before | It still plays | E2E |
| Next question, other language, or leaving while it plays | It stops | E2E |
| Git LFS files that were not downloaded | Treated as "not sound"; the app still builds | feature |

## 4. Contracts touched

`narrationLines`, `judgeClips`, `recordingScriptHtml` in `@dunialab/content`; `npm run narration`. `narrationKey` leaves the pack schema: it was
never used, and a key beside the text could not notice that the text had changed.
