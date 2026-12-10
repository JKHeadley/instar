<!-- bump: patch -->
## What Changed
Typing "unstick", "quiet", "resume" or "restart" in a Slack conversation now reaches the standby helper that watches the session. Before, the Slack wiring converted the Slack sender id (letters and digits, such as "U0123ABC") to a number, which always gave 0, and the standby helper then checked that 0 against the list of allowed Telegram user ids. Whenever that list had any entry, every Slack standby command was silently ignored, so a person asking to unstick a stuck session in Slack got nothing. Slack already checks the sender against its own allowed Slack users before any standby command is passed on, so the wiring now tells the standby helper the sender was checked by the channel. Telegram commands are checked exactly as before.

## What to Tell Your User
If a conversation with me in Slack gets stuck, typing "unstick" there now works. Before, Slack quietly ignored it. Nothing else changes, and you do not need to do anything.

## Summary of New Capabilities
No new capability. Existing Slack standby commands now work as documented.

## Evidence
Code reading of the main branch at 9652a7e0: src/commands/server.ts line 21260 called presenceProxy.handleCommand with parseInt(userId, 10) || 0 for a Slack user id; src/monitoring/PresenceProxy.ts lines 917 to 919 return false when the allowed list from getAuthorizedUserIds (src/commands/server.ts lines 20221 to 20226, the first messaging adapter's numeric ids or the prompt-gate owner id) is non-empty and does not include that number. The Slack adapter runs its fail-closed allowlist (src/messaging/slack/SlackAdapter.ts lines 1820 to 1826, isAuthorized at line 960) before calling onStandbyCommand (line 1898). A new unit test (tests/unit/presence-proxy-slack-standby-sender.test.ts) shows the old drop, the fixed path, and that the numeric check still refuses an unknown numeric sender.
