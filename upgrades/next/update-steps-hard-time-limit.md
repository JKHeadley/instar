<!-- bump: patch -->

## What Changed

Every command the update step runs (the npm install, the native rebuild, and the quick checks of the new build) now has a time limit that is enforced from outside the server. Before, the limit was a timer inside the server itself, so when the server froze for a while the timer could not fire: a 2-minute install limit let one install run for almost 6 minutes, three times in a row, on the Studio. Now a tiny separate watchdog process stops the command and everything it started at the deadline, even when the server is frozen. When a step hits its limit, the log now says which step it was and which limit it hit, for example "npm install instar@1.3.2162 hit its 120 s limit after 121 s". Nothing else about how updates are applied changes.

## What to Tell Your User

If an update gets stuck, your agent now stops it on time and the log says exactly which step ran out of time, instead of the update dragging on for minutes and then failing with a vague message. You don't need to do anything.

## Summary of New Capabilities

Update commands are stopped by an outside watchdog at their limit, together with any helper processes they started, and the failure names the step and the limit.
