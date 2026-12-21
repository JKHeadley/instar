# Side-Effects Review — Group: the older quota migration respects accounts set aside

**Version / slug:** `group-legacy-quota-migration-respects-exclusions`

**Change class:** correction — corrects: observed: the older quota migration chose its target by email and never read the operator's record of accounts set aside, a gap recorded in the design of #4889 and shown with a fixture that switched to a set-aside login — surface: when quota runs high the automatic migration no longer switches this machine to a login the operator set aside; a switch a person asks for by command is unchanged

## Summary of the change

The automatic quota migration, which switches the machine's Claude login by email, now asks the placement exclusion gate before it chooses, before it switches and before it writes.

## Composition

The single member is upgrades/side-effects/legacy-quota-migration-respects-exclusions.md, with its plain record upgrades/side-effects/legacy-quota-migration-respects-exclusions.eli16.md and its release fragment upgrades/next/legacy-quota-migration-respects-exclusions.md. It closes known gap 3 (b) of docs/specs/account-placement-exclusions.md; that document is left as it was reviewed.

## Decision-point inventory

- `SessionMigrator.selectMigrationTarget` — modify — skip a login that the gate excludes.
- `AccountSwitcher.switchAccount` — modify — refuse an automatic switch to an excluded login, before the switch and inside the credential lock.
- `createPlacementExclusionGate` — modify — answer for a provider and email as well as for an account id.

## 1. Over-block

An entry with an unknown account id holds automatic email switches until the id is known or the entry ends. This is on purpose, because the older code cannot rule that login out.

## 2. Under-block

A switch by command is a person's choice and stays possible. An exclusion on another machine is not seen.

## 3. Level-of-abstraction fit

The gate that every other chooser uses also decides here.

## 4. Signal and authority

It narrows an automatic action. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

The decision is a match on provider and email. No model call or tuned threshold is added.

## 5. Interactions

The pause at 90 percent and the stop at 95 percent are unchanged and also apply when exclusions leave no target.

## 6. External surfaces

Log lines only.

## 7. Multi-machine posture

Machine-local, like the record. Sharing it stays open.

## 8. Rollback cost

Revert the commit. No flag, migration or state repair.

## Conclusion

A bounded extension of an existing gate to one older path. Not run with real logins.

## Class-Closure Declaration

| Field | Declaration |
|---|---|
| Defect class | `unbounded-self-action` |
| Closure | `n/a` |
| Reason | The change adds no action that Instar triggers itself. It only removes targets from, and can cancel, an existing migration that keeps its own thresholds and cooldown. |

## Evidence pointers

tests/unit/session-migrator.test.ts, tests/unit/account-placement-exclusions.test.ts, tests/unit/account-switcher-provider.test.ts, tests/integration/account-placement-exclusions-routes.test.ts, tests/e2e/quota-manager-lifecycle.test.ts.

## Seen before

- **Searched:** merged and open pull requests for `SessionMigrator` and `AccountSwitcher`, and the design of the placement exclusions.
- **Found:** 2026-12-21, #4889 (automatic account choice skips accounts set aside; its known gap 3 (b) names this path as the next change), 2026-09-24, #2069 (the scheduler pause is released when quota recovers), 2026-06-13, #1126 (credential writes go through one funnel), 2026-06-06, #944 (the quota collector runs without Telegram).
- **Differs:** #4889 covers every chooser that uses pool ids. This path knows only emails, so it needs a match by provider and email. The pause at 90 percent and the stop at 95 percent stay as they were.

## Second-pass review

**Reviewer:** Ladder Operations, the non-author independent checker

The first version was held: it skipped the pause at 90 percent and the stop at 95 percent when every alternative was set aside, and it added a way to name an account through the migration route. Both were removed, and the reviewer passed the second version. It was a source review; the test tiers had not been run.
