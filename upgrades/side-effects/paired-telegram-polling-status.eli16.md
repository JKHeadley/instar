# How to Tell Which Computer Is Checking Telegram

**Change class:** correction — corrects: observed: on 2026-12-16 a standby could lack a fresh activity report and a cancelled poll start could leave a request running after its pending flag cleared — surface: src/lifeline/TelegramLifeline.ts, src/lifeline/currentPolling.ts, src/messaging/TelegramAdapter.ts, src/commands/server.ts, src/server/AgentServer.ts, src/server/routes.ts

One computer usually checks Telegram for new messages while the other waits. A quiet computer might be on standby, or it might still be finishing a request. An older report could make those situations look the same.

The new check shows whether the server was set up only to send messages and whether it is checking for new ones. It separately shows what the background process reported and when. If a request is still winding down, the report can say that the answer is unknown.

## Seen before

- **Searched:** I searched the polling and standby specifications for “pollingActive”, “poll-active”, “boot hold” and “standby”.
- **Found:** On 2026-11-21, #3630 kept standby startup quiet while preserving emergency restart.
- **Differs:** This correction reports the outcome of startup and tracks requests that are still finishing. It leaves the startup decision alone.

A previous reading can stay visible for up to 30 seconds if a new one fails to save. Check when it was recorded and whether the active computer recently reached Telegram. This report cannot start or stop either computer.
