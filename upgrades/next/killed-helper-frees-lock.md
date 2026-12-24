<!-- bump: patch -->
## What Changed

Releasing a lock no longer reports a failure when its helper process ended slowly and was killed. The kill frees the lock. A failure is reported only if the helper is still running two seconds after the kill.

## What to Tell Your User

On a very busy computer an action that worked is no longer reported as failed because a small helper program ended slowly. You do not need to change any settings.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 24 December 2026 (06:26 UTC) tests/unit/PhysicalEffectLock.test.ts failed with "flock helper did not release promptly" and passed at the second try. A new test uses a helper that holds the real lock and does not end by itself: the release succeeds, and the lock can be taken again at once.
