<!-- bump: patch -->
## What Changed
The unused burn-alert button code (src/monitoring/BurnAlertButtons.ts) is deleted, with the unit tests that existed only for it. It built Release, Snooze 24h, Extend +1h and Investigate buttons for the spending-slowdown notice, but nothing in the product ever created it or sent its buttons, so no person ever saw them. Keeping it around invited someone to wire it up later, which would put buttons in front of the owner that offer an early release nobody decided on. A spending slowdown still lifts by itself after one hour, exactly as before; that automatic resume is the intended answer, and an early release would only spend money faster. The callback class-map spec no longer lists the deleted handler.

## What to Tell Your User
Nothing changes for you. When I slow down a part of myself that is spending too fast, I tell you, and the slowdown ends on its own after an hour. There are no buttons to press and nothing to decide.

## Summary of New Capabilities
No new capability. Dead code that was never reachable is removed.

## Evidence
Code reading of the main branch at 9652a7e0: the class BurnAlertButtons is defined at src/monitoring/BurnAlertButtons.ts:78 and is imported only by tests/unit/burn-detection-phase-5.test.ts:17. The server builds the slowdown runbook at src/server/AgentServer.ts:10769-10774 without it and without a snooze check, and no file under src/messaging, src/server, src/commands, src/core or src/monitoring refers to it. The slowdown's one-hour automatic resume is at src/monitoring/BurnThrottleRunbook.ts:46.
