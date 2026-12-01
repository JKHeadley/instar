# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

Three fixes from the 2026-11-29 Studio freeze investigation (spec: docs/specs/lease-git-off-event-loop.md).

- **Freeze diagnosis (dev agents only for now).** `BlockingIntervalLog` records every completed synchronous git call (`SafeGitExecutor.execSync`/`readSync`) and tmux call (`withSyncOp`). On a timer drift, `SleepWakeDetector` logs one `[blocking] gap diagnosis` line next to its unchanged verdict. The line says how much of the gap overlapped instrumented calls, and names the callers with per-caller totals. Synchronous network git calls also log start and end lines. It is behind the dev-gated `monitoring.blockingDiagnosis` (live on development agents, dark on the fleet until the 2026-12-15 review), and it never changes a verdict or a recovery.
- **Registry merges keep the newest renewal.** `mergeLease` now uses one total order: epoch, then holder, then nonce, then signature. Within one holder at one epoch, the latest re-sign wins, including a deliberately shortened planned-restart window or a tombstone. Before, a same-epoch tie kept the larger signature, which could restore a long window the coordinator had replaced.
- **Session spawns can no longer hang the server.** The four `tmux new-session` calls get a 10 s client wait and a 5 s identity lookup, both enforced with SIGKILL. A slow create whose session carries this spawn's own `INSTAR_SESSION_ID` still succeeds. Anything else throws "tmux session creation unconfirmed after 10 s" into the existing failure handling. Nothing is killed later.

## What to Tell Your User

Starting a session can no longer freeze me: if tmux is slow, I wait at most about 15 seconds instead of indefinitely. When two copies of the record of which machine is in charge disagree, I now keep the newest one. On development machines, I also now write down what I was waiting on whenever I stall, so the next freeze can be explained.

## Summary of New Capabilities

- A freeze diagnosis line in the server log that names which synchronous git or tmux calls overlapped a stall. Development agents only until the 2026-12-15 review.

## Evidence

- `tests/unit/blocking-interval-log.test.ts`:
  - a 44 s gap with a 40 s pull and a 2 s push is diagnosed at 95% with both callers named;
  - thirty 900 ms calls are counted and named by caller;
  - an empty gap reads "unattributed";
  - a full ring reports dropped entries with complete totals;
  - caller labels nest;
  - start and end lines follow the thresholds;
  - nothing records when the gate is off.
- `tests/unit/SleepWakeDetector-blocking-diagnosis.test.ts`: the detector reaches the same verdict with the log on and off, for an idle-CPU gap and for a CPU-busy gap, and the diagnosis appears only when on.
- `tests/unit/mergeRegistry.test.ts`:
  - a shortened window with a higher nonce beats the longer window with a larger signature;
  - a tombstone beats the lease it superseded;
  - three same-epoch records merged in all six orders give one winner.
- `tests/unit/bounded-new-session.test.ts`, against a fake tmux:
  - a slow create carrying this attempt's id succeeds;
  - another attempt's same-name session, a missing session, or a stalled lookup is unconfirmed;
  - a client that ignores SIGTERM still returns within the bound;
  - a non-timeout tmux error keeps today's path.
