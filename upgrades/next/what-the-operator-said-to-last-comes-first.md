# What you said to last comes first after a long conversation

<!-- bump: patch -->

## What Changed

The recorder that notes what the operator decides now also marks, in the same model call, whether a message still holds once it is answered. The short recovery text after a compaction starts with the framing and the newest three messages, then lasting messages whatever their age, then unmarked ones, and single orders and questions last. Lines that only point at another line, lists of entry numbers and long keys no longer stand in the short text. The mark is stored on the machine that made it.

## What to Tell Your User

After a long conversation I now look first at the wishes you meant to last, also the older ones, before orders that are already done.

## Summary of New Capabilities

None. This is a correction of what the short text shows first.

## Evidence

On copies of three real conversations, the short text held about half of the lasting decisions on a list made beforehand, and about two of three with this change. New cases stand in `tests/unit/context-layer-user-corpus.test.ts` and `tests/unit/context-layer-standing-packet.test.ts`.
