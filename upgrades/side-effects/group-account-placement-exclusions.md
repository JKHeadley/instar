# Side-Effects Review — Group: account choice honours the operator's placement exclusions

**Version / slug:** `group-account-placement-exclusions`

**Change class:** capability — ladder: not applicable: no feature flag, behaviour follows the presence of the operator record on placement that already runs everywhere

## Summary of the change

One new reader, `src/core/accountPlacementExclusions.ts`, reads the operator's record of accounts to keep new work off. Every automatic account chooser asks it and skips a listed account. An agent without a record behaves as before. Spec: docs/specs/account-placement-exclusions.md (converged, approved). Tier 2.

## Composition

The single member is upgrades/side-effects/account-placement-exclusions.md, with its plain record upgrades/side-effects/account-placement-exclusions.eli16.md and its release fragment upgrades/next/account-placement-exclusions.md.

## Decision-point inventory

- `createPlacementExclusionGate` — add — answers whether an account may be chosen automatically, from the record alone.
- `selectAccount`, `poolHeadroom` and `QuotaAwareScheduler` — modify — listed accounts are not eligible; a listed proactive or manual target is refused, never re-selected.
- `UsageWallRescue` Claude and Codex spawn resolvers and the pinned resolver in `server.ts` — modify — listed accounts are dropped before the pick, the window-aware ranking and the keep-last-account rule.
- `ProactiveSwapMonitor`, `ManualQuotaBalance` and `CredentialRebalancerPolicy` — modify — a listed account is not a target.
- Antigravity placement, internal-call logins, feedback triage and the silence referee — modify — listed accounts are not candidates.
- `QuotaTracker` — modify — names the record when it is the only reason non-critical work is refused.
- `GET /subscription-pool` — modify — a read-only `placementExcluded` field.

## 1. Over-block

A listed account is skipped until its entry ends, and an expiry that cannot be parsed counts as standing. When only listed accounts have room, non-critical work is refused and critical work is admitted. With no good read since the process started, no pool account is chosen automatically and new sessions start on the default login.

## 2. Under-block

A start can still land on a listed default login when nothing else qualifies, and the Codex resolver never steers off a listed default Codex login. The legacy SessionMigrator and AccountSwitcher path is not gated. Explicit picks are not filtered, and a session already running on a listed account is not moved.

## 3. Level-of-abstraction fit

One reader feeds the filters each chooser already has. Filtering the pool list once would hide a session's own account and change the rule that counts usable accounts.

## 4. Signal and authority

The record only narrows automatic choice. It grants no placement, permission or route. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is added: an entry is honoured or not by its closed shape. The one fixed limit is the ten-minute spacing of the default-login warning.

## 5. Interactions

The keep-last-account rule from #4872 keeps a previous account only if the gate allows it, on both spawn resolvers. A failed resume returns to its own account without consulting the gate, so a conversation is not lost.

## 6. External surfaces

One read-only response field, one log line at boot and on each change, one warning, and one degradation report for an unreadable record. No configuration change.

## 7. Multi-machine posture

Machine-local: each machine reads the record in its own state folder. No replication.

## 8. Rollback cost

Remove the record, or revert the commit. No flag, migration or stored state to repair.

## Conclusion

A bounded eligibility filter that does nothing without a record. The main choosers have behavioural tests; the Antigravity closures, the throttle bypass, the manual-balance recheck and the triage filter are covered by source checks only. No live run.

## Evidence pointers

tests/unit/account-placement-exclusions.test.ts, tests/integration/account-placement-exclusions-routes.test.ts and tests/unit/internal-codex-account-room.test.ts. Convergence report: docs/specs/reports/account-placement-exclusions-convergence.md.

## Seen before

- **Searched:** main's history and source for placement exclusions, the exclusion record, `spawnAccount`, `codexSpawnAccount`, `selectAccount` and the proactive swap's target choice.
- **Found:** #3408 (2026-11-22, window-aware account choice), #3729 (2026-11-23, manual balance against unused allowance), #4139 (2026-11-29, weekly reset order), #4611 (2026-12-12, Fable-aware swap pick) and #4872 (2026-12-20, a recreated session keeps its last account); each changes the order or timing of a choice among eligible accounts, and none reads the operator's record.
- **Differs:** the first time Instar's own choosers read the record, which until now only an agent-side pacing guard did.

## Second-pass review

**Reviewer:** echo-ladder-operations (Ops), the non-author independent checker

Ops held the change twice: a loose expiry parse could lift an exclusion, and the parse diagnostic could carry record text. Both were fixed with regression tests, and Ops passed the corrected diff (PASS b046660b). After the change was carried onto the main that has #4872, Ops read the difference and passed it (PASS 939ff1f5). Both were code and test reads, with no live run.
