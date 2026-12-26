# The clean-up of old actions no longer holds up the server

## What Changed

When the automatic clean-up of old, untouched evolution actions is switched on, it archived the whole list in one go, and its first run came in the middle of the server's start. Each archived action is also written for the agent's other machines. During the start that step reads the whole history every time, so a long list kept the server silent for minutes. The first run now comes five minutes after the start, and a long list is archived in batches of 25, one batch a minute. The shortest interval that can be set between runs is five minutes (before: one); the default stays six hours. What counts as old, and the archive, are the same.

## What to Tell Your User

If I tidy up a long list of old follow-ups, I now do it in small portions and not while I am starting. I answer right after a restart.

## Summary of New Capabilities

None. An existing clean-up works in portions.

## Evidence

Observed: a start in which 694 actions were archived in one go; the server answered nobody for two minutes and 24 seconds, about 200 milliseconds for each action. The log shows the clean-up directly after the last line before the silence and its result directly before the first line after it. Measured outside the server with 1,225 made-up actions and the index ready: before, 3.3 to 7.3 seconds in one piece, and about nine in ten notes for the other machines were dropped by the journal's rate limit; now 25 in a run, usually under a tenth of a second (2.5 seconds once on a fully loaded machine), none dropped. Test: 60 old actions stay until five minutes have passed, then go in batches of 25, 25 and 10, one a minute, each once.
