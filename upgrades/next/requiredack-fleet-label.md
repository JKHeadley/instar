# Upgrade Guide — vNEXT

<!-- assembled-by: assemble-next-md -->
<!-- bump: patch -->

## What Changed

The maturation ladder showed `threadline.requiredAck` as running on development agents only and waiting to go to every agent. The code already treats a missing setting as on, so it runs for every agent unless it is switched off. The registry entry now says so with the existing `shippedOn` field, and the ladder reads `fleet`. Nothing about how receipts work has changed.

## What to Tell Your User

Nothing changes for you. The feature overview now shows required message receipts as on for everyone, which they already were.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 25 December 2026 the ladder route showed `threadline.requiredAck` at `dev-agent-live`, while `resolveRequiredAckEnabled(undefined, {})` in `src/threadline/requiredAckService.ts` returns true. A new case in `tests/unit/MaturationLadder.test.ts` holds both facts together: the missing setting means on, and the entry reads `fleet`.
