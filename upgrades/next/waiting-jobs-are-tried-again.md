# Waiting jobs are tried again when the memory is free

## What Changed

A scheduled job waits when too many jobs run already. Until now it was tried again only when a session ended. If the machine was short of memory at that moment, the job went on waiting, and when no other session was running nothing tried it again. Now the check that runs every five minutes tries the next waiting job once. The limits for parallel jobs, memory and quota are the same as before.

## What to Tell Your User

A scheduled job that had to wait because the machine was busy now starts by itself soon after there is room.

## Summary of New Capabilities

None. The existing check does one thing more.

## Evidence

A report of 23 December 2026: jobs due in the afternoon stayed in the queue after the memory was free again. In the code the queue was tried only at the end of a session, after a start had settled, or when jobs were resumed. The new test lets the scheduler's own five-minute timer run: a job held back for memory stays in the queue for three rounds and starts at the first round after memory is free. Not yet observed on a running machine.
