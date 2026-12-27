# The capability map job reports only whether it refreshed the list

## What Changed

The scheduled job now reports whether it refreshed the list. The default name is Capability Map Refresh.

## What to Tell Your User

You can still ask for a comparison. Only that comparison shows how many abilities have an unknown origin.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Check the next scheduled run in recent outputs for a single refresh result. A failed request must leave a failed run. The tests run the shipped shell command against a substitute for the local server. They count requests and check the method, completed response, HTTP failure, empty body, malformed reply and incomplete status. They also exercise setup and repeated updates with stock and edited jobs.
