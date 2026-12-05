## What Changed

The background job that indexes conversation messages for meaning search now waits longer between tries while it keeps failing, for example when its model cannot load or download. The wait doubles from 10 seconds up to 10 minutes and goes back to 10 seconds after the first pass that works. A skipped pass, such as a busy machine or no model, keeps the current wait. It reports the problem once when it starts, once when the wait reaches 10 minutes, and once when it recovers, instead of on every failed try.

## What to Tell Your User

Nothing changes when meaning search works. If its model is broken on a machine, that machine no longer retries every 10 seconds and fills its logs; it retries every few minutes and says once that it recovered.

## Summary of New Capabilities

Conversation meaning-search indexing backs off while it keeps failing and recovers on its own.
