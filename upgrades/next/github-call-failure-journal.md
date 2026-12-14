<!-- bump: patch -->
## What Changed
When the merge watcher or the test line's status checker fails to reach GitHub, or a merge attempt does not go through, the journal now says what kind of failure it was (a network timeout, a refused connection, a rate limit, not found, a conflict, a GitHub server error), how long the call took and how many times in a row it has failed. When the call works again, the journal says so and for how long it had been failing.

## What to Tell Your User
Nothing changes in how merges work. When a merge is slow, your agent can now tell you why from its own records instead of guessing.

## Summary of New Capabilities
Journal lines for failed GitHub calls, their recovery and failed merge steps, with a fixed category, elapsed time and attempt number.

## Evidence
On 14 December 2026 two green changes waited twelve and twenty minutes, and the records could not say why; the slow network was found by hand.
