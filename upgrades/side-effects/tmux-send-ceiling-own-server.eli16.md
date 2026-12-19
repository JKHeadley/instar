# A tmux test no longer fails a whole verification run when its tmux server exits at start (plain-English overview)

**Change class:** correction — corrects: observed: on 18 Dec 2026 the #4759 Studio run 8447a96c (head a61fc1d4 on 8bb3a9fb) failed in one test, tests/integration/tmux-literal-send-ceiling.test.ts:52, where the receiver's tmux new-session on the lane's shared default server reported "server exited unexpectedly" before any measurement, and the run's 45 minutes were lost — surface: one integration test file (its receiver setup and cleanup)

## What this is

On 18 December one verification run (for #4759) took 45 minutes and was then lost to a single failure. One test asked tmux, the terminal tool our sessions run in, to start a helper session. Instead, tmux reported that its server had exited unexpectedly, before the test measured anything. That test used the shared default tmux server, while three other real-tmux tests already use a private socket helper (#4659).

## What changes

The test now starts its helper on its own private tmux server, with its own files. If that server exits right as it starts, the test tries once more on a fresh server. Any other failure still fails the test, and the test cleans up its own servers afterwards. What the test measures and checks is unchanged.

## Why it matters

One brief tmux hiccup on a test machine no longer throws away a 45-minute verification run.

## How to undo it

Revert the change. Nothing stored needs repair.

## Seen before

- **Searched:** tmux socket and "server exited unexpectedly" records, and the history of the test file (18 Dec 2026).
- **Found:** 2026-12-12 (#4659, short tmux socket), a short private-socket helper that other real-tmux tests use. None found for this test's shared-server start failure.
- **Differs:** this moves this test onto that private-socket helper and allows a single retry when its server exits at start.

## What to decide

Nothing for the owner.
