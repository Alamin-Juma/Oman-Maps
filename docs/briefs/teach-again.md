# Brief: what to teach again

**Test it by hand:** [19-teach-again](../manual-tests/19-teach-again.md).
**For:** the engineer or agent who builds it.
**Status:** **approved by the founder** with the AI plan (D11, option A: "reteach brief"), built 1 January 2027. The twelve warm-ups are an
engineering draft and wait for the teacher, like the rest of the pack.
**Not decided here:** whether an AI may reword it (D3). It uses none.
**Branch:** `feat/3d-explorer`.

## 1. What we are building

Above the class table a teacher sees one thing to teach again: the mix-up behind the questions the class most often misses, and a
five-minute warm-up written in the content pack. And one line about what is going well.

## 2. Rules you will otherwise break

- **It is about the class, never a child.** Nothing is said until three children have tried the same questions, and then only "some" or
  "at least half", never a number or a name.
- **No new data about children.** It reads the right and wrong answers already stored for the class table. We do not store which wrong
  answer was chosen, so the mix-up is the *likely* one, and the screen says so.
- A child counts as unsure when the newest answer to any of those questions is wrong. Practising again and getting it right clears it.
- One mix-up at a time: the one the largest share missed. Two children and a third of those who tried, or nothing is suggested.
- The parent is told about it before a child joins.
- Warm-ups are content. Code never names a skill, and a pack without warm-ups shows no card.

## 3. Edge cases: every row is a required behaviour

| Case | Required behaviour | Test |
|---|---|---|
| Fewer than three children have tried the same questions | "Not enough answers yet" and why | feature, E2E |
| Everybody is right | "Nothing to teach again just now" | feature |
| A child was wrong, then right later | Not counted as unsure; the order the answers arrive in does not matter | feature |
| One child in three is wrong | Nothing suggested: it would point at a child | feature |
| A pack without warm-ups, or an older API | No card | feature |
| A warm-up for an unknown question, or one about another skill | The pack is refused | feature |
| Kiswahili | The whole card | feature, E2E |

## 4. Contracts touched

`warmUps` (optional) in a content pack. `GET /v1/classes/:id/table` gains `teachAgain` and `goingWell`. No schema change.
