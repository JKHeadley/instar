# Side-Effects Review — tunnel manager hears the owned connector exit

**Version / slug:** `tunnel-connector-exit`
**Date:** `2026-12-04`
**Author:** `echo (Remote Access, topic 131439)`
**Second-pass reviewer:** `reviewer subagent (session lifecycle / recovery path)`
**Change class:** `Change class: correction — corrects: observed: Mini 2026-12-04, Machine Stewardship: local 200, public 530, no cloudflared process, GET /tunnel says running — surface: the tunnel status stops saying running once the connector has died, and the connector is restarted`

## Summary of the change

Tier 1 (4 source files and 2 test files, about 160 lines of source and 200 of tests, plus the release note, ELI16 and this review; one review round, reviewer's notes folded). `TunnelProviderHandle` gains an optional `onExit(listener)` and a shared `createExitRelay()`; the Cloudflare named provider (token and config-file paths) and the quick provider fire it when the child ends after `start()` resolved. `TunnelManager.watchConnectorExit()` registers at the three handle-adoption sites (Tier-1 start, self-heal switch-back, Tier-2 relay), capturing the connection generation. `onConnectorExit()` ignores a stale or stopped handle, otherwise clears handle, URL and provider, bumps the generation, records a `process-exit` attempt, transitions `active → retrying` or `relay-active → exhausted`, persists, emits `connector-exited`, runs the relay credential rotation when leaving `relay-active`, and calls the existing `scheduleBackgroundRetry()`, resetting the backoff only when the connector had lived at least 60 s. Effort: one review round, first commit attempt.

## Decision-point inventory

- `TunnelManager.onConnectorExit` — add — decides whether an exit report concerns the owned connector (generation and identity check) and, if so, drops the running state and schedules the existing retry. It blocks nothing; it changes what the status reports and triggers recovery.
- `TunnelManager.scheduleBackgroundRetry` — pass-through — already single-flight (`_backoffTimer`), unchanged.
- `TunnelLifecycle` transitions — pass-through — `active → retrying` and `relay-active → exhausted` are existing valid pairs.

---

## 1. Over-block

No block/allow surface. The one refusal is of exit reports that are not about the owned connector (stale generation, stopped manager, or a switch-back in flight). An exit during a switch-back (`self-healing`) is skipped at that moment; the switch-back re-registers on its new handle right after `self-healing → active`, and the relay calls a late listener at once, so a connector that died during the tear-down of the relay is handled then (and the failed-switch path re-registers the restored relay handle).

---

## 2. Under-block

A connector that stays alive but stops serving (process up, edge down) is not an exit and is not caught here; that remains the reachability probe's and the self-heal probe's job. The localtunnel provider has no exit hook and keeps the old behaviour. The exit *cause* is not determined by this change.

---

## 3. Level-of-abstraction fit

Right layer. The provider contract already says the provider "surfaces a stop handle" and the manager owns retry and notification; the handle reporting its own end is the missing half of that contract. Recovery reuses the manager's existing retry, so no second restart mechanism is added. PR 3940 (dashboard restart continuity, open) adds a provider-level `onConfigFileExit` callback on the named provider for its own connector; the handle-level hook here is the general form and 3940 can read it instead. The two touch the same `child.on('exit')` line and will need a one-line rebase, both Echo's.

---

## 4. Signal vs authority compliance

The exit report is a signal from the provider. The manager already holds the authority over its own running state and retry; this change feeds it a signal it lacked. No new brittle check gains blocking authority.

---

## 4b. Judgment-point check (Judgment Within Floors standard)

No heuristic at a competing-signals point: a child exit is a fact, not a judgement.

---

## 5. Interactions

- `stop()` increments the generation before stopping the handle, so the stop-caused exit report is ignored (tested).
- `performSwitchBack` adopts the new handle before stopping the old one; the old handle's report is stale by generation (ignored). If the new handle dies while the old relay is being stopped, the report is skipped during `self-healing` and caught by the second `watchConnectorExit` right after `self-healing → active`; the failed-switch path re-registers the restored relay handle, whose first listener is stale by then.
- `retrying` is now a steady state the manager can sit in for a few seconds with no start in flight; a `start()` issued in that window without a prior `stop()` throws `cannot start: lifecycle in state retrying`, as it already did for `exhausted`. The existing callers (wake probe after `forceStop`, boot) are unaffected.
- A connector that lived at least 60 s is restarted after the base 5 s delay; one that died younger keeps its backoff (5 s, 10 s, … up to 5 min), and the following successful start keeps it too, so a flapping cloudflared is not respawned every few seconds for ever. Each recovery still sends the notifier's existing `retrying → active` "Back online" messages; with the backoff that is at most once per backoff step, and it is the price of not leaving a dead tunnel reported as up.
- `active → retrying` is silent in the notifier by design (routine retry churn); the recovery `retrying → active` sends the existing "Back online" messages, so the owner hears once the link is back, not on every death.
- The relay credential rotation on `relay-active` exit follows the same mandatory-rotation invariant as `stop()`.
- The respawn is single-flight through the existing `scheduleBackgroundRetry` timer guard. Once a connector dying young has used the whole backoff ladder (10 attempts), the post-exhausted 15-minute cadence takes over; that callback now also proceeds from `retrying`, since before this change only `exhausted` could reach it.

---

## 6. External surfaces

`GET /tunnel` and `isRunning` now go false when the connector dies, and come back with a possibly new quick-tunnel URL after the retry; the `url` event fires as it does on any start. A new `connector-exited` event is emitted on the manager (no consumer yet). No files, routes or config change.

---

## 6b. Operator-surface quality

Not applicable: no dashboard, approval or form file is touched.

---

## 6c. Delight the user

Not applicable: no screen is touched.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design: each machine's manager owns its own connector process; the tunnel state file is already per machine. No notice is sent on exit (silent retrying), so no one-voice gating question; the recovery notice is the existing one. No status surface is added; `GET /tunnel` keeps its shape and simply tells the truth.

---

## 8. Rollback cost

A plain revert. No data, config, migration or agent state is involved; the state file keeps its existing format.
