# Brief: Tier B feasibility spike (scan the printed map, then open the 3D view, without ARCore)

**For:** the founder or an engineer with the Unity editor and real Android phones. An agent can prepare
files and record results, but cannot run Unity or hold a phone.
**Status:** draft (22 November 2026) → reviewed («date», by the founder) → ready to run.
**Time box:** about two engineering days (weekly plan W2). If it does not fit, stop and report, rather than stretch.
**Branch:** a spike branch chosen by the founder. Spike code is thrown away; only the findings are kept.

The product promises Tier B, "scan and pop", on any Android phone with a camera and about 3 GB of RAM: the
camera recognises the printed A2 map, then a 3D model opens that the child rotates and taps (product
definition, Technology). Nothing has tested whether that works. Founder decision **D2** (device tier scope)
waits on this evidence.

---

## 0. Where older documents are now wrong

| Document | What it says | What is true now | Following the old one would cause |
|---|---|---|---|
| `apps/unity/README.md` | "Tier B ... Not started: week-1 spike" | The spike is W2, this brief | Starting Tier B work before the evidence exists |
| Weekly plan, product definition | Tier B on 80% of pilot phones (a go/no-go gate) | An untested hypothesis | Promising schools a device range nobody has measured |

## 1. What the spike answers

One question with numbers: **can a ~3 GB, non-ARCore Android phone recognise the printed A2 Kenya map
reliably and quickly, and then draw our generated 3D terrain smoothly?** Shape: no product code, no schema,
pack or API change. Output: `docs/engineering/spikes/tier-b.md` (measurements, photos of the setups, licence
notes) and a recommendation for D2.

## 2. Read these first

- Product definition: "Three experience tiers", Tier B row; metrics table ("Does it run?").
- `apps/unity/README.md` and `Assets/DuniaLab/Core/Device/ExperienceTier.cs` (`TierBMinMemoryMb = 2800`).
- ADR-0008 (Unity reuses the generated assets) and `npm run geo:build`'s Unity export
  (`node tools/geo/dist/cli.js unity --to <dir>`: 16-bit RAW heightmaps).
- `content-assets/ke.g5.sst.kenya-explorer/3d/manifest.json`: what the 3D view would load.

## 3. Rules you will otherwise break

1. **No camera image leaves the phone** (CLAUDE.md §4): every candidate must recognise on the device. A
   cloud-recognition SDK is out, whatever its accuracy.
2. **Pin the toolchain before anything else:** the first open of `apps/unity` creates `ProjectSettings/` and
   `Packages/`; record the exact editor version and commit nothing until the founder agrees.
3. **Measure on real phones,** not the editor or an emulator; name each phone model, RAM, Android version.
4. **Use the real print** (or a scale proof of it), under ordinary indoor light, at realistic angles.
5. **Licences are part of the result:** a recognition SDK's price, per-install terms, offline use and
   child-data terms decide as much as its accuracy.
6. **Time box:** two days. A partial answer with honest numbers beats a finished-looking demo.

## 4. What to do, in order

1. Open `apps/unity` in Unity 6 LTS; run "DuniaLab > Install required packages"; record versions. While the
   project is open, apply and compile the three deferred fixes from the first review (findings register):
   **CR82** (`MapAnchor.OnEnable` places trackables already detected), **CR83** (the print target id comes
   from the selected pack's `printTarget.id`, not a Kenya default), **CR84** (`PackageBootstrap`: return
   early while a request is running). These are product code, so they follow the normal test rules.
2. Build three throwaway recognisers on the same scene, the same print and the same phones:
   - **A. OpenCV-based feature matching** (for example ORB + homography) on the device;
   - **B. A licensed on-device tracking SDK** that does not need ARCore (record which, and its terms);
   - **C. The QR code / fiducial already planned for the print**, read on the device, as the simplest baseline.
     Whether "the camera recognises the map" may mean reading a code on it is a product question for D2.
3. Load the Kenya terrain from the Unity export and show it after recognition; measure the frame rate.
4. Record the table in section 5 for every phone and approach.

## 5. Measurements and pass/fail (proposed; the founder confirms in review)

| Measure | How | Proposed pass |
|---|---|---|
| Recognition success | 20 tries per phone: 30-60 cm, up to 45° tilt, indoor light, a creased print | ≥ 90% |
| Time to recognise | From pointing to the 3D view opening | ≤ 3 s median |
| 3D frame rate | Kenya overview and one HD patch, 60 s of orbiting | ≥ 30 fps on a 3 GB phone (product definition) |
| Memory | Peak during recognition plus 3D | No crash or reload on a 3 GB phone |
| App size added | APK difference | Recorded; judged against the content download promise |
| Offline | Airplane mode after install | Works fully |
| Licence | Terms read | Affordable at pilot scale, offline allowed, no image upload |

Phones: at least three representative non-ARCore phones of about 3 GB from the founder's device survey, plus
one 2 GB phone to find the floor. If fewer are available, say so in the results; do not extrapolate.

## 6. Results to hand back

- `docs/engineering/spikes/tier-b.md`: the table per phone and approach, what failed and why, licence notes.
- A recommendation for **D2**: which approach, which phones, and what that means for the "Tier B or better on
  80% of pilot phones" gate. If none passes, say so plainly and what the alternatives cost.
- The pinned toolchain (editor and package versions) for the founder to approve.
- Findings register: CR82-CR84 statuses; ledger entry; weekly plan (W2 reforecast).

## 7. Never do these

| Do not | Because |
|---|---|
| Send camera frames to any server, even for "testing" | No camera image leaves the device |
| Present editor or emulator numbers as phone results | They say nothing about a budget phone |
| Commit `ProjectSettings/` or packages before the founder approves the versions | It pins the whole team |
| Turn the spike into a Tier B build | The decision (D2) comes first |
| Push, or create or switch branches without the founder | A human reviews first |

## Questions for the founder's review

1. Are the proposed pass marks in section 5 the right ones?
2. Which phones are available, and is one 2 GB phone worth including?
3. Is approach C (reading a code on the print) acceptable as "recognising the map" if A and B fail?
