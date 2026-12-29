# A held card waits for the running session that recorded it

## What Changed

A card stays with the session that recorded it for as long as that session is running.

## What to Tell Your User

Your agent no longer starts a second session for a request that a running session is already working on. You do not have to do anything.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation, reading only: in the log of the board, does any card leave its first session while that session is still running? The case uses the stored list of sessions, written and read by the same store as in the running server, with invented sessions. A card is held and has no note for 25 hours. While the session of its conversation is running, the hold stays and nobody else is asked. When that session has ended, the hold is lifted and one other session gets the card. The case also covers a terminal registered for a topic that its record does not name, an app conversation, another topic, and Slack. Without the change the case fails, because the hold is lifted while the session is running.
