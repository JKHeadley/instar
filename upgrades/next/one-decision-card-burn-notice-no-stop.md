<!-- bump: patch -->

## What Changed

The message Instar sends when it slows down a component for using too much AI no longer says "reply STOP to release it sooner". Nothing released the slowdown early, and a bare STOP is treated as an emergency stop for the conversation, so following that advice stopped the agent's work instead. The message now says only when the slowdown ends on its own.

## What to Tell Your User

If I slow part of myself down for spending too much, my message no longer tells you to reply STOP. That reply would have stopped my work in the conversation instead of lifting the slowdown. The slowdown still ends on its own at the time the message gives.

## Summary of New Capabilities

No new capability. Notice wording corrected, with a test that the STOP offer is gone and that the stated automatic resume really happens.

## Evidence

tests/unit/burn-detection-phase-4.test.ts, new case "the throttle notice offers no STOP reply and states only the automatic resume".
