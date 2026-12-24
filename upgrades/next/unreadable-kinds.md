# A voice message or video in Telegram no longer disappears without a word

## What Changed

A voice message, audio file or video sent in Telegram ended without an answer, a notice or a log line. The sender now gets one plain notice in the same topic, which says that the message could not be opened and asks for text. One line goes to the log. Where the server receives the messages itself, voice messages are still turned into text.

## What to Tell Your User

If you send me a voice message, an audio file or a video in Telegram that I cannot open, I now tell you so and ask you to send it as text. Before, you heard nothing.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Read in the code of both ways in which a Telegram message arrives. The new tests send each kind through the lifeline and through the server's own polling, with stand-ins for Telegram: one notice in the same topic and one log line per kind, no notice for a person who is not allowed, and an unchanged way for voice messages the server can turn into text. How often it happened before is not known, because it left no trace. Not yet seen on a live server.
