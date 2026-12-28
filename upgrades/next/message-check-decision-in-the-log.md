# The check of outgoing messages leaves its decision in the log, without the message

## What Changed

The decision about each checked message stands in the server's log, with the rule and the reason and without the message.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: one held or hinted message has its line in the log of the server, and the text of the message is not in that line. A held message through the real route leaves its line with rule, decision, conversation and length; the text of the message is not logged. Where a sender went past a hint, their reason stands there, as before.
