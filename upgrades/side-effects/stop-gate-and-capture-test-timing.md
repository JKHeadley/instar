# Side-Effects Review — Stop-gate call-budget and serendipity-capture tests stop depending on wall-clock timing

**Version / slug:** `stop-gate-and-capture-test-timing`
**Date:** `2026-12-11`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: two unit tests that failed under machine load on wall-clock timing — surface: tests/unit/UnjustifiedStopGate-call-budget.test.ts and tests/unit/serendipity-capture.test.ts only`

This is a Tier 1 test-only change and is reversible. The author has not run it, because the coordinator owns the test slots.

## Summary of the change

UnjustifiedStopGate-call-budget: the one case "onProviderSettled fires when the provider call really ends, after a timeout resolved evaluate" now uses its own provider that sets a flag the moment its 150 ms call ends; the callback records that flag. The case asserts the callback has not fired when evaluate returns (unchanged meaning), waits with vi.waitFor for the callback, and asserts the provider had ended first. The 200 ms sleep and the elapsed-time bound are removed. serendipity-capture: runCapture's execFileSync timeout is waitDeadlineMs(10_000) (10 s times the load scale, capped below the test timeout) instead of a flat 10 s, and the patch-file case passes the script's stderr as the assertion message.

## Decision-point inventory

- No production decision point changes. Two test files are the only code touched.

## 1. Over-block

None. Nothing new is refused.

## 2. Under-block

The stop-gate case no longer checks a minimum elapsed time; it checks the stronger property the time stood for (the callback follows the real end of the provider call). A callback fired at the timeout still fails the first assertion. The capture script may now run up to about 30 s before the test gives up, so a script that hangs fails later rather than never.

## 3. Level-of-abstraction fit

Test files only, using the shared tests/helpers/loadScale.ts deadline already used by waitFor.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No: this change adds no signal and no authority.

## 4b. Judgment-point check

None added.

## 5. Interactions

None. No shared helper changes; the two files import an existing helper.

## 6. External surfaces

None.

## 7. Multi-machine posture

None; test files only.

## 8. Rollback cost

Revert the two test files.

## Conclusion

Two load-sensitive unit tests stop depending on wall-clock timing, with their meaning kept.

## Screen

Screened on the Mini by echo-studio-turns: run-555 on union 2b110987edad2123259e45c8d6cc05ce306b1532 (cars 41 + 42 on 3965f5b9), 176 files: 'VERDICT: GREEN-FOCUSED: only the selected files ran and passed. NOT RUN here, owed to the full: none; real-Chrome 0.' tsc 0, lint 0. The changed test files also ran 10 times each in two waves of 5 (union 914fba74; identical files): integration and e2e 10/10, unit 10/10 apart from MacDesktopHostCapture, which fails identically on plain main in that bare repeat harness and passed under the kit in run-555.

## Second-pass review

**Reviewer:** echo-scaling-the-test-line (echo-scaling-the-test-line, a peer session, not the author's subagent). CONCUR, message d16accf1-6547-4641-bfdd-e31b17c274ef, harm-only, one round: "CONCUR on car 41. (1) Yes: a callback fired at the timeout either makes endedBeforeSettled non-undefined before evaluate returns, failing that assertion, or arrives just afterward with false, failing the final toBe(true). The test now checks the contract directly rather than relying on an elapsed-time floor."
