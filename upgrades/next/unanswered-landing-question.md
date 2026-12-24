<!-- bump: patch -->
## What Changed

A finished change is now offered for landing again when GitHub did not answer which pull requests build on its branch. Until now it waited for the next ordinary round. The existing limit of three further offers for each change applies.

## What to Tell Your User

A finished change no longer waits because GitHub was silent once. You do not need to change any settings.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 24 December 2026 pull request #5071 was green at 07:43:18, its landing was refused at 07:43:44 after a GitHub timeout, and the ordinary round landed it at 07:46:29. A replay of that case lands on the second offer without a new test run. A definite answer is not tried again.
