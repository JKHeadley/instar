# Side-Effects Review — an account move reports "resumed" only after the session came up

**Version / slug:** `swap-verify-resume`
**Date:** `2026-12-11`
**Author:** `Echo (helper build for the Chief's order after the Studio incident)`
**Second-pass reviewer:** fresh non-author reviewer helper of Echo Bugs: HARM (route timeout) 01:12, fixed as written, re-check CONCUR 01:13 PT 11 Dec 2026

## Summary of the change

`QuotaAwareScheduler.onQuotaPressure` is the one funnel every account move uses: the usage-limit rescue, the expired-login move, the device-limit mover, the proactive move and `POST /subscription-pool/swap`. It returned `swapped-and-resumed` as soon as `SessionRefresh` had spawned the new tmux session. On 11 Dec 2026 00:15 PT on the Studio, a moved session (echo-disk-steward, sagemind-adriana to sagemind-echo) exited during startup 20 seconds later and stayed down for 43 minutes while the move reported success.

The change:

1. New pure module `src/core/resumedSessionCheck.ts` (`checkResumedSession`). It polls every 3 s for at most 90 s. It passes only when the session is alive (`SessionManager.isSessionAliveNonBlocking`: tmux session present and the Claude process running in a live pane) once 45 s have passed, and when the pane has shown either the turn-running footer (`paneShowsClaudeWorking`, i.e. it is answering) or a drawn prompt (`classifyPaneReadiness` = `ready`). A dead session fails at once (`exited`). Never ready fails as `never-ready`, and liveness that cannot be read fails as `liveness-unknown`. Both existing signals are reused, not new ones.
2. `QuotaAwareScheduler` gains an optional `checkResumed` hook. Only for Claude Code sessions, it runs after a successful refresh. On failure it restarts the session once through `refreshFn` with `restore: true`: on the old account with resume when that account is still eligible (locally usable, no owner re-login, below the soft threshold, the same `selectAccount` rule), else `fresh` on the best eligible account. It checks the restart the same way. It returns `swapped: false` with `resume-failed-restored-old-account`, `resume-failed-started-fresh` or `resume-failed-not-restored`, plus a `resumeCheck` detail (or `resume-failed-superseded`, see item 3). The log line written right after the respawn now says "respawned on X with --resume, checking it comes up"; "resumed on X — came up" is logged only after the check passes. A reactive move then records a failed ledger row (`onReactiveFailed`) instead of an executed one.
3. `SessionRefresh.restoreAfterFailedResume`: restarts a session whose record may already be closed. It stops any remnant pane, re-saves (or, when fresh, drops) the topic or Slack resume entry, and uses the existing topic, Slack or unbound respawner. It remembers the conversation id each account move resumed (a map bounded at 50). It refuses a fresh start of an unbound session, which would be empty. Before stopping anything it checks for a live successor: a running, alive session under the same name that is not the moved session's own record (known by record id; with no recorded id any running, alive session counts), or a different alive session now holding the topic. If one exists, it stops nothing, restarts nothing, logs it, and the move reports `resume-failed-superseded` with `swapped: false`.
4. `server.ts` wires `checkResumed` and routes `restore` calls. `refreshFn` now also returns the new tmux name.
5. `SlackRefreshBinding` gains an optional `saveChannelResume` (SlackAdapter already has it).

No change to proactive-move policy, thresholds or account choice.

## Decision-point inventory

- Swap success report (`onQuotaPressure` tail) — modify — success now needs the check to pass.
- Restore target (old account or fresh) — add — reuses the existing `selectAccount` eligibility rule; no new policy.
- `SessionRefresh.restoreAfterFailedResume` — add — a restart path with no work gate and no rate guard (see §2).

## 1. Over-block

A healthy resumed session that takes longer than 90 s to draw its prompt (a very slow start) is now judged failed and restarted. If the old account is walled, it is restarted fresh and loses its conversation. The old start timeouts are 30 s plus 15 s, so 90 s is double the longest wait already accepted. A session whose pane cannot be read for the whole window fails as `liveness-unknown` and is restarted, the safe direction for the incident, but a restart nonetheless. Every move now takes at least 45 s before it answers. The manual route, wall rescue and proactive monitor all wait that long (the monitor caps at 3 moves per pass, so a pass is at most about 4.5 min longer).

## 2. Under-block

