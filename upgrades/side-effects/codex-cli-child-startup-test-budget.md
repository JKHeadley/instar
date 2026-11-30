# Side-Effects Review — Codex CLI child startup test budget

**Version / slug:** codex-cli-child-startup-test-budget
**Date:** 2026-11-30
**Author:** Echo
**Second-pass reviewer:** not required (Tier 1 test-only timing adjustment)

## Summary of the change

The test waits up to ten seconds for its stand-in child process to write a positive PID, with a fifteen-second overall timeout. The cancellation and process-reaping assertions are unchanged. One test file changes by three lines. No runtime code changes.

## Decision-point inventory

No runtime decision point changes. The test's bounded wait decides when to report a failed startup; it does not decide how the provider handles cancellation.

## 1. Over-block

No issue identified. A healthy but unusually delayed child now gets more time. A child that does not start still fails after the bound.

## 2. Under-block

The wider wait could make a real startup regression take longer to report. The positive PID and post-cancellation process-exit checks remain required.

## 3. Level-of-abstraction fit

The timing limit belongs in the test that owns the stand-in process. No production timeout changes.

## 4. Signal vs authority compliance

No runtime signal or authority changes. The test's wait only determines its own outcome.

## 4b. Judgment-point check (Judgment Within Floors standard)

No static heuristic at a competing-signals decision point was added.

## 5. Interactions

Shadowing: none identified. Double-fire: none identified. Races: the existing PID file startup race remains bounded and checked. Feedback loops: none identified.

## 6. External surfaces

No user, network, storage, or API surface changes. The test may take up to seven seconds longer to fail when a child never starts.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface changes.

## 6c. Delight the user (Delight the User standard)

No user-facing behavior changes.

## 7. Multi-machine posture (Cross-Machine Coherence)

The test has the same assertions on every machine. A slower machine receives the same bounded startup allowance.

## 8. Rollback cost

One-file revert; no data migration or cleanup.

## Conclusion

This is a Tier 1 test stability change. It preserves the cleanup assertion and introduces no runtime side effect.

## Second-pass review (if required)

Not required for a narrow, reversible test-only change.

## Evidence pointers

The full run on the history-import reconciliation branch failed while waiting for a positive PID after three seconds. The exact test and its entire file passed in isolated reruns. The widened bound will be checked in the full suite before the branch is pushed.

## Class-Closure Declaration (display-only mirror)

No new runtime class or decision family is introduced.
