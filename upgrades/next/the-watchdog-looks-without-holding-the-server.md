# The watchdog looks at sessions without holding the server

## What Changed

The server answers a little more evenly when many sessions run.

## What to Tell Your User

Nothing.

## Summary of New Capabilities

None. This is a correction.

## Evidence

23 seconds of standstill in the hour from 09:05 to 10:05 Pacific on 25 December 2026, about 6.6 milliseconds for each look. Starting a look in the background still takes about 3.3 milliseconds, so about half of it goes away, not all. The gain is counted after the installation. Two new cases drive the round itself: the throttle is found after two rounds with the background picture and without one direct look, and a round without a picture starts the waiting time again. Both fail without the repair. A third shows that a session manager without the background way is still asked directly.
