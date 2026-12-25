# The check for idle sessions no longer freezes the server

## What Changed

Every two minutes the server checks whether a running session is idle and can be closed. It read all sessions in one go, with about three blocking tmux calls for each. With 29 sessions that stopped the whole server for one to nearly two seconds. The check now lets waiting work run before each session. What it reads, what it decides and when it closes a session are the same as before.

## What to Tell Your User

With many sessions open, the server answers more evenly: another short stop on a two-minute beat is gone.

## Summary of New Capabilities

None. The existing check pauses between sessions.

## Evidence

Measured on 25 December 2026 on a machine with 29 running sessions, from 09:05 to 10:05: 5 of 36 freezes, 1.1 to 1.7 seconds each, with 87 to 98 blocking calls in a row, all on one two-minute beat. The check for stuck sessions, which has the same beat, already paused between sessions in that version. The calls this check makes for 29 sessions add up to about the same number. The new test is red without the change. Not yet observed on a running machine.
