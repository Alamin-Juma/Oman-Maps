# DuniaLab — Feature Build List

Nov 22, 2026 · @Alamin Magoti

Everything under "Build now" is needed for the Term 1 2027 pilot. Everything after it waits until the pilot says go. Companion to the Product Definition and the AI Implementation Plan.

## Build now (pilot MVP)

### 1. Content and curriculum (start this week, with the contract teacher)

- [ ] 6 missions across two parts of Grade 5 Social Studies Strand 1: Elements of a map, and Main physical features in Kenya
- [ ] A rubric for each mission: the concepts the explanation must contain, accepted wording in English and Kiswahili, and one approved hint per missing concept
- [ ] A starter list of about 8–20 named misconceptions (e.g. confusing the map key with the scale, or explaining cold by distance instead of height)
- [ ] 2 offline "Explorer challenges" to do at home
- [ ] English and Kiswahili narration, recorded in advance

### 2. The experience

- [ ] Finish the 3D Explorer and tell "Show river" as the Journey of the Tana, with predict-before-reveal pauses
- [ ] Slice the land: draw a line across the map and see the height profile
- [ ] Tier C (2D/3D web) first
- [ ] Tier B (scan and pop)
- [ ] Tier A (full AR), if the device test supports it
- [ ] The printed A2 Kenya map with a QR code

### 3. The learning loop

- [ ] Mission flow: scan → explore → mission → predict → explain → feedback
- [ ] Sentence builder: word tiles in "because… so…" frames (no AI needed)
- [ ] Free-text explanation box (English, Kiswahili or mixed), at most 2 sentences
- [ ] Mastery engine: fixed rules (e.g. correct on 2 separate days, including one explanation), showing "Practising" or "Mastered"
- [ ] Spaced review that mixes topics over days and weeks

### 4. The AI (one service only)

- [ ] Explanation check: scores an answer as demonstrated, partial, needs support or unsure, using the contract in the AI plan
- [ ] Hint selection: the AI only picks one code from the approved hint bank
- [ ] Misconception tag: the AI only picks from the fixed list
- [ ] Validator plus confidence threshold: anything invalid or below the threshold counts as unsure
- [ ] Multiple-choice fallback: used when the AI is unsure, the phone is offline or the call fails; the text is queued for audit
- [ ] Privacy filter on the phone (strips names and numbers)
- [ ] Safeguarding word list on the phone
- [ ] Audit logging (model version, rubric version, input, output)
- [ ] Weekly teacher review queue

### 5. Parents and teachers

- [ ] Parent account with consent
- [ ] Child profiles on a shared phone, each opened with a picture PIN
- [ ] Weekly parent mastery card: a template sent as a WhatsApp or SMS link, set up as a utility message
- [ ] Basic teacher class table
- [ ] Weekly reteach brief built from mastery data
- [ ] A "practice, not assessment" label everywhere

### 6. Platform

- [ ] Offline-first event queue and sync
- [ ] Downloadable content packs
- [ ] Backend for accounts, consent, sync and reports

### 7. Evaluation (not a screen, but it is required)

- [ ] A golden test set: about 480 real explanations, each marked by two teachers
- [ ] A script that re-runs that set whenever a prompt, rubric or model changes

## Build after the pilot says go

- One phone teaches the class (sharing offline over Wi-Fi Direct) and the full teacher class view
- Spoken explanations, only after a test with real child speech
- Targeted remediation scenes linked to misconceptions
- Two-way parent replies
- Formative practice drafts for teachers to approve
- Colour your own map
- Weather and climate sliders
- Pack editor and studio
- Grade 6, the Grade 7 Africa Explorer for smartboards, and Tanzania and Uganda packs

## Don't build

- An open AI chat for children
- A language model running on the phone
- Anything that generates KNEC school-based assessment items or answers
- AI-written facts shown to a child without a teacher approving them
