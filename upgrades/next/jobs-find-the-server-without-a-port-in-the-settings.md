# Little jobs find the server when the settings name no port

## What Changed

On agents without a port in their settings, scheduled scripts could not find the server and failed every time. They find it now.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Two reports of the last seven days (22 and 25 December): 194 failed health checks in a row for one agent, and for another a job that never started. The same script answered well at once when it was given the right port. New tests: a shell job gets the port of the settings; it gets 4040 when the settings name none; a shipped script gets 4040 in the same case and no port when the settings cannot be read. All three fail on the code of today.
