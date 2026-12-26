# Five optional checks are scheduled for retirement

<!-- bump: patch -->

## What Changed

Instar plans to retire five optional checks separately. All five remain available. Each will stay available for at least seven full days after this notice is published. The earliest possible removal date is January 2, 2027.

## What to Tell Your User

If you rely on any of the five checks listed below, tell your agent which one and how you use it. Ask the agent to send that information through Instar feedback. A reported use pauses removal of that feature alone.

- The optional permission question log records when an agent may have asked for permission you already gave. The rules for permission stay in place.
- The extra Gemini capacity warning tells you when calls have been deferred. The retry process stays in place.
- Idle sleep control decides when an inactive agent could put its server to sleep.
- The missing login alert warns when a running session has lost its sign-in. Account checks and sign-in recovery stay in place.
- Periodic goal review compares a running session with your open priorities. Project reviews continue.

## Summary of New Capabilities

No action is needed unless you use one of the five features.

## Evidence

This release changes no settings or running behavior. The affected options under `monitoring` are `biasToAction.observeOnly` for the separate observation log, `geminiCapacityEscalation`, `agentSleep`, `missingLoginSession` and `goalRealignment`. Each removal will be reviewed separately.
