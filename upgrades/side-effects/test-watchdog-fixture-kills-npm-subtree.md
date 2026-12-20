# Side-Effects Review — The Watchdog Progress E2E Takes Its Whole npm Fixture Down

**Version / slug:** test-watchdog-fixture-kills-npm-subtree
**Date:** 2026-12-19
**Author:** Echo, Small Failures (Chief of Staff d005a01d; source and timing by Scaling 29f83187; mechanism reproduced on the Studio by Scaling 67740173)
**Second-pass reviewer:** to be named after the non-author review
**Change class:** capability — ladder: not applicable: no config flag, the watchdog progress e2e gives its npm fixture's burner its own stop on owner loss and a pid record, and checks no fixture process outlives the file

## Summary of the change

tests/e2e/watchdog-test-runner-progress-alive.test.ts, first describe block (Ladder Operations e9a0f45a asked for the early-parent-exit path):
- **The burner controls its own lifetime.** The fixture's `vitest` bin burns CPU for BURN_MS (150 s), as before. It now notes its parent (its owner) first and exits at once if that is already pid 1, so an already orphaned burner never runs. Only then does it write its own pid to the private fixture folder (burner.pid); that file is also its ready signal. It exits as soon as its parent changes, checked every 65,536 loop turns. So a burner reparented after npm dies stops by itself, even when no teardown runs.
- **Teardown runs every step, then reports.**
  - It lists npm's descendants from `ps -axo pid=,ppid=` while npm is alive.
  - It adds the burner's recorded pid only when ps shows that pid running a command that names this file's private folder (the identity check). A pid that is still present but whose command ps cannot read is reported as an error and never signalled.
  - It SIGKILLs each pid; ESRCH is accepted, and any other error is collected.
  - It waits for npm's close (bounded at 5 s, as before), then up to 5 s for every pid to answer ESRCH. Only ESRCH counts as gone.
  - It removes the folder. Then it throws any collected errors together, and fails on any survivor.
  - A ps failure or a kill error no longer skips the remaining steps.
- **New case:** 'the burner stops by itself when its owner exits first, with no teardown'. A shell starts the same burner in the background, waits (bounded, 10 s) for its ready signal, then exits. The case asserts that the reparented burner is gone within 5 s. If the case fails, the burner is killed only after the identity check, and an unreadable identity fails the case.
- **New case:** 'a burner that starts already orphaned refuses to run'. A subshell blocks on a named pipe, and its parent shell exits. Once the subshell's parent is confirmed as pid 1, the pipe is released (non-blocking open, so a missing reader throws instead of hanging), and the subshell execs the burner. The case asserts that the burner exits within 5 s without writing its ready signal.
- **Unchanged:** the watchdog's own assertions, the npm subtree and its process group (nothing is spawned detached), and the second describe block (the git pre-push fixture).
- No timeout or src file changes. The new case's own waits are bounds on a signal, not sleeps.

Evidence: Scaling matched the M5 e2e-2 leftover to this fixture by source and timing (29f83187) and reproduced the mechanism on the Studio (67740173): after npm was killed, the burner had parent 1 until it ended by itself. A plain-node probe on the Studio of the new burner (no test runner) showed both paths. Early exit: the burner was gone 52 ms after its shell exited. Orphan: the subshell's parent was 1, the burner was gone after 28 ms, and it wrote no pid file. A writer with no reader gets ENXIO.

## Decision-point inventory

None.

## 1. Over-block

None.

## 2. Under-block

The burner starts no processes. If its parent is replaced by something other than a new parent (an unusual subreaper), the pid record still lets teardown find it.

## 3. Level-of-abstraction fit

The test's own teardown.

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

Teardown signals only pids whose parent chain leads to the npm child this file spawned, plus the burner's recorded pid after its command is checked against this file's private folder. The fixture stays in the runner's own process group (nothing is spawned detached).

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not a verifier change.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** this file's subtree walk.
- **Found:** agedSnapshot already walks parent links from the npm child.
- **Differs:** teardown uses the same walk to kill the subtree.
