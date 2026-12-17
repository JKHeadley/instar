# Side-Effects Review — The self-violation-signal test removes its folder only after the server's record settles

**Version / slug:** `self-violation-teardown-settles`
**Date:** `2026-12-16`
**Author:** `echo (Small Failures builder session on the Studio)`
**Second-pass reviewer:** `Increasing Throughput (non-author; two holds on earlier versions, CONCUR on 4bfc73bf)`

**Change class:** correction — corrects: observed: PR #4739 run 933deec0 on head 4b9b1a92 over 64311b97 (16 Dec 2026), integration-1: tests/integration/self-violation-signal.test.ts "GATED: feature fully OFF → /corrections 503 and message still delivers" failed with ENOTEMPTY, rmdir of the test folder's .instar/state, during teardown — surface: one integration test teardown and one route-start record unit test

## Summary of the change
Test files only. No production code or timing changes.
1. **tests/integration/self-violation-signal.test.ts.** afterEach is async:
   - it captures the server's actual route-start record before stop() clears the field, then awaits server.stop();
   - it awaits the record's idle() and requires stats to show state 'off', inFlight 0 and queued 0;
   - it removes the folder only after that.
   It fails explicitly if the record is missing (both fixture configs turn it on), so a drift cannot silently drop the check. A failed stop() or an unsettled record fails the hook before the removal and no error is masked. A hook time-out fails the test but does not cancel the hook, so a late settle can still reach the removal; no folder preservation is promised for that case. The test never stopped its servers before.
   The config fixture drops agentName, which is not an InstarConfig field and is read nowhere (the agent name comes from projectName). That fixes the TS2352 error present on 64311b97 without a wider cast. Every test assertion is unchanged: POST 200, delivered text, GET 503 and the record checks.
2. **tests/unit/route-start-record.test.ts.** New case: with the open held by an injected file system, close() leaves idle() pending. Releasing the open resolves idle(), the late descriptor is closed, and no pre-fill write is issued. This is the behaviour the teardown relies on.

## Decision-point inventory
None.

## 1. Over-block
None.

## 2. Under-block
None.

## 3. Level-of-abstraction fit
The test owns its folder, so the test waits for the writer it started. Production stop() timing stays as it is: a general shutdown wait would add delay before other shutdown limits and could not settle the race at a time-out.

## 4. Signal vs authority compliance
Not applicable.

## 4b. Judgment-point check (Judgment Within Floors standard)
None.

## 5. Interactions
- Each test now pays for a real stop() before removal: normally milliseconds.
- The route-start record stays on in both fixture configs, so its lifecycle is still exercised here. tests/e2e/route-start-record-alive.test.ts still covers on, off and stalled requests.
- Other writers were checked for this config and ruled out:
  - authCallerRecord.stop flushes synchronously;
  - the fully-off branch exits before the correction imports;
  - the post-response handlers write outside state/ or are off.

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

- **Searched:** "self-violation-signal", "ENOTEMPTY", "route-starts.log" and "routeStartRecord" in the failure records (likely-failing.json, flaky-history.json, line-episodes.json), kept-failed.json and merged changes (16 Dec 2026).
- **Found:** only this one occurrence, run 933deec0 on 16 Dec 2026 (likely-failing.json); flaky-history.json and line-episodes.json have no entry for the file.
- **Differs:** first occurrence. The test now waits for the writer it started and checks it settled; there is no retry and no longer sleep.

## Evidence
- .worktrees/.verify/reports/4b9b1a92e971/integration-1.json (933deec0): ENOTEMPTY, rmdir '<tmp>/sv-int-*/.instar/state', from rimrafSync inside SafeFsExecutor.safeRmSync in the test's afterEach.
- Static trace: the RouteStartRecord constructor runs openAsync (mkdir, then rename to .prev, then open 'w'). close() during 'opening' returns at once, and the open callback still creates the file, then closes it. idle() after close() resolves only once the open has settled and nothing is in flight. It also resolves when a failed write turns the record off with another write out, which is why the stats are checked.
- The fully-off case makes two requests (a POST and a GET) and has no explicit settle wait before teardown. The other cases in the file either poll (a poll can succeed at once) or, in one case, sleep 120 ms first. How long the open took in the failed run is not known.
- The ENOTEMPTY fits this writer. The run did not keep the folder, so that it was this writer alone is not proven.

## Checks
- The second-pass reviewer held a first version that made production stop() wait (bounded at 5 s): it added delay before other shutdown limits, and its time-out could still lose the race. A second hold asked the teardown to require the record rather than skip the check when it is absent. This version is test-only and requires it.
- narrow-typecheck on the two files: 0 errors, 0 in imports, 0 global (the TS2352 error present on 64311b97 is fixed).
- Fixed-wait ratchet: 1 in self-violation-signal (the pre-existing 120 ms) and 0 in route-start-record, the same as 64311b97.
- git diff --check clean.
