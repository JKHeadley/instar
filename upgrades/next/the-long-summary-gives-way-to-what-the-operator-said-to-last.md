# What you said to last keeps its room after a long conversation

<!-- bump: patch -->

## What Changed

In the full recovery text after a compaction, the long-term view written by a model loses older paragraphs when the operator's lasting messages would otherwise not fit whole. Its opening and its newest part stay, it never goes below 4,000 characters, and a line says how much is missing and where the whole view is stored. The size of the full text stays the same.

## What to Tell Your User

After a long conversation I now read more of your own lasting wishes in full, and less of a summary about them.

## Summary of New Capabilities

None. This is a correction of how one text divides its room.

## Evidence

On a copy of a real long conversation, most lasting messages stood in the full text only as one line before, and most stand there whole with this change. A new case stands in `tests/unit/context-layer-standing-packet.test.ts`.
