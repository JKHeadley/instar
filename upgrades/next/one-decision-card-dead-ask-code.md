<!-- bump: patch -->
## What Changed
Code that could ask the owner a question, but that nothing in the product ever reached, is deleted, with the tests that existed only for it. Keeping it around invited someone to wire it up later outside the one decision card, which would put a stray question in front of the owner or let the agent record an answer the owner never gave.

- The model-routing confirmation prompt (TelegramConfirmer and its reply transport) is gone. Both of its callers, the `instar route` command and the framework-router test route, passed no topic, so the prompt was never sent. Routing still returns the catalog default exactly as before.
- The unused health-notice builder that ended each notice with "reply ... and I'll take a look" is gone, and the agent-health lane's welcome text no longer promises a reply-able next step.
- The Telegram `/desktop <id> <code>` approval path is gone. The server runs remote desktop in PIN mode and only ever set this handler to nothing, so a `/desktop` message could never approve anything; it only produced a "not accepted" reply. A `/desktop` message is now an ordinary message.
- The old remediation proposals page (dashboard/proposals.html), which asked for the agent's secret token in the browser, is gone. Nothing linked to it. The proposals API is unchanged.
- The per-topic "auto-approve all / relay all" switch (GET and PUT on the prompt-gate topic override route) is gone. It was stored and never read by anything.
- The evolution notice formatter that told the owner to reply "approve" or "undo" with a proposal id is gone. Nothing sent those notices and nothing handled those replies.

## What to Tell Your User
Nothing changes for you. None of these questions ever reached you; this removes them so they cannot appear by accident later. Decisions I need from you keep coming as one clear card.

## Summary of New Capabilities
No new capability. Dead code that was never reachable is removed.

## Evidence
Code reading of the main branch at 9652a7e0, searching src/server, src/messaging, src/commands, src/core, src/monitoring, src/templates and dashboard one folder at a time:
- The confirmer is only called at src/providers/uxConfirm/FrameworkModelRouter.ts:229, after the no-topic return at :178; both callers pass `telegramTopicId: null` (src/server/routes.ts:53469, src/commands/route.ts:220).
- `buildHealthNotice` (src/messaging/TelegramAdapter.ts:5857) has no caller.
- The desktop handler is only ever set to null (src/server/AgentServer.ts:11180) and the server builds remote desktop in PIN mode (src/server/AgentServer.ts:4774).
- Nothing names dashboard/proposals.html except the design screen inventory entry, removed here.
- `topicOverrides` and `autoApproveAll` appear only inside the two removed routes (src/server/routes.ts:51751-51808).
- `formatNotification` and `formatDigest` of the evolution system (src/core/AutonomousEvolution.ts:353-440) have no caller outside their unit test.
