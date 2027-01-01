# Listening to the lessons: how to test it by hand

**What this proves:** a child can press Listen and hear a person read the words on the screen, and there is no button where nobody has recorded them.
**Takes:** about 10 minutes. **Checked against the running app:** 2 January 2027, with a tone as the recording; the Windows recorder was not tried.

## Start: make one recording with your own voice

Open PowerShell:

```powershell
cd C:\dev\personal\Oman-Maps
npm run narration
New-Item -ItemType Directory -Force C:\dev\personal\Oman-Maps\recordings\ke.g5.sst.kenya-explorer
```

It says "0 of 168 recorded" and writes the script for the voice artists.

1. Open `C:\dev\personal\Oman-Maps\review-packs\ke.g5.sst.kenya-explorer-0.4.1-recording-script.html` in a browser. Find
   "Which part of a map tells you what the map is about?". Its file name is `question.m1-t1-title.en.787b319f.mp3`.
2. Read it aloud into **Sound Recorder** on Windows, about 4 seconds, and save it in the folder you just made as
   `question.m1-t1-title.en.787b319f.m4a` (or `.mp3`).
3. Run `npm run narration` again. It says "1 of 168 recorded". If it says "too big", record again at a lower quality in the recorder's settings.
4. Run `npm run dev` and open http://localhost:5173 in a **new private window**.

## Steps

| # | Do this | You should see | OK? |
|---|---|---|---|
| 1 | Press **The map is broken!** | **Listen** beside the question, and nothing plays by itself | ☐ |
| 2 | Press **Listen** | Your voice, and the button says **Stop** until it ends | ☐ |
| 3 | Press **Listen**, then **Stop** before it ends | It is quiet at once | ☐ |
| 4 | Press **Listen**, then at once the answer **The title** | It is quiet at once, and question 2 has no Listen button: you did not record it | ☐ |
| 5 | Press **Exit**, open the mission again with **Start again**, and press **Kiswahili** | No Sikiliza button: there is no Kiswahili recording | ☐ |
| 6 | Press Ctrl+C in PowerShell. Rename your file so that `787b319f` becomes `00000000`, and run `npm run narration` | "the words have changed since this was recorded. Record it again." | ☐ |
| 7 | Delete your test recording | `npm run narration` says "0 of 168 recorded" | ☐ |

## Must not happen

- A Listen button that does nothing, or a computer voice.
- A voice that says something other than the words on the screen.
- Two recordings at the same time.

## Known, not a bug

- **Wait before you pay a voice artist.** The teacher has not approved the words yet, and each changed sentence must be recorded again.
- After you add a recording, stop `npm run dev` and start it again.

Something different? Note the step number, what you saw, and take a screenshot ([how to report](README.md#what-to-report)).
