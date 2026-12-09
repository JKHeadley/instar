# Side-Effects Review — real-Chrome test files take one shared lock so they never overlap

**Version / slug:** `browser-test-lane`
**Date:** `2026-12-09`
**Author:** `Echo (Small Failures, helper browserlane)`
**Second-pass reviewer:** Echo (session 'echo', non-author), CONCUR (5c300c1f)

## Summary of the change

Each vitest lane is file-serial inside its own process, but Local Verify runs the integration lane as 2 processes and the e2e lane as 3, beside the unit lane, each with its own TMPDIR. Two real-Chrome files in different processes could therefore start headless Chrome at once on a loaded machine and fail with CDP timeouts, Chrome launch timeouts or empty pages, though each passes alone. No vitest setting spans separate processes, so the fix is a lock file. New `tests/setup/browserLane.ts` exports `useBrowserLane()`: called once at the top of a test file, it takes an exclusive lock in `beforeAll` and releases it in `afterAll`. The lock lives at `/tmp/instar-test-browser-lane-<uid>/chrome.lock` (the temp folder on Windows), deliberately not under `os.tmpdir()`. A dead holder's lock is taken over, a lock this pid already holds is kept, and a live holder past 15 minutes fails the file with its pid. Seven real-Chrome files join the lane (3 lines each). New unit test `tests/unit/browser-lane.test.ts`. Tests only; no product code.

## Decision-point inventory

None in product code. The test harness gains one wait: a real-Chrome file waits for any other real-Chrome file on the machine to finish.

## 1. Over-block

A live stale holder can hold the lane up to 15 minutes, then the waiting file fails naming the pid; it never blocks forever. Up to 7 browser files are serialized across processes, adding a few minutes at most to the slowest shard.

## 2. Under-block

If a sandbox refuses the shared `/tmp` folder, the file falls back to a lock in its own temp folder and runs without serialization for that process: no worse than today. Making that fallback visible is a follow-up dated Fri 11 Dec. Test files that start Chrome without calling `useBrowserLane()` are not covered; the header of `browserLane.ts` says how to join.

## 3. Level-of-abstraction fit

One helper in tests/setup, in the style of `distBuildLock.ts`, called by each real-Chrome file, rather than lane-config changes that cannot span processes.

## 4. Signal vs authority compliance

Not applicable: no authority is involved.

## 4b. Judgment-point check

No judgment point.

## 5. Interactions

The lock folder is per user and intentionally shared across lane TMPDIRs; it holds only a pid lock. vitest runs the file-level `beforeAll` before nested hooks and the file-level `afterAll` after the nested ones that close Chrome, so the lane is held for every browser's whole life. `beforeAll` gets a 15.5-minute timeout because the default hook timeout is 10 s. No existing test asserts on the changed files' text.

## 6. External surfaces

None.

## 7. Multi-machine posture

Not applicable: test harness, host-local by design.

## 8. Rollback cost

Revert the commit. A leftover lock folder in `/tmp` is harmless.

## Screen

The Mac mini screen mbrowser was RED, but the plain-main baseline mbrmain on the Mac mini was RED the same way (Turns 6df2bbef): the Mac mini's background runs cannot drive real Chrome. So this car's real proof is the Local Verify full run in its group.

## Class-Closure Declaration

The class is "real-Chrome test files in separate lane processes overlap on one machine and fail from load, not from a defect". Known members: passkey-page-classes-fixture and passkey-browser-fixture (cdp-timeout on Target.setAutoAttach), chrome-cdp-relogin-browser (chrome-launch-timeout, empty page after Page.navigate). This change closes it for all seven files that start a real Chrome today; files that start no Chrome (scripted fake CDP, injected launchers, string fixtures) are left out on purpose. A side finding in the same class family, not fixed here: `tests/setup/distBuildLock.ts` keys its lock under `os.tmpdir()`, which is per process under Local Verify.

## Second-pass review

**Reviewer:** Echo (session 'echo', a non-author peer session answering the coordinator's request to Scaling the Test Line, not the author's subagent). CONCUR, message 5c300c1f, harm-only, one round: "A killed holder is reclaimed when its PID is dead; a live stale lock times out with the PID rather than blocking forever. The stable /tmp path is per-user and intentionally shared across lane TMPDIRs; it contains only a PID lock. If the shared directory is denied, the fallback is unshared, so serialization is lost for that process, but I found no named real harm under the five-harm bar." Follow-up named by the reviewer: make the fallback visible (Fri 11 Dec).
