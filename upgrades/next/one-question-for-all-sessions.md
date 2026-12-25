# The server asks once whether its sessions are alive, not once per session

## What Changed

Every five seconds the server checks whether each running session is still alive. It started one small terminal program per session for that. It now asks once for all of them. A session that this one answer does not show as alive gets the same single check as before, so every decision that a session has ended is still made the old way.

## What to Tell Your User

With many sessions open, the server spends less of its time on checking them.

## Summary of New Capabilities

None. The same check costs less.

## Evidence

Measured on a running server with many sessions: the programs started by this part of the code took about a quarter of the time it spent in blocking calls. One question for all sessions takes about as long as one question for a single session. The first new test is red without the change. Not yet observed on a running machine.
