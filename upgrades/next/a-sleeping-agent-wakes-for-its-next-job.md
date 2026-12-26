# A sleeping agent wakes up before its next scheduled job

## What Changed

The sleep check knows the next scheduled job of this computer and keeps the agent awake if that job is close or its time cannot be read. A sleeping agent is started shortly before the job, also if the part that watches the server was restarted in between. Until the first activity, quiet time is counted from the end of the start-up.

## What to Tell Your User

If you let an idle agent sleep, it now wakes up in time for its next scheduled job. Sleeping stays off unless it is switched on.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Read in the program on 26 December 2026: the time of the next job was a fixed empty value. No agent has slept in real use, so there is no count of missed jobs. With a clock that the test moves: the server stays stopped until one millisecond before the wake time, is started once after it, and only once if a message arrives in the same moment. The same holds after the watching part was restarted. Jobs that are off or belong to another computer are left out; a missing or unreadable time keeps the agent awake. In the watching mode nothing is written. No real server was stopped for this.
