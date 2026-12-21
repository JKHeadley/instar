# Side-Effects Review — the lifecycle test's ultracode wait polls at its normal pace and says how far the spawn got

**Version / slug:** `lifecycle-ultracode-wait`
**Date:** 2026-12-20
**Author:** Echo, Small Failures (on Chief 3b9bad2f, Studio Turns cb64be5d, Ladder Operations 1d401ee5)
**Change class:** correction — corrects: observed: the lifecycle test's ultracode case timed out twice on 20 December (Studio main 27e1199a, M5 #4876), and its wait passed a label where the poll interval goes, so it polled about every millisecond — surface: one end-to-end test
**Second-pass reviewer:** Ladder Operations (see below)

## Summary of the change

Tier 1: one test file, undone by a revert. Test-only.

- The label string is removed from the waitFor call, so it polls every 100 ms (the helper's default) instead of about every 1 ms. The wait (5000 ms asked, 15000 ms at load scale 3) and the check (both 'ultracode' and the prompt in the stand-in's log) are unchanged.
- On a timeout the test still fails, with a message that leads with the stage reached: how long since the 201, whether the log exists and which of the two strings it holds, and the session's recorded status. The original timeout text follows.

Nothing is retried, no limit is raised, no assertion changes.

**Measured:** (1) Two failures, the same message "waitFor timed out after 15000ms (asked 5000ms, load scale 3)" at lifecycle.test.ts:282: the Studio's check of main 27e1199a on 20 Dec (its isolated retry passed at 10:39:39 PT) and #4876's full run on the M5 on 20 Dec (01:48:02Z). Both ran inside the whole end-to-end lane (797 files in that lane across its shards; not that many at once). Run alone, the file passed (two isolated runs on the Studio). (2) It is in 1 of the Studio's 1,492 run logs since 20 Nov, plus the M5 run. (3) The call was waitFor(check, 5000, 'ultracode-prefixed prompt to reach mock Claude'), but waitFor's third parameter is the poll interval in milliseconds; setTimeout given that string fires after 1 ms (checked in node). So the test re-read the log file about every millisecond for up to 15 s, in the same process as the server under test. (4) Of the 324 waitFor calls in the 57 test files that use this helper, this is the only one with a non-number interval or timeout (parsed with TypeScript).

**Not known:** why the stand-in's log lacked the two strings within 15 s. The 1 ms polling is a defect, but nothing shows that it caused the timeout. This change records the stage the spawn reached, so the next timeout says it.

## Decision-point inventory

None added or changed.

## 1. Over-block

None: no check is added.

## 2. Under-block

None: the same check fails on the same condition.

## 3. Level-of-abstraction fit

The one test that has the misplaced argument; the shared helper is unchanged.

## 4. Signal vs authority compliance

Test-only.

## 4b. Judgment-point check (Judgment Within Floors standard)

None.

## 5. Interactions

The failure path reads the stand-in's log and the server's session state once. It runs only when the wait has already failed.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

None: tests only.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** the Studio's run logs since 20 Nov and the verify log's run details for this case; every waitFor call in the tests for the same misplaced argument
- **Found:** 2 timeouts, both on 20 Dec, on two machines; 1 misplaced argument in 324 calls
- **Differs:** measures the stage instead of lengthening the wait

## Second-pass review

**Reviewer:** Ladder Operations (non-author). The answer on this commit is recorded in the pull request's description.
