# Brief: the fair-marking check

**Test it by hand:** [20-fair-marking](../manual-tests/20-fair-marking.md).
**For:** the engineer or agent who builds it, and whoever runs the teacher study.
**Status:** **approved by the founder** with the AI plan (D11, option A; the gates are in the product definition), built 1 January 2027.
**Not decided here:** whether children's answers may go to an outside AI (D3), and under which consent real answers are collected. The
tool calls no AI and sends nothing.
**Branch:** `feat/3d-explorer`.

## 1. What we are building

Two teachers mark real answers in a spreadsheet. One command compares a checker with them and says, for each gate agreed before the
pilot, **go**, **fix and retest** or **stop**, and lists the answers it got wrong. It measures the phone's own checker, or results recorded
earlier in a `checker` column.

## 2. Rules you will otherwise break

- **Too few answers is not a pass.** Below 50 answers for a question, 20 in a language or 20 "no" answers, the gate says "not enough yet".
- **A result about the phone's checker is never called evidence about an AI.** The report says which was measured.
- The checker is measured against how well two teachers agree with each other, not against 100%.
- The file has no place for a name: any column we do not know stops the tool. It stays in `marking/`, which is never committed.
- Limits are not rounded into a pass: 89.9% is below 90%.
- The naming of mix-ups is not built, so that gate says "not tested".

Three meanings we had to choose, for the founder and the teacher to confirm: "says understood when the teachers say not" is a share of the
answers the teachers marked **not**; "unsure" answers are left out of agreement and counted in their own gate; the language gap counts in
both directions.

## 3. Edge cases: every row is a required behaviour

| Case | Required behaviour | Test |
|---|---|---|
| A file from Excel: commas, semicolons or tabs, quotes, a byte mark, empty last lines | Read | unit |
| `yes`, `Yes`, `ndiyo`, `1` and `no`, `hapana`, `0` | The same | unit |
| The teachers differ and no agreed mark is given; a question or word we do not know | Every wrong row is listed by its number; nothing is measured | feature |
| A column such as `name` | Refused, with the reason | feature |
| Both teachers gave every answer the same mark | Agreement beyond luck cannot be measured, and it says so | unit |
| The file does not exist | One plain sentence | feature |

## 4. Contracts touched

`markingReport` and `readMarks` in `@dunialab/content`; `npm run marking:check -- <file>`.
