# Brief: the parent's weekly card

**Test it by hand:** [16-weekly-card](../manual-tests/16-weekly-card.md).
**For:** the engineer or agent who builds it.
**Status:** **approved by the founder, 1 January 2027** (product definition, step 7; AI plan, capability 6, as a template with no AI).
**Not built, on purpose:** sending it automatically. That needs a chosen SMS or WhatsApp provider and the parent's agreement to messages.
**Branch:** `feat/3d-explorer`.

## 1. What we are building

The weekly report becomes a card a parent understands at once: what was mastered, one thing to help with, and **one three-minute activity
to do together**. A "Share" button hands the text to WhatsApp, SMS or any app the parent chooses.

## 2. Rules you will otherwise break

- It says plainly that this is practice in the app, **not a school assessment**.
- The shared text has **no child's name**: it can be forwarded. Nothing is sent until the parent chooses where.
- The activity is written in the content pack (`skills[].homeActivity`) and checked by the teacher. No AI writes any of it.
- One activity, not a list: first a skill that needs support, then one being practised, then one mastered this week, then the first skill.
- It counts skills and days, never minutes.

## 3. Edge cases: every row is a required behaviour

| Case | Required behaviour | Test |
|---|---|---|
| Nothing done this week | Says so without blame, and still gives an activity | feature, E2E |
| Answers still waiting on the phone | Says the card does not include them yet, and to press "Sync now" | E2E |
| A pack without activities | The card without that part | feature |
| The phone cannot share | The text is copied, and the app says so; if that fails too, the text is shown to copy by hand | E2E |
| Swahili | All of it, shared text included | feature |

## 4. Contracts touched

`GET /v1/profiles/:id/report` gains `activity` (`{ skillId, text }` or `null`).
