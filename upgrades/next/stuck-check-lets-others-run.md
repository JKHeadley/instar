# The check for stuck sessions no longer freezes the server

## What Changed

Every two minutes the server checks whether a running session is stuck. It read all sessions in one go, with three or four blocking tmux calls for each. With 29 sessions that stopped the whole server for one to two seconds. The check now lets waiting work run before each session. What it reads and when it reports a session are the same as before.

## What to Tell Your User

With many sessions open, the server answers more evenly: a short stop every two minutes is gone.

## Summary of New Capabilities

None. The existing check pauses between sessions.

## Evidence

Measured on 25 December 2026 on a machine with 29 running sessions, from 01:00 to 06:20: 20 freezes with 85 to 125 blocking calls in a row, 28 seconds together, out of 133 freezes. 19 of the 20 fall on one two-minute beat that starts with the server start and moves with the next start. The calls the check makes for those 29 sessions add up to 105; the log shows 97 to 108. The new test is red without the change. Not yet observed on a running machine.
