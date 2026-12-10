<!-- bump: patch -->

## What Changed

Five messages said something that was not true. Each now says only what the code does.

- The organization policy check, when it could not read an action or got no answer from the server, told the agent to "ask your person". Your person cannot run that check either, so the message now says the action was not checked (or, where it is held, to try again). Installed agents get the new hook on this update, because built-in hooks are rewritten on every update.
- The passkey instructions told the agent to "point them at the dashboard", but no dashboard screen offers the passkey controls. The line now says there is no such screen yet. Installed agents get the corrected line on this update.
- The page for approving a tool change said "The agent cannot approve this itself." The agent can read the PIN on its own machine, so the sentence was untrue and has been removed.
- The Devices page said "Removed." when the server answered that the removal was still waiting for a confirmation, while the device kept working. It now shows the server's own explanation, and says "Removed." only when the device really was removed.
- The dashboard sign-in said "Incorrect PIN" when the PIN had been accepted but the agent then could not be reached. It now says the agent cannot be reached and that the PIN was accepted.

## What to Tell Your User

A few messages used to tell you the wrong thing. If you remove a phone that approves changes, the Devices page now tells you it is waiting for your confirmation instead of saying it is gone. If the agent is down when you sign in to the dashboard, you are told it cannot be reached rather than that your PIN is wrong. I also no longer send you to a dashboard screen for passkey settings, because there is no such screen yet.

## Summary of New Capabilities

No new capability. Wording corrections, with a migration so installed agents get the corrected passkey line.

## Evidence

Unit tests: tests/unit/dashboard-phones.test.ts drives the Remove button against a 202 with the server's wording, a 202 without it, and a 200, and checks "Removed." appears only for the 200. tests/unit/dashboard-pin-signin-outage.test.ts runs the dashboard sign-in function with an accepted PIN and a failed health check (outage wording), a missing PIN route with a failed token (still "Incorrect PIN"), and a refused PIN. tests/unit/PostUpdateMigrator-passkeyLoginMethodBullet.test.ts checks the passkey line in new agents and its migration for installed agents (replaced once, idempotent, another section's dashboard pointer untouched). tests/unit/org-action-check.test.ts checks the policy hook no longer says "ask your person".
