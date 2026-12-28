# Leave dispatch polling idle when it is unavailable

## What Changed

Use the same configuration check for starting the timers and polling the dispatch service.

## What to Tell Your User

You do not need to change any settings.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Compare the startup line with the active status and the availability of local history. The server reported active polling and scheduled checks even with polling disabled or no address configured.
