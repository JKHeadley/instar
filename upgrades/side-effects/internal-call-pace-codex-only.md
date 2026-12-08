# Side-Effects Review — weekly-pace skip is Codex-only

**Version / slug:** `internal-call-pace-codex-only`
**Date:** `2026-12-07`
**Author:** `Echo`
**Second-pass reviewer:** Identity (hold on #4400 that asked for this change); exact review of this patch pending

## Summary of the change

`pickInternalCallAccount` (src/core/SubscriptionPool.ts) applied `weeklyPaceWouldWall` to every framework. It is shared by Claude internal-call routing (`internalCallLogin.ts`, the fold resolver). The pace skip now runs only when `framework === CODEX_CLI_FRAMEWORK`; any other framework takes `ordered[0]`, which is the pre-#4400 result.

## Decision-point inventory

- Which login answers an internal call: for Claude, reverted to the pre-#4400 rule (room, then soonest reset). For Codex, unchanged.

## 1. Over-block

None. No account becomes ineligible; eligibility (walled, unread, not local, not active) is untouched.

## 2. Under-block

A Claude account on pace to reach its weekly wall can again take internal calls ahead of a roomier account, as it did before #4400. Whether Claude should get its own pace rule is a separate decision, not made here.

## 3. Level-of-abstraction fit

The rule lives in the shared picker, so the framework gate belongs there, next to the line it limits.

## 4. Signal vs authority compliance

No authority change. The picker only orders already-eligible logins of one framework.

## 5. Interactions

- `internalCallLogin.ts` resolve(): the named-account check and the pool pick both call the picker with the Claude framework; both return to the pre-#4400 result.
- Codex callers (`internalCodexAccount.ts`): unchanged.
- The reset-first sort for every framework predates #4400 and is unchanged.

## 6. Rollback

Revert this commit; behavior returns to the #4400 shape. No state, config or migration.
