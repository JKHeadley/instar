<!-- bump: patch -->
## What Changed
When the agent's sign-up policy is "admin-only" and someone new messages the agent on Telegram, the admin is told about the join request in the Lifeline conversation. That notice used to say "To approve: /approve CODE" and "To deny: /deny CODE", but nothing in Instar handles either command, so an admin who replied with one got no result and the person waited forever. The notice now offers no command. It says the person asked to use the agent, that they do not have access, that the request is recorded, that there is no approve or deny command yet, and that the person gets in once their Telegram ID is added to the agent's allowed Telegram users (the admin can ask the agent to do that). Doing nothing keeps them out, as before. The request is still recorded so a real approval card can use it later.

## What to Tell Your User
When someone new asks to use me on Telegram, the message I send you no longer tells you to type an approve or deny command, because those commands never worked. It tells you who asked and that they have no access. If you want to let them in, just ask me to add them. If you do nothing, they stay out.

## Summary of New Capabilities
No new capability. An existing notice stops offering a command that does nothing.

## Evidence
Code reading of the main branch at 9652a7e0: src/commands/server.ts lines 10695 to 10713 sent the "/approve" and "/deny" notice. A search for a handler found none: no match for "/approve", "approvalCode" or "resolveRequest" in src/messaging; in src/commands only the notice itself; in src/server and src/users only the JoinRequestManager definition (src/users/UserOnboarding.ts line 287 defines resolveRequest, which nothing calls). A new unit test (tests/unit/join-request-notice-no-dead-command.test.ts) checks the notice names the person and their Telegram ID and contains neither command.
