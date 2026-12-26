# The server's freeze record no longer misses about one freeze in ten

## What Changed

The server notes each time its main thread stands still for a second or more. Every five seconds it reads the longest delay and starts afresh. When a freeze ended exactly in the round of timers that did the reading, the delay was thrown away before it had been entered. The reading now happens right after that round. The rhythm, the lines and the limits are the same.

## What to Tell Your User

My record of moments when I stood still had gaps. The cause I found is repaired, so it can show slightly more of them than before; that is the better counting, not a slower server.

## Summary of New Capabilities

None. An existing record misses less.

## Evidence

Observed: of 35 calls that held the server for 1.2 seconds or more, 4 had no line in the freeze record, among them one of 4.5 seconds. Recreated outside the server with 40 freezes for each case: read during the round of timers, 1 and 8 were lost (without and with other timers running); read right after it, none. Two freezes within the same five seconds still count as one, as before. Test: a delay entered late in the same round is still recorded.
