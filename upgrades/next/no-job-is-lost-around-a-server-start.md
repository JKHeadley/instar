# No scheduled job is lost around a server start

## What Changed

After a start of the server, missed scheduled jobs are made up once the server is ready, five minutes later at most. The first run of a job after a start is no longer dropped when the clock reaches its second while the timer is being set.

## What to Tell Your User

After an update or restart I now make up missed scheduled jobs once I am really ready. A run that falls into the short time without a server is still left out when its next time is less than an hour away.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Three new cases in the existing test file: a missed job waits for the server and starts after five minutes in any case; the first run after a start happens although the clock reaches its second while the timer is being set; a missed job whose regular time falls into the wait runs once. On the old code exactly these three fail.
