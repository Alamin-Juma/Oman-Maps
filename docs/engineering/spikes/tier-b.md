# Tier B feasibility spike: results

Brief: [`docs/briefs/tier-b-spike.md`](../../briefs/tier-b-spike.md). Weekly plan W2. Fill this in during the
spike; numbers from real phones only. **Status: prepared 22 November 2026, not yet run** (it needs the Unity
editor and the phones; an agent cannot do either).

## 0. Before you start (about 30 minutes)

```bash
cd /c/dev/personal/Oman-Maps
git status --short                        # a clean tree; work on the spike branch the founder chose
npm install && npm run build
# The Kenya terrain as 16-bit RAW heightmaps for Unity (overview tiles and HD patches):
node tools/geo/dist/cli.js unity --to /c/dev/dunialab-spike/unity-terrain
# The shared mastery rules still pass in C# (no Unity needed):
cd apps/unity/Core.Tests && dotnet test
```

Then open `apps/unity` in Unity Hub with the current Unity 6 LTS editor, run **DuniaLab > Install required
packages**, and record the versions below **before** building anything. Do not commit `ProjectSettings/` or
`Packages/` until the founder approves them.

## 1. Toolchain (record exactly)

| Item                                          | Version |
| --------------------------------------------- | ------- |
| Unity editor                                  |         |
| AR Foundation / ARCore XR Plugin              |         |
| Addressables, URP, Input System, Localization |         |
| Android SDK / NDK / min API level             |         |
| Recognition SDK (approach B) and its licence  |         |
| OpenCV build (approach A)                     |         |

## 2. Deferred fixes from the first code review (apply while the project is open)

These were deferred because Unity code cannot be compiled without the editor (findings register §8).

| Id   | File                                           | Fix                                                                                                        | Compiled? | Tested how? |
| ---- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | --------- | ----------- |
| CR82 | `Assets/DuniaLab/AR/MapAnchor.cs`            | In `OnEnable`, after subscribing to `trackablesChanged`, place every trackable the manager already has |           |             |
| CR83 | `Assets/DuniaLab/AR/MapAnchor.cs`            | Take `printTargetId` from the selected pack's `printTarget.id`; no Kenya default in the component      |           |             |
| CR84 | `Assets/DuniaLab/Editor/PackageBootstrap.cs` | Return early while `_request` is set, so a second click cannot start an overlapping install              |           |             |

## 3. Phones

| #              | Model | RAM | Android | ARCore? | Camera | Notes |
| -------------- | ----- | --- | ------- | ------- | ------ | ----- |
| 1              |       |     |         |         |        |       |
| 2              |       |     |         |         |        |       |
| 3              |       |     |         |         |        |       |
| 4 (2 GB floor) |       |     |         |         |        |       |

## 4. Measurements (pass marks from the brief, section 5; the founder confirms them)

Recognition: 20 tries per phone and approach, 30-60 cm, up to 45° tilt, indoor light, one creased print.

| Phone | Approach          | Recognised (of 20) | Median time to 3D (s) | Overview fps (60 s orbit) | HD patch fps | Peak memory | Crash? |
| ----- | ----------------- | ------------------ | --------------------- | ------------------------- | ------------ | ----------- | ------ |
| 1     | A OpenCV          |                    |                       |                           |              |             |        |
| 1     | B SDK             |                    |                       |                           |              |             |        |
| 1     | C QR on the print |                    |                       |                           |              |             |        |
| 2     | A                 |                    |                       |                           |              |             |        |
| 2     | B                 |                    |                       |                           |              |             |        |
| 2     | C                 |                    |                       |                           |              |             |        |
| 3     | A                 |                    |                       |                           |              |             |        |
| 3     | B                 |                    |                       |                           |              |             |        |
| 3     | C                 |                    |                       |                           |              |             |        |

Pass marks: recognised ≥ 18 of 20 (90%); median ≤ 3 s; ≥ 30 fps on a 3 GB phone; no crash or reload.

| Other                                      | Approach A | Approach B | Approach C |
| ------------------------------------------ | ---------- | ---------- | ---------- |
| APK size added (MB)                        |            |            |            |
| Works in airplane mode after install       |            |            |            |
| Licence: price at pilot scale              |            |            |            |
| Licence: offline use allowed               |            |            |            |
| Licence: no image upload, child-data terms |            |            |            |

## 5. What failed, and why

(Photos of the setups; what the camera saw when recognition failed; anything surprising.)

## 6. Recommendation for D2

- **Approach:**
- **Phones it works on:**
- **What it means for the "Tier B or better on 80% of pilot phones" gate:**
- **If nothing passed:** say so plainly, with what each alternative would cost.

Then: findings register (D2 evidence; CR82-CR84 statuses), ledger entry, weekly plan W2 reforecast.
