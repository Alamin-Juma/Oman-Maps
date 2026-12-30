# Camera check: how to test it by hand

**What this proves:** the camera works on a phone, and no picture leaves it.
**Takes:** about 5 minutes. **Checked against the running app:** 30 December 2026.

## Start

In a terminal in the project folder:

```powershell
npm run dev
```

Wait for `DuniaLab API on :3000`, then open http://localhost:5173 in a **new private window**. Docker Desktop must be open.

## Steps

### On this computer

| # | Do this | You should see | OK? |
|---|---|---|---|
| 1 | Press **📷** at the top | "Camera check" and "Nothing is uploaded: the picture stays on this device." | ☐ |
| 2 | Press **Start camera** and allow the camera | "Camera is live" and a moving picture | ☐ |
| 3 | Press **Take picture** | "Captured on this device" and a still picture | ☐ |
| 4 | Press **Retake**, then **Stop camera** | A moving picture, then the camera light goes off | ☐ |
| 5 | Start the camera and press **×** | The panel closes and the camera light goes off | ☐ |

### On a phone

| # | Do this | You should see | OK? |
|---|---|---|---|
| 6 | Stop with Ctrl+C and run `npm run dev -- --phone`. The phone must be on the same Wi-Fi | The terminal prints one or more "On the phone" addresses that start with `https://` | ☐ |
| 7 | Open the address on the phone. If there are several, try each: only the one for your Wi-Fi opens (in Windows, `ipconfig` shows it under "Wireless LAN adapter Wi-Fi"). Accept the warning: Advanced, then Proceed | The app, with the camera panel already open. The warning is expected on a test computer | ☐ |
| 8 | Repeat steps 1 to 5 on the phone, pointing at a printed map | The same, using the back camera | ☐ |

## Must not happen

- The camera light stays on after the panel closes.

## Known, not a bug

- This only checks the camera. Scanning the printed map to make it come alive is not built yet.

Something different? Note the step number, what you saw, and take a screenshot ([how to report](README.md#what-to-report)).
