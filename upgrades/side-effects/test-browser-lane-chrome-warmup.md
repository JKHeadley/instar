# Side-Effects Review — Tests That Use a Real Browser Warm It Up First

**Version / slug:** test-browser-lane-chrome-warmup
**Date:** 2026-12-19
**Author:** Echo, Small Failures (carried from #4725 per the Chief of Staff, 9d2504ae)
**Second-pass reviewer:** Ladder Operations (see below)
**Change class:** capability — ladder: not applicable: no config flag, the shared browser-lane test setup starts and closes one throwaway Chrome before a real-Chrome file's cases

## Summary of the change

tests/setup/browserLane.ts:
- useBrowserLane()'s beforeAll, after taking the lane, calls warmChrome(). warmChrome starts one headless passkey-mode Chrome on about:blank and closes it, so the cold first start is paid before the file's own cases.
- The hook's budget is unchanged at BROWSER_LANE_WAIT_MS + 30 s. The warm-up gets whatever taking the lane left, less a 5 s margin, capped at CHROME_WARMUP_MS (90 s). With less than 30 s left (10 s to start plus a 20 s cleanup reserve) it is skipped, not attempted.
- One absolute deadline, set when warmChrome is called, covers the whole lifecycle. The start (module load, Chrome lookup, temp profile, create, open) must finish by the deadline minus the 20 s cleanup reserve. The module load is bounded too, and no browser is created once that point has passed. Cleanup ends at the same deadline: it waits out a creation that resolves late, closes the browser, checks that it exited, and removes the temp profile.
- Exit proof: a resolved close() is not taken as proof, because ChromeCdpReloginBrowser.close() does not report whether its child exited. After the close, warmChrome reads the process table (ps -A -ww -o pid=,args=) for any process whose command names --user-data-dir=<the warm-up's private profile>. It polls every 100 ms until none is left or the deadline. A process still there, or a table that cannot be read, gives uncertain, and the profile is then kept, not removed. On Windows the warm-up is skipped.
- warmChrome never throws. It returns warmed, skipped, failed (nothing it may have started is left) or uncertain (a creation or a close did not settle in time, the close failed, or a process still uses the profile).
- On uncertain, beforeAll throws and keeps the lane until the worker process exits (holdUntilTeardown's exit listener releases it then). No other file starts Chrome beside a browser that was not confirmed closed.

tests/unit/browser-lane.test.ts adds twelve warmChrome cases with a fake browser and an injected process check:
- open, close and profile removed;
- no Chrome, or Windows: nothing created;
- too little budget: skipped;
- a failed open still closes;
- an overrunning open is given up within budget and closed;
- a creation that resolves after the start budget is still closed;
- a creation that never settles is uncertain, within budget;
- a stalled close and a failed close are uncertain;
- a close that resolves while a process still uses the profile is uncertain, and the profile is kept;
- a process that leaves the profile after a few checks is waited for, and an unreadable process table is uncertain;
- setup that spends the start budget never creates a browser, and a module load that hangs is bounded;
- a Chrome lookup throw, a temp-folder throw and a synchronous create throw never escape.

No test case's own launch budget or assertion changes. Main's #4780 line (no private lock fallback under LOCAL_VERIFY_SLOT) is kept.

The test change started as #4725's, carried onto current main. #4725's branch is not touched. Ladder Operations' reviews (539e73e0, 7fcc6982) asked for the bounded lifecycle with one absolute deadline, the unchanged hook budget, an exit proof independent of close(), and the uncertain handback, and this revision adds them.

**Comparison on 2026-12-20:** the file whose first case had failed in an earlier full screen ran alone in real Chrome, twice on the base commit and twice with this change. All four runs passed. Case times followed the order of the runs (30.0, 26.8, 21.9 and 21.0 s), so the warm-up is shown harmless there, not faster.

**First full screen on 2026-12-20:** an earlier commit of this change failed one rule, the count of fixed waits in tests: one unit case waited a real 300 ms. All real-Chrome cases that ran passed, including the passkey file above. The warm-up's unit cases now run on a controlled clock, so they hold no real wait and their time limits do not depend on how busy the machine is. No assertion changed.

## Decision-point inventory

None.

## 1. Over-block

None.

## 2. Under-block

A Chrome that is cold for a reason other than first start still fails the first case, as before. A warm-up skipped for lack of budget leaves the file as it was before this change.

## 3. Level-of-abstraction fit

The test itself and its shared setup.

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

Test-only; no src file changes.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not a verifier change.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** the history of the browser-lane setup, and earlier first-launch failures of the real-Chrome files
- **Found:** 2026-12-12 #4000 added a warm-up to one file; 2026-12-14 another file failed its first case at 32.7 s in GitHub's run 49192203639
- **Differs:** moves the warm-up into the shared setup so every real-Chrome file gets it

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Two revisions asked for and made on 2026-12-19; the code passed for focused checks that day. The answer on this commit is recorded in the pull request's description.
