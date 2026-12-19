# Side-Effects Review — after arming, an unverified request writes no lifeline restart signal

**Version / slug:** `lifeline-restart-signal-verified-only`
**Date:** `2026-12-18`
**Author:** `echo (Gap Fixes builder session on the Studio); code and tests first written by the feedback executor in PR #3466`
**Second-pass reviewer:** `Small Failures (non-author; CONCUR 53ceca1a on r1 f139ac01; r2 and r3 change the spec and records only)`

**Change class:** correction — corrects: observed: feedback item feedback-51b64aa0-17f5-4851-8679-030adf2d2264 (a caller holding only the Bearer token, without the lifeline secret, could make the server write a real lifeline-restart signal once a day after the guard had armed), first fixed in PR #3466 and re-cut on main 7ebf6d92 — surface: the lifeline restart signal on the internal Telegram routes

## Summary of the change
1. **src/server/LifelineIngressGuard.ts, evaluate().** The restart-signal write for an unverified request now happens only while the guard is unarmed, within the existing 12 h persisted gap (SIGNAL_GAP_UNARMED_MS). Once armed, an unverified request (refused in enforce, accepted in observe) writes nothing and leaves lastSignalAt untouched.
2. **src/server/LifelineIngressGuard.ts, spendSignalBudget().** Returns false once armed, so the forward route's 426 handler (routes.ts, which writes when the request is verified or the budget allows) no longer writes for an unverified request after arming. A verified request's 426 write is unchanged.
3. **SIGNAL_GAP_ARMED_MS** stays exported, with its comment saying it is kept for importers; nothing in src uses it any more.
4. **Tests.** Unit: the armed case now asserts no signal and no budget, in observe and enforce, across 30 x 24 h; the restart-survival case uses an unarmed guard. Integration and e2e lifecycle tests for the internal routes are updated to match (#3466's changes, applied by path).
5. **docs/specs/telegram-internal-route-lifeline-secret.md** ("The restart-signal budget", checklist item 14, and the test-agent-live maturation line, which now says the armed refusal writes no signal and the test writes one itself to exercise the replay) and the self-action registry comment for lifeline-ingress-restart-signal (src/testing/selfActionRegistry.ts): the "one write per 24 hours after arming" lines now say no write after arming, so the spec and the registry stay true. Added in this re-cut; #3466 left them stale.
6. **Records.** This record, the release note and the plain overview, in the current template. The executor's generic note is dropped.

## Decision-point inventory
- Write the restart signal on an unverified request — invariant (narrowed; the spec's decision table, budget section, checklist item 14 and maturation line say the same): only while unarmed, within the persisted 12 h gap. Basis: once the guard is armed, an unverified request carries no authority to restart the lifeline, whoever sent it. Arming can happen without proof (no lifeline ingress on the machine), and a real lifeline can lose access to its secret; in that case a restart is not the repair, and the unproven-after-arming report already surfaces it.

## 1. Over-block
A lifeline that cannot send its secret on an armed server (pinned or rolled back to pre-feature code, or unable to read the secret file) is no longer nudged to restart by its own unverified requests. The spec records that the update path does not produce the first; for the second a restart is not the repair, and on main the same request already raises the unproven-after-arming report and an attention item. One more case (named by Small Failures, 1c50620c): a machine armed by 'no-lifeline-ingress' (no proof) that later becomes the Telegram intake through a takeover, while its lifeline still runs pre-secret code. Before, that lifeline got one restart nudge a day; now it gets none, and its requests are refused or delivered without identity. It needs a server on new code beside a lifeline on pre-secret code, which the update path does not produce (the lifeline restarts with the server), and it is not silent: the unproven-after-arming alert fires the same day. That alert's text names an unreadable secret file, the wrong cause here; making it say the lifeline may be on old code is tracked as CMT-5233. The boot nudge and the arming rules are unchanged.

## 2. Under-block
Before arming, a Bearer holder can still cause at most two restart requests a day (unchanged). A verified request still writes the signal on a 426 version skew, as designed.

## 3. Level-of-abstraction fit
In the guard that already owns the budget; the route's 426 path reaches it through spendSignalBudget.

## 4. Signal vs authority compliance
Narrows an action on another process on an exact persisted fact (armedAt); no judgment.

## 4b. Judgment-point check (Judgment Within Floors standard)
None.

## 5. Interactions
- routes.ts 426 handler: verified writes unchanged; unverified writes after arming stop.
- Boot nudge: unchanged (it writes only while unarmed).
- The lifeline's own daily cap of three restarts: an unverified caller can no longer spend any of it after arming.
- Observe-exit and enforce graduation: unchanged; they never depended on the signal.

## 6. External surfaces
Whether a lifeline restart happens. No route, response or output changes.

## 6b. Operator-surface quality (Operator-Surface Quality standard)
No operator-facing output.

## 7. Multi-machine posture (Cross-Machine Coherence)
Machine-local by design: the guard state, the secret and the lifeline are per machine.

## 8. Rollback cost
Revert the commit. lastSignalAt is untouched by the new path, so no state needs repair.

## Migration parity
None: no installed file changes.

## Seen before

- **Searched:** "spendSignalBudget", "SIGNAL_GAP_ARMED", "restart signal" and the history of src/server/LifelineIngressGuard.ts in merged changes and open PRs (18 Dec 2026).
- **Found:** PR #3466 (feedback executor, 18 Nov 2026), this fix, open and never landed. The guard and its budget came from the lifeline-secret spec (Oct 2026).
- **Differs:** main 7ebf6d92 still writes one signal per 24 h after arming (evaluate line 596, spendSignalBudget line 627).

## Evidence
- main 7ebf6d92: evaluate() picks SIGNAL_GAP_ARMED_MS when armed and writes; spendSignalBudget() allows one write per 24 h once armed.
- The executor's record on #3466: the armed test failed on the old code (a signal written) and passed after.

## Checks
- Narrow type check on the five files: rc 2 only for src/messaging/slack/SocketModeClient.ts 219 (TS2769), reached through imports and identical on 7ebf6d92; 0 errors in the changed files.
- Fixed-wait count 0 in each of the three test files, as on 7ebf6d92; destructive lint clean.
- Tests not run on this cut: the Studio refuses vitest; the first run is the Mini screen.
