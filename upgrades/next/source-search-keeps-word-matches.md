# The search for who said something keeps the word matches behind the messages a model picked

## What Changed

When the model picks messages, they still come first, in its order. Behind them now stand the word matches that were hidden before, each message once, each marked "Word match only, no proof who said it". Ten word matches are shown instead of six. With three picks that are not among them, one answer holds up to thirteen messages.

## What to Tell Your User

When you ask me who said something, I now also show the other messages that share words with your question, not only the ones a model picked. They are marked as no proof.

## Summary of New Capabilities

None. The search that exists shows more of what it has already found.

## Evidence

Live searches are measured only after the installation. Then three questions written down before are asked ten times each, one at a time. Counted is how often the expected message is among those shown; nine of ten is the goal. One of them shares almost no word with its message and is expected to miss. In tests with invented messages: a message the model did not pick is shown behind the picked one, with its mark and only once; three picks come first and seven word matches follow; the same holds for the answer through the real server. Stored model answers were also replayed on the new code. That replay leaves out the answers of other computers, and it is no live run. In a comparison on a fixed set of other questions no message was lost and none was gained.
