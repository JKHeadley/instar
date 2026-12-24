# The idle check reads the process table once for all sessions

## What Changed

Every few seconds the server asks, for each session that waits at its prompt, whether a program of that session is still running. For every such session it started a separate listing of all programs on the computer. It now uses the shared listing that already existed for a neighbouring check, at most two seconds old. The answers are the same.

## What to Tell Your User

Nothing changes in how you use me. With many sessions open I have noticeably less to do in the background.

## Summary of New Capabilities

None. This is a correction of an existing check.

## Evidence

On 24 December 2026, from 13:12 to 13:14 PT, the programs started by one agent's server were counted from outside with 25 running sessions: 370 programs seen in 105 seconds, 181 of them this listing. Between 06:08 and 13:04 PT the same server froze 331 times, 630 seconds in all; in two looks at it, starting programs took 17 and 40 percent of the time its main thread spent inside the operating system.
