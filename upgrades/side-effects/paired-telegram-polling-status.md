# Side-Effects Review — Telegram polling on paired machines

**Author:** Machine Stewardship
**Second-pass reviewer:** Identity and Security Levels (non-author, polling code and fixtures in 587c7311 for testing)

**Change class:** correction — corrects: observed: on 2026-12-16 a standby could lack a fresh activity report and a cancelled poll start could leave a request running after its pending flag cleared — surface: src/lifeline/TelegramLifeline.ts, src/lifeline/currentPolling.ts, src/messaging/TelegramAdapter.ts, src/commands/server.ts, src/server/AgentServer.ts, src/server/routes.ts

## Seen before

- **Searched:** I searched the polling and standby specifications for “pollingActive”, “poll-active”, “boot hold” and “standby”.
- **Found:** On 2026-11-21, #3630 kept standby startup quiet while preserving emergency restart.
- **Differs:** This correction reports the outcome of startup and tracks requests that are still finishing. It leaves the startup decision alone.

## Summary of the change

An authenticated caller can explicitly request current polling detail on the existing health endpoint. The server reports its startup mode and current Telegram loop separately from the process that usually collects incoming messages.

## Decision-point inventory

The lifeline records a dated observation after startup, at its existing 15-second check and during transitions. Unresolved boot, a pending or cancelled flush, a retiring batch and shutdown make its activity unknown. The server checks the lock identity, process existence, time and format before projecting the sample. The server adapter tracks retiring ticks independently.

## 1. Over-block

A missing producer, unreadable lock, old version, noncompact record, clock discrepancy or sample older than 30 seconds can leave a healthy machine unconfirmed. Missing detail cannot stop polling or take over a lease.

## 2. Under-block

A failed write may leave the last dated observation readable until expiry. Compare the timestamps with current process birth times, verify a recent successful poll on the active machine and check for conflicts. Require explicit inactive status on standby. An enabled loop may be backing off. An inactive adapter alone cannot establish send-only mode.

## 3. Level-of-abstraction fit

The lifeline tracks work through connection cleanup, retries and processing. The server knows its own adapter and resolved startup mode. Each reports only what it can observe.

## 4. Signal vs authority compliance

The sample is separate from the existing control records. No polling, restart, selection or failover decision reads it.

## 4b. Judgment-point check

The operational decision remains with the reviewer. A sample cannot establish uninterrupted service or which bytes are executing.

## 5. Interactions

Paired lifelines replace one small local JSON file. Reads are limited to 1 KiB per record. File access adds synchronous local work. Failed publication does not change retry or control behavior. Older processes can omit the signal.

## 6. External surfaces

Only an authenticated GET /health?currentPolling=1 with a configured credential requests the detail. The response adds process IDs, versions, times, startup mode and polling states. No credentials, message text, process arguments or raw failures are added.

## 6b. Operator-surface quality

Missing or null evidence means unknown. Compare startup versions with installed release records independently. A release can refresh the server while leaving an older lifeline running.

## 7. Multi-machine posture (Cross-Machine Coherence)

Check both machines separately. Require the active machine to be the agreed holder and the only successful poller. Confirm both servers are send-only with their polling loops off. The usual maintenance window can supply the update. No special restart is required for older processes to keep working.

## 8. Rollback cost

A previous build ignores the sample and omits this detail. No migration or control-file restoration is required.

## Conclusion

Ready for testing. This information alone cannot authorize a restart or establish past ownership.

## Evidence pointers

The three current-polling.test.ts files cover record validation and transitions, authenticated access and production wiring. Narrow TypeScript diagnostics passed across the nine changed files. The three test suites await execution.

## Second-pass review

**Reviewer:** Identity and Security Levels

The independent reviewer found that duplicate keys could falsely report standby. They reproduced all ten conflicting inputs in memory and confirmed that the corrected reader rejected each one. Their concurrence covers the code and fixtures for testing. It does not cover a release or a composed group.
