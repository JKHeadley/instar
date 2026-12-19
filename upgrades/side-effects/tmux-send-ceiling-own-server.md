# Side-Effects Review — the send-keys ceiling receiver runs on its own tmux server and retries once if it exits at start

**Version / slug:** `tmux-send-ceiling-own-server`
**Date:** `2026-12-18`
**Author:** `echo (Small Failures builder)`
**Second-pass reviewer:** `Scaling the Test Line (non-author)`

**Change class:** correction — corrects: observed: on 18 Dec 2026 the #4759 Studio run 8447a96c (head a61fc1d4 on 8bb3a9fb) failed in one test, tests/integration/tmux-literal-send-ceiling.test.ts:52, where the receiver's tmux new-session on the lane's shared default server reported "server exited unexpectedly" before any measurement, and the run's 45 minutes were lost — surface: one integration test file (its receiver setup and cleanup)

## Summary of the change
Test file only: tests/integration/tmux-literal-send-ceiling.test.ts (+52/-23). No product change.
1. Each receiver start gets its own tmux server (shortTmuxSocketPath from tests/helpers/shortTmuxSocket.ts, inside the run's TMUX_TMPDIR, so the leftover reaper still finds it; tmux -S) and its own folder for the ready and output files.
2. A start that fails with "server exited unexpectedly" is retried once on a fresh socket and folder, so a retry never sees the first attempt's ready byte or shares its output file.
3. Every send-keys targets that socket; afterEach runs kill-server on each of the file's sockets with a 5 s bound.
4. No retry for send failures; the probes and assertions are unchanged.

## Decision-point inventory
None.

## 1. Over-block
None.

## 2. Under-block
One retry only, and only for a server that exits at start; any other start failure, a second exit, or a receiver that never becomes ready still fails.

## 3. Level-of-abstraction fit
The defect is in the test's setup: it used the lane's shared default tmux server while three other real-tmux tests already use the private-socket helper.

## 4. Signal vs authority compliance
Not applicable.

## 4b. Judgment-point check (Judgment Within Floors standard)
None.

## 5. Interactions
The private socket sits inside the run's TMUX_TMPDIR, so the run-end leftover reaper still covers it; afterEach stops each server itself.

## 6. External surfaces
None.

## 6b. Operator-surface quality (Operator-Surface Quality standard)
None.

## 7. Multi-machine posture (Cross-Machine Coherence)
None: one test file, no effect on any machine's running agent.

## 8. Rollback cost
Revert.

## Migration parity
None.

## Seen before

- **Searched:** tmux socket and "server exited unexpectedly" records, and the history of tests/integration/tmux-literal-send-ceiling.test.ts (18 Dec 2026).
- **Found:** 2026-12-12 (#4659, short tmux socket), the private-socket helper three other real-tmux tests use. None found for this test's shared-server start failure.
- **Differs:** this moves this test onto that helper and allows one retry when its server exits at start.

## Evidence
- #4759's Studio run 8447a96c (head a61fc1d4 on 8bb3a9fb) failed at tests/integration/tmux-literal-send-ceiling.test.ts:52, "server exited unexpectedly", before any measurement.
- Micro screen tx2m on the Mini: integration 3/3, pending 0 (tmux present, so the cases ran), type check rc 0 (receipt scr-tx2m-a8084ab4).

## Second-pass review

**Reviewer:** Scaling the Test Line (non-author), 18 Dec 2026. HOLD 592bad05 on tx1 (its retry shared the ready and output files), fixed in tx2; CONCUR b3c6e8eb. Ladder Operations concurred on the set (a1b1ad80, 5af86886). Chief 6508ec2d/0f5a01d4 ruled the narrow receiver fix only, with no flaky-list entry and no main baseline.