- A session that stays alive past 45 s at its prompt but never takes the follow-up turn passes as `ready-prompt`. "Answered" in the strict sense (an assistant record in the transcript) is not required, because the transcript id of a resumed session is not reliably known at that moment and metadata writes make file-time checks useless (the incident wrote metadata).
- A session that dies after the 45-90 s window is not caught here; the existing reaper and watchdogs still apply.
- Codex and Antigravity moves are not checked (their panes differ). They keep today's behavior.
- The restore skips the rate guard: it is the single follow-up of one move that was already counted, and it never loops (one restore, one check, then an honest result).
- Between the check failing and the restore, another path (for example an inbound message) could respawn the session. The restore now re-checks for a live successor (same name, or the topic's current holder) and leaves it alone, reporting `resume-failed-superseded`. Remaining gaps: a Slack successor under a different name is not looked up (only the same name is checked), and a successor that starts in the instant between that re-check and the stop is still possible. A wedged-but-alive moved session whose record id was not captured is also counted as a successor and left alone rather than restarted (the safe direction: nothing working is ever stopped).

## 3. Level-of-abstraction fit

Right layer. The check sits in the one funnel that reports the move outcome, so every caller gets the honest answer. The pane and liveness probes stay in SessionManager. The restart uses SessionRefresh's own respawners.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — the check produces a signal (came up or not); the action it triggers is a restart, never a block of user work.

The check holds no blocking authority over messages or work. It can only cause a restart of a session that is already dead or not ready, and a more honest report.

## 4b. Judgment-point check

No competing-signals judgment: liveness and two fixed pane markers, a deterministic floor.

## 5. Interactions

- UsageWallRescue: a failed move now counts as `failed` (consecutive failures lead to its user notice), instead of `swapped`.
- InteractiveLoginExpiredRecovery: reports `swap-refused` with the honest reason and fires `onSwapFailed`.
- DeviceLimitSessionMover: logs the refusal.
- ProactiveSwapMonitor: records the reason as an `errorClass` failure.
- ManualQuotaBalance (Codex only): unaffected, because Codex is not checked.
- `POST /subscription-pool/swap`: spreads the result, so `reason` and `resumeCheck` reach the caller. Its request timeout is raised from the generic 30 s to 240 s (two 90 s checks plus respawn, `SUBSCRIPTION_SWAP_ROUTE_MS` in src/server/middleware.ts); without it every Claude move answered 408 and hid the outcome (reviewer HARM, fixed).
- SessionRefresh's in-flight guard covers the restore, so no parallel refresh can double-spawn.

## 6. External surfaces

Four new swap reason strings (including `resume-failed-superseded`) and a new SessionRefresh failure code `superseded` and an optional `resumeCheck` field on the route answer and SwapResult. Moves answer at least 45 s later than before. No config or migration.

## 6b. Operator-surface quality

Not applicable: no dashboard or approval page is touched.

## 7. Multi-machine posture

Machine-local by design: a move restarts a session on this machine and checks this machine's tmux. Nothing is replicated.

## 8. Rollback cost

Revert the commit. No state or migration. During a rollback window, moves report success at spawn time again.

## Conclusion

Closes the reported class (a move reports "resumed" while the session is dead) for Claude Code sessions, with a bounded wait and a single honest restore. Residual gaps are in §2.

## Second-pass review

**Reviewer:** fresh non-author reviewer helper of Echo Bugs, briefed without secrets, read-only (01:12 PT Fri 11 Dec 2026). One HARM: POST /subscription-pool/swap kept the generic 30 s request timeout while a Claude move now takes 45-180 s, so the route would 408 every move and hide the honest reason; fixed exactly as the reviewer wrote (override in buildRequestTimeoutOverrides, 2 x RESUME_CHECK_MAX_WAIT_MS + 60 s) with tests both sides. Otherwise no harm: wall rescue and login-expired recovery do not wait on the move; DeviceLimitSessionMover is Codex-only; one restore under the inFlight guard, successor check before any stop; no early-binding problem in server.ts. Note, not holding: a fresh restart may land on the account whose resume just failed (the dialog fix in a sibling car removes the cause).

**Type-check fix (run-528 RED, 11 Dec 01:19):** refreshOutcome is now typed from RefreshFn's return (it declares newSessionName). Restacked on main e94cc787. Non-author reader CONCUR 01:22 PT (read-only; checked every use and scanned the full diff for other type errors).

## Class-Closure Declaration

- Defect class: `unbounded-self-action`
- Closure: `guard`
- Citation: `tests/unit/self-action-convergence.test.ts` (enforcement: ratchet)
- How it is caught: Adds no new trigger: the check runs only inside an account move already made by the registered swap controllers (usage-wall-rescue, interactive-login-expired-swap, proactive-swap-monitor), which keep their anti-thrash dwell, reversal and frequency brakes. Steady state per failed resume: exactly one bounded check (90 s cap) and at most one restore (old account, or fresh if walled), never retried; a live successor session is never stopped (superseded). The restore is recorded as a failed swap row, which feeds the existing failure-streak breaker.

This mirrors the machine-readable declaration in this change's trace.

**CI fix (#4568 RED on the M5, 11 Dec 02:50):** two unit tests outside the first screen expected the old behavior. The swap log keeps its old 'resumed on … — conversation preserved via --resume' wording unless the check runs (a Claude Code resume with checkResumed set), which reads 'respawned on … with --resume, checking it comes up'. tests/unit/followme-timeout-budget-chain.test.ts now expects /subscription-pool/swap at SUBSCRIPTION_SWAP_ROUTE_MS, the longer budget the first review asked for, instead of the default. Non-author reader CONCUR 02:52 PT: both tests pass by reading, and no other test asserts either text or the swap route at the default budget.
