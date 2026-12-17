# Side-Effects Review — The recovery installation tests record setup and cleanup time by part

**Version / slug:** `recovery-setup-part-timing`
**Date:** `2026-12-16`
**Author:** `echo (Small Failures builder session on the Studio)`
**Second-pass reviewer:** `Increasing Throughput (non-author; narrow hold on f76ddd2c, CONCUR on edd327c0; its note on error identity applied after)`

**Change class:** correction — corrects: observed: in Local Verify runs 933deec0 and e3144a79 (16 Dec 2026), the four recovery-installation integration files took the top four integration timings, and most of their setup time lay outside the measured slot work, with no field to say where — surface: test timing metadata in four integration tests and their shared helper

## Summary of the change
Test files only. Timing only.

1. **tests/helpers/phaseTiming.ts** gains `timePart(task, name, fn)` and `timePartAsync(task, name, fn)`. Each runs `fn` exactly once and adds its time to `task.meta.partTiming[name]` as `{ count, ms }`, summing repeated calls; it records also when `fn` throws. Only the clock reads and the metadata write are guarded. A clock that throws, gives no finite number or runs backwards skips the sample, and so does a metadata write that fails (for example, a frozen map). So timing can never replace `fn`'s own result or error, or turn a success into a failure.
2. **The four tests/integration/recovery-installation-*.test.ts files**, the same four edits in each:
   - `stageRuntime` (now a wrapper around the unchanged `stageRuntimeFiles`) records each copy: as `stageInstalled` for the installed copy made in setup, and as `stageUpdate` for every other copy, all made in a test body;
   - `enrollment.prepare()` is recorded as `enrollmentPrepare`, which includes the slot work done inside it (slot work stays reported separately in `slotTiming`);
   - the folder removal in afterEach is recorded as `cleanup`;
   - beforeEach notes the current task so the copies are recorded against it.
3. **tests/unit/phaseTiming.test.ts**, new cases for the helper:
   - sums and separate parts;
   - recorded on throw, with the error passed on;
   - phaseTiming unchanged;
   - a throwing first clock read, a throwing last clock read and a frozen parts map. In each of these, synchronous and asynchronous results and errors come back as the identical object, the part runs once, and the sample is skipped;
   - a backwards or non-numeric clock is skipped.

Expected counts per full run: `stageInstalled` 17, once for each of the 17 tests' setup. `stageUpdate` 4, the four body copies (two in recovery-installation-lifecycle, two in recovery-installation-update-lifecycle). `enrollmentPrepare` 17 and `cleanup` 17.

Unchanged: the real isolated homes, every assertion, slot verification and reuse, the cleanup itself, the timeouts and the test order. Nothing new is shared between tests. The Vitest JSON reporter already copies each task's `meta` into its result, so no new collection is needed.

## Decision-point inventory
None.

## 1. Over-block
None.

## 2. Under-block
None.

## 3. Level-of-abstraction fit
It extends the existing setup/body timing helper and the field the report already carries.

## 4. Signal vs authority compliance
Not applicable.

## 4b. Judgment-point check (Judgment Within Floors standard)
None.

## 5. Interactions
- `cleanup` is recorded in afterEach after the body time is taken, so body time does not include it, as before.
- A copy or prepare that throws is still recorded and its error reaches the test unchanged.

## 6. External surfaces
None.

## 6b. Operator-surface quality (Operator-Surface Quality standard)
None.

## 7. Multi-machine posture (Cross-Machine Coherence)
None.

## 8. Rollback cost
Revert.

## Migration parity
None.

## Seen before

- **Searched:** the phaseTiming and recoverySlotReuse helpers and the four recovery test files on main 64311b97, and the cost notes for runs 933deec0 and e3144a79 (16 Dec 2026).
- **Found:** setup and body time (phaseTiming, added 2026-12-11 in e94cc787) and slot builds and reuses (slotTiming, added 2026-12-13 in 12db18a4) were recorded; nothing split the rest of setup or measured cleanup.
- **Differs:** four named parts are now recorded inside those phases.

## Evidence
- Cost notes for 933deec0 and e3144a79: across the four files, setup was 396.4 s on 933deec0, of which 269.6 s lay outside slot preparation. On e3144a79, "Other setup" per file was 53.52 s to 210.49 s. Each file also had a remainder outside both measured phases: 17.5 s to 60.9 s on 933deec0, and 35.71 s to 135.4 s on e3144a79.
- Copies counted from source: one `stageRuntime('installed')` in each file's beforeEach; body copies `launchd-removal-race` and `updated-entry` (recovery-installation-lifecycle), and `updated` and `broken-update` (recovery-installation-update-lifecycle).

## Checks
- narrow-typecheck on the six files: 0 errors, 0 in imports, 0 global.
- Fixed-wait ratchet: 0 before and 0 after in each of the five test files.
- The helper's unit cases were run outside the test runner with a stand-alone driver, with matching results, including the fault cases: identity true for all four calls under each fault, 4 calls, sample skipped.
- git diff --check clean.
- Not run by the author: the test files themselves. They run only in Turns' screen.
