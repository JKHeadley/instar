## What Changed

Development agents can record how the session limit compares with recent memory pressure on the same machine. The report uses cached readings and leaves the existing launch decisions in place.

## What to Tell Your User

Your session limits stay the same. The optional report is off by default.

## Summary of New Capabilities

On a development agent, setting `INSTAR_RESOURCE_ADMISSION_SHADOW=1` adds a local report to the authenticated session reaper status response. It records count refusals and launch outcomes separately. If measurements are incomplete, the comparison can remain unknown.
