<!-- bump: patch -->
## What Changed
When a session starts in a Telegram forum, the agent checks who can read that forum before deciding how much of the owner's memory the session may see. On an agent updated from before memory privacy, the forum also carries an older "this group is private" confirmation. The check used to delete that confirmation before checking, and if the check then failed (for example on a machine that has no Telegram token), it still ended every running session in the forum, because their access no longer matched. Now the old confirmation is removed only by a check that actually returns a count of readers. A failed, timed-out or unclear check changes nothing and ends nothing. A check that does find a second reader still removes the confirmation and ends the sessions, as before.

## What to Tell Your User
On one machine, swapping the account of a single conversation closed eight other conversations at once. That cannot happen any more: a privacy check that cannot reach Telegram now leaves the running conversations alone. You do not need to do anything.

## Summary of New Capabilities
No new capability.

## Evidence
M5 server log, 9 Dec 2026 04:31 UTC: an account swap respawned one topic; "[memory-privacy] Telegram launch reader check failed Error" (the M5 has no Telegram token); the reap log then shows eight other sessions ended with reason memory-audience-changed. Integration tests: a failed check keeps the confirmation and the running session; a two-reader count still removes it and ends the running session.
