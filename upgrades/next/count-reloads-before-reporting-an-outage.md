# A server that stays down through repeated reloads can still be reported

## What Changed

A server that still fails a later check after repeated accepted reloads can now trigger the usual outage notice.

## What to Tell Your User

A brief restart has time to finish. If the server stays down, the watchdog can tell you and then report when it is back.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The reproduction used temporary folders and stand-ins. No live outage is counted. The cases exercise the scheduled checks with simulated failures. All 202 checks passed on the Mac mini, including five cases that failed on the original code. An intermediate version made nine requests to a test neighbor over three checks instead of three. The final version waits half an hour after a refusal. The isolated tests cover a crash loop, a port conflict, a later crash that clears an old conflict, quick recovery, a paused rule, a planned restart, a simulation, a refusal with an earlier pending receipt and a helper that shares the server folder. The existing fleet update test checks replacement of the installed script.
