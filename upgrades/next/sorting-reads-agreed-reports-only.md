# The sorting of reports reads only what their senders agreed to

## What Changed

The sorting of feedback reports and the readiness review read a report only if its sender agreed that an AI may read exactly that text. They read at most 50 such reports a day. Groups in which nobody agreed stay where they are. The model sees a neutral name in place of the number of a group.

## What to Tell Your User

Nothing to announce. If somebody asks who reads their report: an AI reads it for sorting only after they agreed to exactly that text, and not any more after they take it back.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On the code before this change, the new cases find invented words without permission in what the model is given. New cases cover a mixed group, a neighbour without permission, a permission taken back, a text changed after its approval, an unreadable store, the daily limit across a restart, and the number of a group in all three texts for a model.
