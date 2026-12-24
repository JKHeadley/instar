<!-- bump: patch -->
## What Changed

A finished change is now offered for landing again when the last look at GitHub before the merge failed. Until now it waited for the next ordinary round. The same holds when it could not be read whether an owner's approval is needed. The existing limit of three further offers for each change applies.

## What to Tell Your User

A finished change no longer waits because the last look at GitHub failed once. You do not need to change any settings.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 24 December 2026 pull request #5084 was green at 10:48:37 PT, its landing was refused at 10:48:57 after a failed read, and the ordinary round landed it at 10:52:32. A replay of that case lands on the second offer without a new test run. A base that has moved is not tried again.
