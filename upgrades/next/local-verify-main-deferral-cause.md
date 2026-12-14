<!-- bump: patch -->
## What Changed

When a due main-line check is put off because the fresh read of main could not be confirmed, its `main-dispatch-deferred` line in the Local Verify log now says which check failed, in a new `cause` field:
- `read-not-a-commit`: the read failed or did not return a commit.
- `head-changed-during-read`: main moved to another head while it was being read.
- `read-head-superseded`: the head read was already marked superseded.

A new `consecutive` field says how many times in a row that queued check has been put off. The `reason` value is unchanged, and so is the 60-second wait.

## What to Tell Your User

Nothing changes in how the test line runs. When a main check waits several minutes in a row, the log now says why, so the cause can be fixed instead of guessed.

## Summary of New Capabilities

The cause of each put-off main check, and how many times in a row it has been put off, can be read from the Local Verify log.

## Evidence

Unit tests cover each of the three causes, the count, its reset after a confirmed read, and that the count is kept per queued check. On 13 Dec, twelve put-offs in a row (01:02 to 01:19 PT) carried only `main-read-unconfirmed`, so their cause could not be read afterwards.
