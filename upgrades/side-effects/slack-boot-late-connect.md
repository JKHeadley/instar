# Side-Effects Review — Slack start survives a slow first connection

**Version / slug:** `slack-boot-late-connect`
**Date:** `2026-12-06`
**Author:** `echo (Echo Bugs)`
**Second-pass reviewer:** `independent reviewer subagent started by the Echo Bugs coordinator: Concern raised on 6002e9d3, then Concur on the re-check of 770af9b6 (below)`
**Change class:** `Change class: correction — corrects: CMT-2842 — surface: Slack stays connected after a poor link at restart`

## Summary of the change

Tier 1. Five source files: `src/messaging/slack/SlackAdapter.ts`, `SlackApiClient.ts`, `SocketModeClient.ts`, `src/monitoring/DegradationReporter.ts` and `src/commands/server.ts`, about 190 lines, plus 3 test files. Effort: no spec rounds (Tier 1; the PR is the review surface), one independent second-pass review with four concerns, all fixed before the commit, and one commit attempt planned. Tier reasoning: a plain revert fully undoes it (no state, config or migration), so Tier 1, even though it decides whether Slack runs at all. That floor signal is recorded in the trace.

`SlackAdapter.start()` raced `socketClient.connect()` against a 15 s timer that rejected, never cleared, and left the dial running. A miss threw out of `start()`, and `server.ts`'s catch set `slackAdapter = undefined` for the life of the process. The Socket Mode client, still started, kept dialing. If it later connected, it fed an adapter the server no longer held: the onMessage closures dereference `slackAdapter!`, now undefined. Live evidence: the Laptop restart at 10:10 PT on 6 Dec (server-stderr.log line 4060, 'Slack init failed: Slack Socket Mode connection timeout after 15s'). 35 minutes later /channels still read user-slack 'Agent channel works through Mac Studio 2'. The same event is recorded in Safe Build Updates' laptop-1036-update-gates.log as an unapproved fault.

The change adds `connectWithinBootBudget()`, which returns `connected` or `pending`, always clears its timer, and routes a rejection that arrives after the budget to a handler instead of leaving it unhandled. On `pending`, `start()` finishes normally. The adapter records `_bootConnectPendingSince` and sets `_lastDisconnectedAt`, so the first late connect runs the existing missed-message recovery. It arms a 60 s alarm that reports a `Slack` degradation only if Slack is still not connected. The existing Socket Mode backoff (1 s doubling to a 60 s cap, never giving up while started) does the retrying, so no second retry loop is added. On connect, the pending state and alarm clear, and the bot identity read (`auth.test`) is retried if the boot read failed. A permanent dial error (bad or revoked token) still fails the start, and the abandoned client is now disconnected. A permanent error after the budget is reported. `server.ts` only changes its log line: it says 'Slack starting … not connected yet' instead of claiming a connection.

## Decision-point inventory

- `SlackAdapter.start` boot budget — modify — a missed budget is no longer a start failure, unless the dial reported a permanent error.
- `server.ts` Slack init catch — pass-through — unchanged; it now only sees permanent errors and constructor or wiring throws.
- `Slack` degradation — modify — raised 60 s after a boot miss while still disconnected, or on a permanent error after the budget; no longer raised at the 15 s mark.

---

## 1. Over-block

No issue identified. Nothing new is refused. A permanent dial error was previously *accepted*: `connect()` resolves after a permanent error, so `start()` marked itself started with no connection. It now fails the start, as the catch in server.ts always intended.

## 2. Under-block

- The Socket Mode backoff caps at 60 s, not the 5-minute steady interval in the brief. Retrying faster is intended; it is one `apps.connections.open` call a minute at worst, which Slack's rate limits allow.
- While pending, outbound Slack sends use the Web API and work if the link does. Inbound events wait for the socket, and recovery replays them after it connects. The replay is bounded, as on every reconnect: the latest user message per conversation channel.
- If the Web API is also down at boot, `_selfVerify`, `_backfillChannelHistory` and `_recoverOnStartup` fail as they do today (each already catches). The late connect's reconnect recovery covers the startup-recovery gap from the boot moment onward.

## 3. Level-of-abstraction fit

Right layer. The adapter owns its connection lifecycle, and the Socket Mode client already owns reconnect backoff. Reusing that backoff avoids a parallel retry loop in server.ts. server.ts then needs no restructure: every consumer that captured the adapter at boot (AgentServer `slack:`, /channels, `wireConversationsPointers`, the wake-reconnect hook, the triage and heartbeat wiring) now receives a live adapter object instead of `undefined`.

