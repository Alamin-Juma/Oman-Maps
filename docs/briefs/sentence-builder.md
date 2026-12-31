# Brief: build the explanation from word tiles

**Test it by hand:** [14-sentence-builder](../manual-tests/14-sentence-builder.md).
**For:** the engineer or agent who builds it.
**Status:** **approved by the founder, 1 January 2027** (feature build list, "Sentence builder"; AI plan, capability 2).
**Branch:** `feat/3d-explorer`.

## 1. What we are building

Every mission ends with "explain why". Some children understand but struggle to type or spell. They can now tap word tiles into
a sentence: "Mount Kenya is colder than Mombasa because it is ▢, so the air is ▢." It is shown first; writing it
themselves is one tap away. No AI and no internet.

## 2. Rules you will otherwise break

- Sentences, tiles and right answers live in the **content pack** (`sentence` in an explain question). They are optional: a question
  without one shows the text box, as before. No code knows any sentence.
- Blanks are numbered (`{1}`, `{2}`), because Kiswahili may need them in another order.
- A teacher checks them like everything else: they are in the printed review pack, and changing one changes the content code.
- The same teaching rule as for typing: right, or **one** hint, then the multiple-choice question.
- A finished sentence counts as an explanation for mastery, as the AI plan says ("input modes" of the same check). It is easier than
  writing, so watch the pilot: if children master skills with tiles and then fail the delayed test, this rule changes first.

## 3. Edge cases: every row is a required behaviour

| Case | Required behaviour | Test |
|---|---|---|
| Everything right | "Great explanation!", recorded as an explanation checked on the phone | feature, E2E |
| Something wrong, first time | The hint for the first wrong blank; right tiles stay, wrong ones go back | feature, E2E |
| Wrong again | The multiple-choice question; no second hint | feature, E2E |
| Two tiles fit a blank | Either is right, in either order (farming and fishing) | feature |
| A tile put in by mistake | Tap it in the sentence and it goes back | E2E |
| A blank still empty | Cannot be checked yet | E2E |
| The language changes half-way | The same tiles, in the other language | E2E |
| The question is played again | Tiles in a new order | feature |
| A pack with a missing blank, an unknown tile or hint, or no possible answer | Refused by `npm run validate:content` | feature |
| Closed after a hint and opened again | The hint and the builder are shown again | existing resume tests |

## 4. Contracts touched

Content pack: `ExplainTask.sentence` (optional). Mission session: `answerSentence(tileIds)`, `sentenceTiles()`. The Unity app must add
the same check when it gets explain questions; the feature test's cases are the specification.
