# "Stop everything." stops the session, also when no model answers

## What Changed

A plain stop phrase now ends the session without a model also when it is written with a full stop, exclamation marks or a curved apostrophe.

## What to Tell Your User

"Stop everything." with a full stop now stops as surely as "stop everything". If you ever need to stop your agent, one plain word is the safest: stop.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Tried on 25 December 2026 on the installed version 1.3.2587, with the real server route, a real terminal session on a private test place and a model that fails on purpose. "stop", "stop everything" and "STOP" ended the session within 0.3 seconds. "Stop everything." left it running and was delivered as an ordinary message. The new cases show the same on the old code and pass with this change.
