# Brief: private answers

**Test it by hand:** [18-private-answers](../manual-tests/18-private-answers.md).
**For:** the engineer or agent who builds it.
**Status:** **approved by the founder** with the AI plan (D11, option A; routing rules 1 and 2), built 1 January 2027.
**Not decided here:** whether any answer may go to an outside AI at all (D3). It stays off.
**Branch:** `feat/3d-explorer`.

## 1. What we are building

When a child writes an explanation, the phone checks it first. If the phone is satisfied, the words never leave it. If not, they go to
our server for a second look with every name of a child on this phone, every number, and every link and email taken out.

## 2. Rules you will otherwise break

- The child's own text is never changed on the screen, and the phone checks what the child really wrote. Only the copy that leaves is cleaned.
- Names are matched as whole words, whatever the capitals or accents: "Amani" goes, "amanita" stays.
- At most 40 words leave. The child is told before pressing the button; nothing is cut behind their back.
- The server does the same for the names on the account before anything could go to an outside AI. The phone is not trusted to have done it.
- This is less data, not anonymity: a friend's name or a school's name can still be typed. D3 stays open.

## 3. Edge cases: every row is a required behaviour

| Case | Required behaviour | Test |
|---|---|---|
| The phone accepts the answer | Nothing is sent | feature, E2E |
| A name, a number, an email or a link in the answer | Not in the request | feature, E2E |
| A nickname that is also a rubric word ("Coast") | The phone still counts it: it checks the original | feature |
| Nothing is left after cleaning | Nothing is sent; the phone's own answer is used | feature |
| More than 40 words | "Use 40 words or fewer" with the count, and the button waits | E2E |
| No connection | As today: the phone answers at once | existing E2E |
| The server cannot look up the names | No outside AI; the rubric answers | feature |

## 4. Contracts touched

`privateAnswer` in `@dunialab/content`. `POST /v1/explanations/check` is unchanged.
