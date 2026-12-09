<!-- bump: patch -->
## What Changed
A Telegram reply to one of the agent's own messages now reaches the session with a bounded quote of that message (`[replying to your earlier message: "…"]`, at most 300 characters). Only the bot's own messages are quoted; the message content used for confirmations, slash commands and the emergency stop is unchanged.

## What to Tell Your User
When you reply to one of my older messages in Telegram, I now see which message you are answering, so a short "yes" goes to the right question. You do not need to do anything.

## Summary of New Capabilities
Telegram replies to the agent's own messages carry `metadata.replyToText`, and the session text shows the quoted message.

## Evidence
On main, TelegramAdapter kept only `replyToMessageId` and the session text builder took no reply argument, so a reply arrived as a bare line (CMT-2681). Two unit tests cover quoting, the cap, the caption case, refusal to quote a person or another bot, and the no-reply case.
