The scheduler test needed 3 second tries in checks of main since 19 December, and one on 14 December. No change lost its run to it.
The shared test cleanup waits, up to 500 waits of 10 ms (about five seconds), until the programs it killed are gone, and then deletes the folder.
Left out: more deletion retries, any product code, and programs a test ended by itself before cleanup.

# Test cleanup waits for the programs it killed

**Change class:** correction — corrects: observed: scheduler-basic failed at teardown with ENOTEMPTY because the killed mock program could still create its log file while the folder was being deleted — surface: shared test helper tests/helpers/setup.ts

## Summary of the change

Tier 1, tests only. `cleanupTmuxSessions` in tests/helpers/setup.ts reads the process id of every pane it is about to end, ends the sessions as before, and waits until those process groups no longer exist. One regression test is added to tests/integration/scheduler-basic.test.ts. No file under src changes.

## Decision-point inventory

None in the product. The helper decides only when a temporary test folder may be deleted.

## 1. Over-block

A program that ignores the hang-up signal delays one cleanup by up to 500 waits of 10 ms, about five seconds. After that the folder is deleted as before.

## 1b. Simplest robust route

Wait for the writer, then delete. Another deletion retry does not help: Node lists the folder once and afterwards repeats only the last step, so a file that appears after the listing defeats every retry. This was reproduced outside the test runner.

- Waiting for the killed programs prevents the observed failure: keep.
- The limit of 500 waits prevents a test run from hanging on a program that will not end: keep.
- The regression test shows that the old helper returned too early: keep.

## 2. Under-block

A session that the test itself ended before cleanup is no longer listed, so its program is not waited for. A program that leaves its process group is not covered either. The mock program does neither.

## 3. Level-of-abstraction fit

The helper that ends the sessions is the only place that knows which programs it ended. Every test that uses the temporary project gets the repair.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md nothing changes. No gate, block or approval is involved.

## 4b. Judgment-point check

No judgment. The operating system answers whether a process group exists.

## 5. Interactions

The helper now uses the same tmux program that the product detects, for listing and for ending. A test that hides it from the search path no longer skips the cleanup silently. The session list comes from the pane list of the same tmux server. Every session has at least one pane, so the same sessions are found. Names are still matched by the unique folder name.

## 6. External surfaces

None.

## 6b. Operator-surface quality

Not touched.

## 6c. Delight the user

Not applicable: test code only.

## 7. Multi-machine posture

Test code runs on whichever machine tests the change. No state is kept.

## 8. Rollback cost

Revert the commit. No data is involved.

## Self-action

The wait ends when the programs are gone, or after up to 500 waits of 10 ms, about five seconds. The waits are counted because a test may have replaced the clock. The regression test's own program ends by itself after about ten seconds.

## Related work

An earlier repair of the same test waits for spawns in flight and removes every session of the project. Neither step waits for the ended program itself.

## Seen before

- **Searched:** "ENOTEMPTY" and "scheduler-basic" in the test log since 14 December, "ENOTEMPTY" in the commit messages, and the history of tests/helpers/setup.ts, tests/integration/scheduler-basic.test.ts and the folder removal helper
- **Found:** second tries on 2026-12-14, 2026-12-20, 2026-12-21 and 2026-12-22, each with the same message about the project folder itself. By 2026-11-18 (#3479) the test already waited for spawns in flight and the removal helper already retried ten times
- **Differs:** those steps wait for work inside the test process or repeat the last deletion step. This one waits for the separate program that writes the file

## Evidence pointers

A small check outside the runner starts a real tmux session whose program first creates its log while it is ending, then runs the helper and the same folder deletion. With the old helper 39 of 50 tries failed with the same message, and the file left behind was the mock program's log. With the new helper 0 of 50 failed. An earlier form of the check without tmux failed in 22 of 50 tries. The independent screen runs the changed file and the other users of the mock program.

## Constitutional review

The advisory raised two points. The first was the loop in the regression test, which had no end of its own; it now has one. The second was that the folder is deleted after about five seconds even if a program is still running. That is on purpose: without a limit one stuck program would hang the whole test run. In that case the deletion behaves as it did before this change, and a leftover file still fails the test visibly.

## Class-Closure Declaration

unbounded-self-action: n/a. The only loop is a wait with a fixed limit in test code.

## Second-pass review

**Reviewer:** Operations

Verdict: PASS on the corrected version, by reading the code; Operations did not repeat the trials. The first version was sent back with three corrections, all made: one resolved tmux program for listing and ending, cleanup of the regression test in every case together with a loop that ends by itself, and a wait that does not depend on a clock. Operations confirmed that the wait ends whatever a test does to its clock, and that only programs still in the ended pane's process group are covered.
