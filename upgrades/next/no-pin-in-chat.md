<!-- bump: patch -->
## What Changed
The "fix dashboard" command in the Agent Attention conversation no longer sends the dashboard PIN in its reply. Before, it answered "Your dashboard already has a PIN: " followed by the PIN, or "Done! Generated dashboard PIN: " followed by a new one. The PIN guards the owner's approvals, and chat text is stored, synced across machines and read by the agent, so the value should never be there. The reply now says that the dashboard has a PIN and where to find it: in the agent's settings on the machine that runs it, or on the Dashboard PIN page in the Instar app after Face ID where that page is turned on. Generating a PIN when none exists works as before.

## What to Tell Your User
When you ask me to fix the dashboard, I no longer write your dashboard PIN into the chat, because chat messages are kept and copied between machines. I will tell you the dashboard has a PIN and where you can see it instead. Nothing else changes, and you do not need to do anything.

## Summary of New Capabilities
No new capability. An existing command stops exposing a credential in chat.

## Evidence
Code reading of the main branch at 9652a7e0: the "fix dashboard" branch of the fix-command handler in src/commands/server.ts (lines 664 to 675) sent the PIN value to the Agent Attention topic through the Telegram adapter's sendToTopic, in both the existing-PIN and new-PIN replies. A new unit test (tests/unit/fix-dashboard-no-pin-in-chat.test.ts) drives the handler with a stored PIN, a vault-backed PIN and no PIN, and checks the sent text never contains the value.
