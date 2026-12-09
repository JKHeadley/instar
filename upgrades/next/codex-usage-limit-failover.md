<!-- bump: patch -->

## What Changed

When a background check running on Codex gets a "usage limit" reply from the account it was given, that account now sits out of background checks for 15 minutes, and the check tries once more on another Codex account that has room, within the time it has left. Before, every check kept going to the full account until its next usage reading, failed, and tripped the shared pause on all checks. Now one account running out never trips that shared pause. Each recorded check also now notes which account answered it.

## What to Tell Your User

Nothing to do. Background checks on Codex should miss their deadline less often when one Codex account runs out.

## Summary of New Capabilities

- A Codex usage-limit reply on an internal call moves that call once to another Codex account.
- Per-feature metrics rows record the account that served each call.

## Evidence

Unit tests drive the provider with a stand-in Codex that answers "usage limit" on one account: the call is answered by the second account, the first is held out of the next pick, and the call is not retried for other failures, a caller-named account, no other account, or too little time left. With both accounts walled, a later independent call is refused without starting a child and the shared pause never trips; the retry uses only the chosen account's own sign-in on both ways of running Codex. A ledger test checks the new column is added to an old database and filled, and that a refused column add still leaves the ledger recording.
