# A message that arrives out of sight is no longer marked as read

## What Changed

A new message that arrives while you read further up in a conversation now stays unread until you reach it. And a conversation you have just opened keeps showing its newest message when the line about the live session appears.

## What to Tell Your User

If a new message arrives while you read older ones, its unread count stays until you go to the end or press New messages. You need to do nothing else.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Real page in Chrome, both versions, moved by wheel and keyboard, made-up messages, 25 December 2026. Before: with the reader 953 to 1,025 pixels above the end the new message was reported as read at once; a message that arrived during a running report was not reported afterwards. After: nothing is reported until the end is reached, then exactly one report, by wheel and by New messages with Enter. Session line: before, 49 pixels lost and the next message 202 to 225 pixels out of sight; after, followed at both sizes. Ten cases run the page with its own controls and simulated read reports. Five fail without the change: the report is held above and sent once at the end; New messages from the keyboard, without any scroll event; a message that comes into sight while a report is running; a report that ends while the reader is above; a reader at the end when the session line appears. Five pass before and after: a reader who moved up or came for one message keeps their place; short and long conversations opened normally are read; a window without the focus reports nothing until it gets it; a conversation opened in the background that rests a little above its end is read when the window gets the focus; a refused report is not repeated by scrolling.
