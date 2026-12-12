# Side-Effects Review — Disk Steward counts macOS purgeable space

**Version / slug:** `disk-steward-purgeable-aware-free`
**Date:** `2026-12-07`
**Author:** `Echo (Disk Steward session)`
**Second-pass reviewer:** `not required (Tier 1; no gate, sentinel, block decision on messaging, or session lifecycle is changed: this changes the input a monitor reads)`
**Change class:** `Change class: correction — corrects: observed: M5 2026-12-06 13:50, Disk Steward critical and app uploads refused at 48.3 GB statfs free while macOS reported 199-201 GB available for important use — surface: no false "disk nearly full" level or refused app upload on a Mac whose space is held by snapshots macOS frees on demand`

## Summary of the change
Tier 1, 6 files, about 340 lines added (most of it tests), one commit attempt after a fixed import placement. New `src/monitoring/diskSteward/freeSpace.ts` exposes `readFreeSpace(volumePath)`: plain statfs every call, plus a background, cached (10 min), single-flight-per-volume macOS probe of `NSURLVolumeAvailableCapacityForImportantUsageKey` through `/usr/bin/osascript -l JavaScript` (5 s timeout). `wiring.ts` feeds it to the Disk Steward as its `statfs` dependency, and `AppMediaStore.diskSpace()` defaults to it. `DiskSteward` status gains `plainFreeBytes` and `freeSource`. Test-run admission (Local Verify disk admission, with-heavy-turn floors) is not touched and keeps reading plain free space.

## Decision-point inventory
- Disk Steward level (ok / low / critical) — pass-through — same thresholds, now fed the important-usage figure on macOS when fresh.
- App media upload floor — pass-through — same floor, same input switch.
- No decision point is added or removed.

---

## 1. Over-block
Fewer refusals than before, not more. If the probe returns a value lower than plain statfs (seen once in testing), the reader uses the larger plain value, so this cannot newly refuse an upload that plain free space would have allowed.

## 2. Under-block
A Mac whose purgeable space cannot be freed quickly (for example, a snapshot pinned by a running backup) can read healthier than it is for up to ten minutes. Impact: the steward may report ok where it would have said low, and an upload up to the floor may be accepted. macOS frees purgeable space before refusing a write, so the worst case is one slower write, not data loss. Test-run admission deliberately keeps plain free space for this reason.

## 3. Level-of-abstraction fit
Right layer: one shared reader at the measurement point, used by both consumers, so the steward and the upload floor can never disagree (the existing `mediaDiskFloorBytes` sharing already depends on that).

## 4. Signal vs authority compliance
Complies (docs/signal-vs-authority.md). The probe is a measurement, not a decision; existing thresholds keep their authority. A failed or odd probe falls back to the prior behaviour, never to a block.

## 5. Interactions
- Disk Steward cleanup steps key off the level. A healthier level means fewer emergency cleanups on Macs whose space is purgeable, which is intended.
- The MachineMemory/disk alarm scripts outside instar are unaffected.
- No race: the cache is per process, keyed by volume path, and the probe is single-flight.

## 6. External surfaces
GET /disk-steward adds two fields (`plainFreeBytes`, `freeSource`); existing fields keep their names and meaning (freeBytes is the figure the level used). Depends on `/usr/bin/osascript`, which ships with macOS; absence or failure means plain statfs.

## 7. Multi-machine posture
Machine-local by design: each machine measures its own disk. Pool reads of /disk-steward already merge per-machine rows; each row now carries its own `freeSource`.

## 8. Rollback cost
Revert the commit. No state, config or migration is involved; the next reading uses plain statfs.

## Class closure
`unbounded-self-action`: not applicable. The only spawned process is a read-only measurement probe, single-flight per volume, at most once per ten-minute freshness window, with a 5 s timeout, and nothing acts on its result beyond choosing which number to report. It never restarts, retries in a loop, notifies or kills.
