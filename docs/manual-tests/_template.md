# «Feature»: how to test it by hand

**What this proves:** «one sentence, in words a parent would use».
**Takes:** about «10» minutes. **Checked against the running app:** «date».

## Start

In a terminal in the project folder:

```powershell
npm run dev
```

Wait for `DuniaLab API on :3000`, then open http://localhost:5173 in a **new private window**. Docker Desktop must be open.

## Steps

Say which screen, what to press, and the exact words that appear.

| # | Do this | You should see | OK? |
|---|---|---|---|
| 1 | «Press **The map is broken!**» | «"1 / 4" and the first question» | ☐ |

Include at least one step with the server stopped or the internet off, if the feature uses them.

## Must not happen

- «What must be refused, lost or leaked never»

## Known, not a bug

- «Deliberate behaviour, so nobody reports it»

Something different? Note the step number, what you saw, and take a screenshot ([how to report](README.md#what-to-report)).
