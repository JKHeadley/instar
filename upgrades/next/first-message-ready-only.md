<!-- bump: patch -->
## What Changed
A starting session no longer types its first message into a screen that is not its prompt. If a question or choice screen is showing when the message is due, the agent holds the message instead of pressing Enter on that screen.

## Why
On 14 Dec, sessions moved to another subscription account quit right after starting: the first message was typed into an account screen, and its Enter picked "Exit". Any unexpected screen could be answered the same way.

## What Stays the Same
Sessions that start normally get their first message exactly as before. A held message is not lost: it is delivered again when the server restarts, and the next message to that conversation starts it again.

## What to Tell Your User
If a conversation ever meets an unexpected screen while starting, it now waits instead of answering that screen by accident, so it cannot quit on its own that way.

## Summary of New Capabilities
The first message of a session is typed only once the prompt is positively showing; any choice screen holds it.

## Evidence
Unit tests in tests/unit/inject-refuses-menu-pane.test.ts: after a startup timeout, a still-loading screen, an unreadable screen and an unknown choice screen get no keys; a choice screen or menu that opens just after the prompt appeared, even at the moment of typing, gets no keys; the ready prompt and a redraw that returns to it within a few seconds still get the message.
