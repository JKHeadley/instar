---
title: A possible stop can be judged with its conversation
requires: telegram
---
A Telegram message that is not an exact stop command, such as "cut that out", is judged by a small model. With `externalOperations.sentinel.readConversation` set to `true` in `.instar/config.json` (off by default, read at server start), the judge also gets up to three messages before it, so a remark about the thing being made no longer interrupts the work.
- **Ask the owner first:** those earlier messages then go to the same model providers as the message itself. Turn it on only on the owner's yes, on every machine of the agent, and restart the server at a quiet moment.
