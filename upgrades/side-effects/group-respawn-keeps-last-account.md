# Side-Effects Review — Group: recreated session keeps its last account

**Version / slug:** `group-respawn-keeps-last-account`

**Change class:** correction — corrects: observed: a topic session moved off one subscription account by the proactive swap was recreated about an hour later on the account it had been moved off, with no swap record for that second change — surface: a recreated interactive Claude session that resumes the same conversation keeps its previous account while that account is eligible and measured under the running proactive swap line and the normal pick is at that line

## Summary of the change

A recreated interactive Claude session that resumes the same conversation (same tmux name, and the previous record carries the same Claude session id) offers its previous account to the spawn resolver. Each resolver first makes its normal pick and keeps the previous account instead only when the proactive swap is running, the normal pick reads at its line by the swap's own predicate (`accountAtPressure`), and the previous account passes the resolver's own filters and reads under that line. Spec: docs/specs/respawn-keeps-last-account.md (converged, approved). Tier 2.

## Composition

The single member is upgrades/side-effects/respawn-keeps-last-account.md, with its plain record upgrades/side-effects/respawn-keeps-last-account.eli16.md and its release fragment upgrades/next/respawn-keeps-last-account.md.

## Decision-point inventory

- `SessionManager` interactive Claude spawn — add — reads the previous record's account for a resumed conversation (`previousSessionAccount`, fail-open to no preference).
- `UsageWallRescue.spawnAccount` (default resolver, switch off) — modify — the keep rule on its first eligible entry.
- `decideWindowAwarePlacement` (both resolvers, switch on) — modify — new `proactivePct` argument; keeps only a top-tier, measured previous account, never on a Fable no-room fallback.
- Pinned resolver in `server.ts` (switch off) — modify — calls the new `selectAccountKeeping` in `QuotaAwareScheduler`.
- `ProactiveSwapMonitor.swapLinePct` — add — a read-only getter for the running line.
- `PlacementShadowInput` — modify — three optional fields; `ChoiceReason` gains `kept-previous`.

## 1. Over-block

The previous account is kept only while the normal pick reads at the running swap's line. A sooner-resetting account below the line is never passed over. An account the swap would not move yet (dwell, deferral, brakes) is still avoided while it reads at the line.

## 2. Under-block

No resume id, a different Claude session id, or a different tmux name picks normally. A stale running record for an older run of the same conversation would be preferred over a newer completed one. The pinned resolver does not consult observed-wall memory, and the switch-off paths do not check Fable room; both as on main for any pick.

## 3. Level-of-abstraction fit

The previous account is read once at the single interactive spawn point, not in each caller, and the keep rule lives inside each resolver's existing eligible list.

## 4. Signal and authority

The session record is a signal that chooses between two accounts the resolver already accepts. It is never passed as an explicit config home and grants no authority to launch on a rejected account. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

The line is the swap's own configured value read from the running monitor, not a new limit. Unmeasurable input (no resume id, mismatch, unreadable record, unknown account, no running swap, an account outside the eligible list, no reading) means no preference.

## 5. Interactions

Any filter later added to the choosers, including the planned account-exclusion gate, applies to the kept account unchanged. A placement during server start, before the monitor exists, keeps nothing. The swap's dwell and brakes are untouched.

## 6. External surfaces

Three optional shadow-row fields and one new reason value; readers pass or ignore them. No API, configuration or route change.

## 7. Multi-machine posture

Machine-local: a pool login's config home lives on the launching machine, and each machine reads its own session record. No replication or cross-machine action.

## 8. Rollback cost

Revert the commit. No flag, migration or state repair.

## Conclusion

A bounded placement fix. Unit tests cover the keep rule with the window-aware switch off and on, the spawn-side lookup and `selectAccountKeeping`; an integration test reproduces the move-then-recreation sequence with a real pool. No live replay against a running server; the switch-on path is unit-tested only.

## Evidence pointers

tests/unit/window-aware-placement.test.ts, tests/unit/interactive-session-pin.test.ts, tests/integration/subscription-pin-sessions.test.ts; unchanged neighbours tests/unit/usage-wall-rescue.test.ts and tests/unit/proactive-swap-monitor.test.ts. Convergence report: docs/specs/reports/respawn-keeps-last-account-convergence.md.

## Seen before

- **Searched:** main's history and source for respawn account choice, `spawnAccount`, `poolAccountForSpawn`, `subscriptionAccountId`, the proactive swap line and the window-aware placement decision.
- **Found:** #3408 (2026-11-22, window-aware account choice shared by both spawn resolvers), #4050 (2026-11-28, a session never starts on another framework's account), #4596 (2026-12-11, the Fable window counted when a Fable session walls) and #4611 (2026-12-12, Fable-aware swap pick); none gives a recreated session any memory of the account it was last moved to.
- **Differs:** the first time a spawn resolver weighs the conversation's previous account, and only against the running proactive swap's own line.

## Second-pass review

**Reviewer:** echo-ladder-operations (Ops), the non-author independent checker

Ops held the change on its first review (HOLD a18391d3: an unmeasured preferred account could override the normal pick). The fix requires a measured reading under the line (`measuredUnderLine`) and, on the window-aware path, the same tier as the top pick; it is covered by regression tests. Ops then passed the corrected diff (PASS 05217014).
