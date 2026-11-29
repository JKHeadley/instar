# Web Chat Origin Line — Plain-English Overview

> The one-line version: the web chat now shows, under each agent message that has one, the small line Telegram already shows saying which machine, engine and model answered, or that the message was automated.

## The problem in one breath

When the agent answers in Telegram, a small grey line under the message says where the answer came from, for example "echo · Mama PC · Codex · gpt-6.2-sol", or "automation" for a scheduled notice. The web chat in the dashboard showed only the message text and the time, so the owner could not tell which machine or engine had answered.

## What already exists

- **The Telegram footer**: the origin line under agent messages in Telegram, built from what the server recorded when the message was sent, and following the owner's display settings (show the machine, the engine, the model, or none).
- **The ready-made line on history reads** (shipped just before this change): when the app or the web chat asks the server for a conversation's history, each agent message now carries that same line already worded, so a screen only has to show it.

## What this adds

The web chat shows that ready-made line in small faint text between the message and its time, for app, Telegram and Slack conversations. It shows nothing when the server sends no line: display switched off, nothing recorded, or a server too old to send one.

- Telegram history reads from the web chat ask the server to include the line.
- When a quick refresh comes from a machine that did not record a message, the web chat keeps the line an earlier fuller read found from the machine that did, instead of letting it flicker away. It drops the line when the server says definitely (recorded here, no record, two conflicting records, or a display setting changed).

## The safeguards

- The line is placed as plain text, never as web page markup, so nothing in it can run or change the page.
- A line that is too long or holds invisible control or text-direction characters is not shown.
- Only agent messages get a line, by the same checks the server uses; the owner's own messages and other Slack participants never do.

## Known limits

- If a display setting changes while a conversation is open, older messages may keep or lose their line until the conversation is reopened and paged back.
- An app reply that arrives live, while its conversation is open, shows its line once a later history read returns it.
