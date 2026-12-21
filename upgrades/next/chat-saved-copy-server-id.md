<!-- bump: patch -->

## What Changed

A message sent from the dashboard's chat page no longer shows twice for a moment. The page now gives its saved copy of the message the same id the server gives it, so the page treats the two as one message as soon as the server's copy arrives. A second message with the same words now shows at once as its own message.

## What to Tell Your User

A message you send from the dashboard's chat page shows once, even for the moment before the agent confirms it, and sending the same words twice shows both.

## Summary of New Capabilities

No new capability.

## Evidence

Reproduced on 2026-12-20 against main by Ladder Operations, by calling the chat page's own code (the events merge, the own-row check, setBubbles and the saved-copy layout) with a pending send, then the server's row for it, then the send's acceptance, and recording what reached the painter.

- Before: with the server's browser mark on the row, the painter received 1, 1, 1 bubbles. Without the mark it received 1, 2, 1: the saved copy and the server's row together, until the send was accepted.
- The same replay showed the page's same-words rule hiding a different pending send of the same words.
- After: the saved copy carries the server's message id from its first paint, so the server's row replaces it on arrival with or without the mark, and only that row does. The page tests that hold the send's answer open record the bubbles after every change: one throughout, marked or not; two (never three) beside an earlier message or another browser's message with the same words.

How often a person saw the double, and for how long, was not measured. Nothing was sent twice: only the display was doubled.
