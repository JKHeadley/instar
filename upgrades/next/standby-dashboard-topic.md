<!-- bump: patch -->

## What Changed

Only the machine that holds the lead now creates, verifies or renames the Telegram Dashboard topic. A standby machine used to run the same boot step: with no Dashboard topic id it tried to create a second topic, and with no bot token it sent a tokenless request that Telegram answered 404. A standby now leaves the topic alone, and no machine calls Telegram for it without a bot token. A machine with Telegram enabled but an empty bot token now says so at boot, because it could not send any Telegram message if it took the lead.

## What to Tell Your User

Nothing changes for you on a single machine. If your agent runs on more than one computer, only the leading one manages the Dashboard topic, so you will not see a duplicate Dashboard topic or a pinned link from the wrong computer. If a standby computer is missing its Telegram key, your agent now notices at startup instead of when that computer takes over.

## Summary of New Capabilities

A missing Telegram bot token on any machine is reported at boot, with what it would cost on takeover.

## Evidence

tests/unit/telegram-dashboard-topic-lead.test.ts covers a standby with a real token (no create, no verify, no Telegram call, with and without the shared topic id), the lead with an empty token (no Telegram call, reason named), the lead with a token (creates the topic), and the server passing the live lead state as the only call. Diagnosed on the M5 (incumbent boot 2026-12-08 03:41:40 UTC): empty token, no Dashboard topic id, standby.
