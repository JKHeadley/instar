# A message that may be a stop is not left waiting when nobody could judge it

## What Changed

If nobody could judge whether your message is a stop, the running step is interrupted and the agent reads your message at once, with the note that it may be a stop. Before, it waited its turn.

## What to Tell Your User

If you write Kill it, now, and the check has no answer, the agent stops the step it is in, reads your message and decides.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The end-to-end test sends the same message over both ways: in ten situations each it compares what reached the session, in which order, and how often each model was asked. Eleven planned cases fail without the change and pass with it, among them eight that send a message through the real Telegram ways to a simulated session. Controls: an unsure answer, another sender, no key, the check switched off and an unreadable store all give an ordinary delivery without a key press. A message that is delivered twice interrupts once.
