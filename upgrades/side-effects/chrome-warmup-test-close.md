# Side-Effects Review — Close the warm-up test's browser when its launch times out

**Version / slug:** `chrome-warmup-test-close`
**Date:** `2026-12-18`
**Author:** `echo (Gap Fixes builder session on the Studio)`
**Second-pass reviewer:** `Small Failures (non-author; CONCUR 74339ec1 on r1 b10d8f2e, standing on r2 whose only change is the launch-limit wording it asked for)`

**Change class:** correction — corrects: observed: PR #3861 run on the Studio (tree 0abc76a4, head 9f32002e over 35bcb73b, 18 Dec 2026 16:53:14Z): the plain warm-up test in tests/integration/chrome-cdp-relogin-browser.test.ts failed with chrome-launch-timeout in browser.open, and at run end the leftover reaper killed 7 headless Chrome processes aged 1109 to 1174 s with their profile under the run's temp folder (Ladder Operations 52e0d1ea, 1496902c) — surface: one integration test file and one new unit test

## Summary of the change
Test files only. No product, timeout or browser-coverage change.
1. **tests/integration/chrome-cdp-relogin-browser.test.ts.** In "plain warm-up runs Chrome with no debugging connection...", the automated open() and the still-open refusal now sit in try, with browser.close() in finally. Before, close() ran only after both succeeded, so a launch that timed out left the Chrome it had spawned running. This was the only Chrome-launching test in the file without a finally close. The rest of the test (the http refusal, the plain warm-up, its 5 s floor, the DevToolsActivePort absence check) is unchanged and still runs after close().
2. **tests/unit/chrome-cdp-relogin-failed-launch-close.test.ts** (new). A stand-in Chrome (a shell script that records its pid and sleeps, never writing DevToolsActivePort) makes open() reach chrome-launch-timeout at the constructor's 1 s minimum launch limit (the test passes 300 ms, which is raised to 1,000 ms). The test asserts the process is still alive after the failed open, and gone after close(). No real browser starts.

## Decision-point inventory
None.

## 1. Over-block
None.

## 2. Under-block
The launch timeout itself is not addressed: under that run's load (cpuLoad1 22.9 to 33.0 on 16 cores), Chrome missed its 30 s port deadline, and the file passed its isolation rerun at 16:53:08. That stays a load-timing failure. This change stops its spawned Chrome from outliving the file.

## 3. Level-of-abstraction fit
The defect is in the test: production callers already close in finally (AnthropicReloginBrowserDriver.ts line 376) and on abort (line 229).

## 4. Signal vs authority compliance
Not applicable.

## 4b. Judgment-point check (Judgment Within Floors standard)
None.

## 5. Interactions
The leftover Chrome outlived the file's browser-lane lock (tests/setup/browserLane.ts), which exists so that only one real-Chrome file runs at a time on a machine. So for about 19 minutes it competed with every later Chrome file in that run. Closing in finally restores the lane's one-file-at-a-time guarantee after a failed launch. The file's afterEach profile removal is unchanged.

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

- **Searched:** "leftover chrome", "leftovers-reaped", "orphan chrome", "finally close" and the history of tests/integration/chrome-cdp-relogin-browser.test.ts in merged changes (18 Dec 2026).
- **Found:** #4468 (fc367888) gave real-Chrome test files one shared lock so they never overlap, and #4561 (2f4c5575) mocked the keychain for every test Chrome. None found for a test leaving its Chrome running after a failed launch.
- **Differs:** the lane lock assumed each file's Chrome ends with the file. This closes the one path in this file where it did not.

## Evidence
- Run log .instar/state/local-verify/runs/8cd9342af6433d630d809b0c1b92e83d.log: line 110, isolation rerun of the file passed at 16:53:08; line 120, leftovers-reaped at run end, 7 matched and killed. The main Chrome process was aged 1174 s (started about 16:33:37) with --user-data-dir under /private/tmp/lv-tmp-WQ0LtE/r (cut there by the record). Its helpers were aged 1109 s, started about 65 s later, which fits a Chrome slow enough to miss a 30 s port deadline.
- Kept failures file runs/9f32002e0a0c/.local-verify-failures.json: chrome-launch-timeout at ChromeCdpReloginBrowser.waitForPort (line 1085), from openTcp.
- The record cuts the profile name at "r", so the match to this file's relogin-chrome-profile- prefix is consistent, not proven. The defect in the test stands on reading the code alone: open() spawns Chrome before waiting for its port and does not stop it on failure, and only close() does.
- Launch failure and cleanup bug are separate: the leftover Chrome was started by the failing test, so it cannot have caused that test's own timeout.

## Checks
- Narrow type check on both files with the repository compiler settings: 0 errors.
- Fixed-wait count (scripts/lib/fixed-wait-count.mjs): 0 in the new file; 1 in the edited file, the same as on 7ebf6d92. The new file's 20 ms pid poll is under the 50 ms floor.
- lint-no-direct-destructive on both files: clean.
- Tests not run: the Studio refuses vitest, and no Turns window is booked.
