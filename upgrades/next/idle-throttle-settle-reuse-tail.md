<!-- bump: patch -->
## What Changed

The idle throttle settle gate (`monitoring.idleThrottleSettleGate`, on for development agents, off on the fleet) no longer takes its own tmux capture on every idle tick. It now reads the 80-row capture the monitor tick already took, which always holds the decision's window (the last 45 lines of capture text: 44 pane rows plus the trailing newline).

- That extra capture was the only thing the gate ever failed at. It failed when tmux was saturated (the in-flight cap or a timed-out call): on the development agent every `pane-read-failed` row landed inside a burst of indeterminate tmux probes across many sessions. Because the healthy path writes no row, those failures were 100% of the feature's evidence rows, against a harm bar of 5%.
- For the same pane, the decision is unchanged: `nextIdleThrottleAction` looks only at the last `RATE_LIMIT_SETTLED_CAPTURE_LINES` lines, and those are the same lines a 45-row capture returns. Unit tests check both reads give the expected action and the same signature, including the exact window edge. Two runtime differences remain, both disclosed. (1) The sample is taken earlier in the tick, before the awaited permission-resolver, prompt-detector and process checks: normally milliseconds, but each of those is capped only by the tmux call timeout, so under contention the gap can be seconds. If a session resumes inside that gap on the exact tick that crosses 20 s, the gate can hand it off once where the old re-read would have fallen through (the sentinel does not re-read the pane: it sends its notice, backs off, then nudges and verifies). (2) Contention now has one read that can fail and reset a settling throttle's clock (the tick's own capture, via the non-idle path) instead of two, so a throttle that stays on screen reaches its hand-off more reliably.
- The gate can no longer be handed a missing pane from the monitor tick (a failed capture is never read as idle-at-prompt, so the gate is not reached). Its error row stays as a defensive check and now says why (`context.cause: no-tick-capture`) instead of a bare failure.
- The gate's per-tick logic moved into a private method, `idleThrottleSettleTick`, so it is tested directly without tmux.
- One fewer tmux call per idle session per tick while the gate is on.

## What to Tell Your User

Nothing changes for you. A background check that watches for the provider's temporary "slow down" message was making an extra, unneeded request to the terminal system and logging a failure whenever that system was busy. It now reuses what it has already read, so it stops logging false failures.

## Summary of New Capabilities

- None beyond the repair: the gate stops logging false read failures and makes one fewer terminal request per idle session per tick.

## Evidence

- Unit: `tests/unit/idle-throttle-settle-gate-wiring.test.ts` (80-row and 45-row reads give the same decision; held then fired with `rateLimitedAtIdle`; no throttle writes no row; transient throttle never emits; null pane gives one rate-limited error row naming its cause; the monitor tick passes `rawTail` and takes no capture of its own).
- Unit: `tests/unit/idle-throttle-settle-gate.test.ts` (pure decision, unchanged).
- Field evidence before the fix: every `monitoring.idleThrottleSettleGate` row in the development agent's `logs/feature-evidence.jsonl` was `error / pane-read-failed`, each within milliseconds of `indeterminate-probe-kept-session` rows for several other sessions.
- Side effects: `upgrades/side-effects/idle-throttle-settle-reuse-tail.md`.
