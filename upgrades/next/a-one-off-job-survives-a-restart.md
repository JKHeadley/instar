# A one-off job that a restart swallowed runs after the start

## What Changed

A job that was meant to run once is no longer lost when the agent restarts around its time. It runs after the start and knows how late it is.

## What to Tell Your User

If you ask your agent for something at one certain time and it restarts just then, it now does it right after the start. Before, it could be forgotten.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The run record of 28 December 2026: no job that needs a session started between 09:42 and the restart at 10:03, and the three due in that time have neither a run nor a skip on record. The scheduler's own date reader gives no next time once the one date has passed.
