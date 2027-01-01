# A short answer in a Slack thread comes with the message it answers

## What Changed

When you answer a message of the agent in a Slack thread, the session gets your answer together with the beginning of the message that opened the thread. This holds when a session is running and when one has to be started, and also when the message is passed on to another computer.

## What to Tell Your User

In Slack you can answer a message of mine in its thread with one word, such as "yes" or "the second one", and I see which message you mean. This holds for the message that opened the thread, if I wrote it.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The look on 30 December 2026 used the installed program and an invented channel. How often real answers were affected was not counted. Two cases send a Slack event through the real adapter and the server's own dispatch, with 31 other messages in between: once into a running session, once into one that has to start. Without the change both fail on their assertion, because the quote is missing. Six further planned cases cannot run without the change, because the functions they test are new; they are no proof of the fault. They cover the lookup at Slack after a pass-on, other authors, a failed lookup, length and masking, the words of a person that the agent posted for them, and two answers in quick succession. No real Slack message was sent.
