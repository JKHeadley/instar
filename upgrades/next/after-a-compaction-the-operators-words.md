# After a compaction the agent keeps your words

<!-- bump: patch -->

## What Changed

After a compaction an agent receives a short text about its conversation. Entries in its list of decisions that held no words of the operator, mostly the agent's own proposals, no longer stand there. The room goes to the operator's own messages. The full version lists those entries apart and says that they do not carry the operator's words. Before the text is built, the marks that say which messages are the operator's are brought up to date.

## What to Tell Your User

After a long conversation I now keep more of what you told me, in your own words. You should have to repeat yourself less.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Built from copies of three real conversations on 25 December 2026: the short text held 8, 5 and 0 messages of the operator before and 15, 16 and 17 after, within the same limit of 6,000 characters. Of 16 lasting decisions that had reached the agent nowhere, 7 now stand in it word for word. New cases stand in `tests/unit/context-layer-standing-packet.test.ts`.
