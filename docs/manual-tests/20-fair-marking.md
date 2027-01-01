# The fair-marking check: how to test it by hand

**What this proves:** you can find out, with one command, whether the app marks children's explanations as fairly as two teachers do.
**Takes:** about 5 minutes. **Checked against the running app:** 1 January 2027.

## Start

No app, no Docker and no internet are needed. Open PowerShell:

```powershell
cd C:\dev\personal\Oman-Maps
npm run marking:check -- docs/manual-tests/files/made-up-marks.csv
```

The file has 60 **made-up** answers to "Why is it cooler near the top of Mount Kenya?". Its results prove the tool, not the app.

## Steps

| # | Do this | You should see | OK? |
|---|---|---|---|
| 1 | Read the first line of the result | "Measured: the phone's own checker. This says nothing about an AI." and "60 answers" | ☐ |
| 2 | Read the five lines below it | Four say GO. "Names the same mix-up" says NOT TESTED, because that is not built | ☐ |
| 3 | Open `C:\dev\personal\Oman-Maps\marking\marking-report.html` in a browser | The same five results, then 5 answers marked differently from the teachers | ☐ |
| 4 | Look at row 30, "The top is cold because of the snow" | "The teachers said no, the checker said yes". This is the worst kind of mistake: the child is told they understood | ☐ |
| 5 | Open `C:\dev\personal\Oman-Maps\docs\manual-tests\files\made-up-marks.csv` in Excel, delete all rows after row 20, save it as `C:\dev\personal\Oman-Maps\marking\short.csv`, and run `npm run marking:check -- marking/short.csv` | "NOT ENOUGH YET", never GO | ☐ |
| 6 | In `short.csv` change one `yes` under **teacher1** to `no`, save, and run it again | "Nothing was measured", and the row where the teachers differ | ☐ |
| 7 | Add a column called `name`, save, and run it again | 'Column "name" is not allowed' | ☐ |

## With real answers, later

One file for each study, in `C:\dev\personal\Oman-Maps\marking`, with these headings: `question`, `language` (`en`, `sw` or `mixed`), `answer`,
`teacher1`, `teacher2`, `agreed`. Two teachers mark alone, `yes` or `no`, then talk about the ones where they differ. At least 50 answers for
each question, better 80. **Real answers need the parents' consent first, and never a name.**

## Must not happen

- GO with fewer than 50 answers.
- A file from the `marking` folder in a commit: `git status` never shows it.

## Known, not a bug

- It measures the phone's own checker. An AI can only be measured after you decide that answers may go to one (D3).

Something different? Note the step number, what you saw, and take a screenshot ([how to report](README.md#what-to-report)).
