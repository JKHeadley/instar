# An update nobody asked for waits ten minutes before it goes out

## What Changed

When an agent writes an update in Telegram that nobody asked for, the message is accepted at once and goes out by itself ten minutes later. Until then the session that wrote it can put a new text in its place or take it back. Everything else goes out at once, as before.

## What to Tell Your User

You get fewer updates that are already out of date when they arrive. If something changes in the ten minutes after your agent wrote an update, it corrects the waiting message instead of sending a second one. Answers to you, questions, urgent messages and everything in a conversation in which you wrote in the last two hours still arrive at once. If you write while an update waits, your agent is told and can include it in its answer. Nothing is dropped silently: without a decision, the update goes out at its time.

## Summary of New Capabilities

- An update nobody asked for rests ten minutes. The setting `messageOrigin.restUnasked.minutes` of the Telegram entry changes the time; 0 switches it off.
- The reply script answers "WAITS: goes out by itself at 15:42" with a number. `--replace NUMBER` puts a new text in its place, `--withdraw NUMBER` takes it back, `--critical "why"` sends a message at once.

## Evidence

Cases with the real reply route, message store and reply script, and with two machines: nothing goes out before the time and exactly one message after it, also after a restart and when another machine has taken over sending; replaced, withdrawn, or both at the moment of sending, there is one message or none, never two.
