# Brief: two Explorer challenges to do at home

**Test it by hand:** [15-explorer-challenges](../manual-tests/15-explorer-challenges.md).
**For:** the engineer or agent who builds it.
**Status:** **approved by the founder, 1 January 2027** (product definition, "Offline missions to do at home", MVP: 2).
**Branch:** `feat/3d-explorer`.

## 1. What we are building

Under the missions, a child finds two things to do away from the phone: draw a map of a room, and make a valley and see where water
collects. Each says what is needed, how to stay safe, and the steps. "I did it!" asks one question about what they saw.

## 2. Rules you will otherwise break

- The words live in the content pack (`challenges`), in both languages, checked by the teacher in the printed review pack.
- Every challenge has a care line. No photos, no location, nothing typed, nothing sent.
- It is practice, not proof: a challenge never changes "Practising" or "Mastered", because nobody saw it done. "Done" is remembered
  on this phone only, for each child, and is deleted with them.

## 3. Edge cases: every row is a required behaviour

| Case | Required behaviour | Test |
|---|---|---|
| No internet | Everything works | E2E |
| The question is answered wrongly | The kind explanation, and it is still done: the child did the activity | E2E |
| Done before | Says "Done", and can be opened again | E2E |
| Another child on the phone | Has their own "Done" | feature |
| A pack without challenges | Nothing is shown | feature |
| A challenge with an unknown skill, a repeated id or a wrong right-answer | Refused by `npm run validate:content` | feature |
