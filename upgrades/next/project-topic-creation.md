# Project chats are filed under their project when created

<!-- bump: patch -->

## What Changed

`POST /telegram/topics` accepts optional `projectId` and `projectVersion`. When both are given, the server verifies the project is active, the machine holds the shared write lease and the version is current before creating the Telegram topic, then binds the new topic to the project through the registry's version-checked update before returning success or sending the first message. Failures after creation return the exact topic id; a same-name existing chat is never adopted. Success requires the binding read back from the durable store, and a fresh id already held by another project is refused. Separately, `InitiativeTracker.update()` no longer leaves an unsaved value in memory when its JSON save fails. The route's `messageSent` now reports real delivery (a quietly recorded first message reports `firstMessageHeld`), and the route uses the outbound-messaging request budget. Callers without the fields are otherwise unchanged.

## What to Tell Your User

When I start a new chat for one of your projects, it now appears under that project straight away, instead of sometimes showing up as a loose chat that I have to file afterwards.

## Summary of New Capabilities

- Create a Telegram chat already bound to a registered project in one step, with safe retry and conflict reporting.

## Evidence

`tests/integration/project-topic-creation.test.ts` (15 tests, including late success and late refusal under the production request-timeout middleware, plus a tracker test for the failed save: bind before success and exact replay, refusal before any Telegram call, no adoption by name, version conflict during creation, lease lost during creation, failed first message plus replay, ordinary creation unchanged). Existing route tests (`telegram-issue-topics-route`, `mobile-app-people-roles`, `server`, `route-completeness` and others touching the route) pass.
