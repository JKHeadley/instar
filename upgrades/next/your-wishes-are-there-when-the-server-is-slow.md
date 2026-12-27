# Your lasting wishes are there at the start of a session even when the server answers late

## What Changed

If your machine is very busy, a session of yours now starts with your lasting wishes as they stood last time, and says from when they are.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. A late answer no longer leaves a session without its wishes in silence.

## Evidence

Tried with invented wishes, the real text of the script and a small stand-in server: all 24 checks passed, among them an answer after five seconds, a server that is still starting, a wish taken back, another person, another conversation and an answer older than a day. New cases run both real start scripts against a real server that answers after five seconds: the operator gets the kept wishes with their time; another person and another conversation get one line and none of the text; a wish that was taken back does not come back. One more case shows that only an answer for the operator in a numbered conversation is kept, readable only for the agent. On the state before, three of these cases fail. A server that is still starting counts as late, a feature that is off stays silent. The end after a day was tried by hand with the same scripts, it has no case of its own.
