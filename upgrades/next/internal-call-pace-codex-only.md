# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

The weekly-pace skip in the internal-call account picker now applies to Codex accounts only. Since the Codex pacing change, `pickInternalCallAccount` passed over any account projected to reach 95% of its week before its reset, and it did so for every framework, because Claude internal calls (sentinels, gates, the fold resolver) pick from the same shared function. Claude internal calls now keep exactly the order they had before that change: walled and unread accounts are left out, the rest are ordered by the soonest weekly reset, with room breaking ties, and the first one is used. Codex keeps the pace skip unchanged.

## What to Tell Your User

Nothing changes that you would notice. A rule meant only for one kind of account was also steering my background checks on the other kind; it now applies only where it was meant to.

## Summary of New Capabilities

None. A scope correction to an existing rule.

## Evidence

`tests/unit/internal-call-pace-codex-only.test.ts`: two Claude accounts where the soonest-reset one is on pace to wall still pick it first, in either input order; Claude accounts with the same reset pick the one with most room; the same shape on Codex still skips the on-pace account; Codex with every account on pace keeps its order; a mixed pool never offers a Codex account to a Claude call.