## 4. Signal vs authority compliance

Compliant. No new gate or block. The change removes a hard failure on a timing signal (a slow link), and keeps the one real authority, a permanent auth error, which still fails the start.

## 4b. Judgment-point check

Not a competing-signals decision point. The only classification is Slack's own `permanent` flag on API errors, which already existed.

## 5. Interactions

- **Safe Build Updates B1 gate:** a candidate boot on a dipping link no longer emits 'Slack init failed' at 15 s. A degradation appears only if Slack is still down 60 s after the boot miss (and then with the new reason text), so a short dip no longer reads as an unapproved fault. A real failure still shows: a permanent error is reported at once; a long outage at 75 s. This change was not built to pass the gate: the gate correctly treats a lasting Slack outage as a fault.
- **Wake reconnect (server.ts ~21611)** now has an adapter to reconnect after a boot miss; before, the hook was skipped because `slackAdapter` was undefined.
- **Stall detection and housekeeping** start at boot as before; they tolerate a disconnected socket.
- **`stop()`** clears the alarm and the pending state.
- **DegradationReporter:** new `resolveFeature(feature, reasonPrefix?)` sets `resolvedAt` on matching open events and persists the mark. `getRecentEvents()` (/health) and `hasDegradations()` skip resolved events, and `getEvents()` keeps the history. Only this change calls it, and only with the exact 'not connected yet' reason prefix, so a different Slack problem is never cleared by a connect. A gate that reads degradations.json sees the `resolvedAt` field; one that ignores the field still sees the event.
- **SlackApiClient:** a new optional per-call `timeoutMs` (an AbortSignal). It is used only for `apps.connections.open` (20 s) and `auth.test` (15 s); every other call is unchanged. An aborted dial is a transient error and goes into the existing backoff.

## 6. External surfaces

Logs: a new 'Slack starting … not connected yet' line and '[slack] Socket Mode connected Ns after a boot timeout'. /channels: user-slack reads this machine's real state (connected or not) instead of falling through to a peer. The degradation reason text is new for this case.

## 7. Multi-machine posture

Machine-local by design: each machine holds its own Slack socket. The fix makes the /channels pool merge truthful. A machine whose boot dial missed now reports its own adapter (not working until it connects, then working) instead of 'not configured', so the merged row stops crediting another machine for a socket this one will own in a minute. No replicated state changes.

**Status surfaces:** /channels user-slack (existing probe, unchanged code); /health degradations (existing reporter).

## 8. Rollback cost

A plain revert, with no state or migration. The adapter holds no new persisted data.

---

## Second-pass review

Concern raised (independent reviewer, on 6002e9d3). The core repair was judged sound: the socket client's own backoff does the retrying, there is one connection and no reconnect storm, and consumers get a live adapter. The Change class line was confirmed. Four items, each resolved before the commit:

1. **The Slack-down report never cleared on connect.** `.report()` events do not self-clear, so /health showed Slack down for up to 30 minutes after it worked. Resolved: the new `DegradationReporter.resolveFeature()` runs on the late connect, scoped to the 'not connected yet' reason. Test: review 1 in tests/unit/slack-boot-connect-budget.test.ts.
2. **A permanent error after the budget left pending set and the alarm armed,** so a revoked token at 20 s was followed by a contradictory 'still connecting' report at 75 s. Resolved: the permanent branch clears both and resolves the still-connecting report before reporting the permanent one. Test: review 2.
3. **Boot could still wait on Slack:** `start()` awaited `auth.test`, and `apps.connections.open` had no request timeout. Resolved: while pending, the identity read runs in the background (it is retried on connect); `auth.test` has a 15 s limit and `apps.connections.open` 20 s, through the new `SlackApiClient` `timeoutMs`. Test: review 3 (start returns at the budget with a hanging auth.test).
4. **(minor) Inbound after a late connect, and recovery.** Tests: review 4 (recovery runs and the identity read is retried on the first late connect), plus the integration test, which now sends an `events_api` message over the late socket and sees it reach the adapter's event handling.

**Concur, re-check of 770af9b6** (same independent reviewer): all four concerns resolved, verified against the code; no new issues. One note: review 4 mocks the missed-message recovery itself (it asserts the late connect calls `_recoverMissedMessages`, not that recovery fetches anything). The recovery body is the existing reconnect path, unchanged by this PR.
