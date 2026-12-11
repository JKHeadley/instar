# Side-Effects Review — restart a topic session that dies during startup

**Version / slug:** `startup-death-restart`
**Date:** `2026-12-11`
**Author:** `Echo (helper)`
**Second-pass reviewer:** fresh non-author reviewer helper of Echo Bugs, CONCUR 01:10 PT 11 Dec 2026

## Summary of the change

Studio, 11 Dec 2026 08:15:46Z: the topic session "💽 Disk Steward" exited with code 0, 20 s after an account-swap resume. `completeExitedSession` (src/core/SessionManager.ts) stamped `process-exited-during-startup` and emitted `sessionExited` and `sessionComplete`, never `sessionReaped`. The only `sessionExited` listener (src/commands/server.ts) writes the reap-log row and bumps the start-failure count; it never restarts. The revival queue listens only to `sessionReaped`, and the `injectionDropped` restart needs a pending injection that a swap's startup message does not create. Nothing restarted the session for 43 minutes.

Two changes:

1. New `src/core/startupDeathRestart.ts`: a pure per-topic budget (`StartupDeathRetryBudget`) and `wireStartupDeathRestart`, registered in server.ts right after the existing `sessionExited` listener. On a `process-exited-during-startup` exit of a non-job session bound to a Telegram topic, it schedules a restart through the existing `respawnSessionForTopic` (silent, with a one-line recovery note), after 30 s, then 120 s. A third startup death raises one HIGH attention item (stable id `startup-death-restart-<topic>`) and restarts no more. At timer time it skips if the operator stopped the topic since the dead session started (the shared `_sharedOperatorStopSince` check, unknown read as stopped), if the stand-down registry is enforcing for the topic, or if the topic already has a running session. A handle is disposed at shutdown so no timer fires during teardown. Registered in `src/testing/selfActionRegistry.ts` as `startup-death-restart` (boundK 3, perTargetBoundK 2).
2. `SessionManager.monitorTick`: the startup screen sample is taken before the 15 s grace `continue`, so a session dying between 15 and 20 s keeps evidence. The grace still guards the liveness judgement unchanged; sampling stays one capture per session per tick inside the 120 s window.

Files: src/core/startupDeathRestart.ts (new), src/commands/server.ts, src/core/SessionManager.ts, src/testing/selfActionRegistry.ts, three test files. No file in src/data/stageBCertifiedSet.ts is touched.

## Decision-point inventory

- `wireStartupDeathRestart` sessionExited listener — add — restart or alert on a during-startup self-exit of a topic session.
- `StartupDeathRetryBudget` — add — at most two restarts per topic per streak; success counts only after the session outlives the 120 s startup window; a streak older than 6 h is forgotten.
- Startup tail sampling in `monitorTick` — modify — moved above the grace check; what the grace guards is unchanged.

---

## 1. Over-block

The restart skips when the operator-stop record is not built yet (reads as stopped). That is a short window at boot; the session then waits for the next message as before. A conversation whose stand-down registry is enforcing is skipped, which is correct: the other machine owns it.

---

## 2. Under-block

Only Telegram-bound topic sessions are covered; Slack- and app-only sessions are not restarted by this path (they were not before either). A restart that itself fails to spawn (throws) is logged, and the count is still consumed, so it does not retry that attempt. A session that dies in startup three times within 6 h gets one alert and then waits for a person or a new message, by design.

The success reset is deliberately stricter than "reset on sessionStartSucceeded": a session that reaches its prompt and then dies a few seconds later (as the swap-resumed session may have) would otherwise reset the count on every attempt and loop every 30 s forever. A start counts only if the session survives past the startup window.

---

## 3. Level-of-abstraction fit

The listener sits beside the existing `sessionExited` handler in the composition root and reuses the existing topic respawn, the shared operator-stop check, the stand-down registry and the attention queue. The budget is a pure module, like `codexNeverStartedPolicy.ts`. No new spawn path, and the unbounded `injectionDropped` route is not used.

---

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [ ] No — this change produces a signal consumed by an existing gate.
- [ ] No — this change has no new block/allow surface.
- [x] Other — it is a bounded self-action (restart), not a gate. It never blocks anything; its worst case is two extra restarts and one alert per topic per streak, registered in the self-action ratchet.

---

## 4b. Judgment-point check (Judgment Within Floors standard)

No competing-signals judgement. Fixed bounds on a deterministic exit reason.

---

## 5. Interactions

- `injectionDropped`: if a person's message was waiting, that path restarts at once; at our 30 s timer the topic has a running session and we skip. If that restart also dies, our budget counts it, so the pair stays bounded.
- Revival queue / reaper: unaffected; they do not see self-exits.
- Start-failure tracker: unchanged; our restarts are ordinary spawns that feed it as any spawn does. Repeated startup deaths on the machine still drop it from placement at the tracker's own threshold, and our restarts stop at two per topic.
- Account-swap resume: the restart goes through `respawnSessionForTopic`, which saves the resume id and resumes the conversation.
- `respawnSessionForTopic` kills the tmux name first (already dead, no-op) and registers the new binding.

---

## 6. External surfaces

One new attention item kind (`startup-death-restart-<topic>`, sourceContext `startup-death-restart`). Restarts are silent in the conversation (no "back" notice); the new session receives a one-line note that it was restarted. Log lines prefixed `[startup-death-restart]`. No routes, no config.

---

## 6b. Operator-surface quality (Operator-Surface Quality standard)

Not applicable: no dashboard, approval page or grant form is touched. The one attention item names the session in plain words.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design: the budget is in memory on the machine whose session died. The stand-down check keeps a machine that no longer owns the conversation from restarting it.

---

## 8. Rollback cost

Revert the commit; no state, no migration. In-memory budget only.

---

## Conclusion

Smallest change that closes the named harm (a topic session dead for 43 minutes with nothing restarting it), bounded at two restarts and one alert per topic per streak.

## Second-pass review

**Reviewer:** fresh non-author reviewer helper of Echo Bugs, briefed without secrets, read-only — CONCUR, no named harm (01:10 PT Fri 11 Dec 2026). Checked: at most two restarts per topic then one attention item; a death during a pending restart is not counted; streak resets only after a 120 s survival or 6 h quiet; operator stop and stand-down re-checked at fire time (unbuilt check counts as stopped); live-session check is synchronous right before the respawn, so a swap restore or message respawn makes it skip; no TDZ (bindings declared before the wiring; handle module-level); no test counts captures on the monitor tick; registry bounds and annotation consistent. Notes, none holding: a spawn in progress but not yet listed as running leaves a tiny window; after 6 h a later streak can alert again on the same item id.

**Type-check fix (run-528 RED, 11 Dec 01:19):** StartupDeathEmitter.on now takes a (...args: any[]) => void listener, the same shape as Node's EventEmitter, so SessionManager is accepted. Restacked on main e94cc787. Non-author reader CONCUR 01:22 PT (read-only; checked every use and scanned the full diff for other type errors).

## Class-Closure Declaration

- Defect class: `unbounded-self-action`
- Closure: `guard`
- Citation: `tests/unit/self-action-convergence.test.ts` (enforcement: ratchet)
- How it is caught: startup-death-restart is registered in src/testing/selfActionRegistry.ts. Steady state: at most 2 restarts per topic per startup-death episode (30 s, then 120 s), then exactly one high attention item and no further action; a successful start clears the budget. Settling brakes: skipped when the topic already has a live session, the operator stopped it, the conversation stands down to another machine, or the server is shutting down.

This mirrors the machine-readable declaration in this change's trace.
