# After a takeover a waiting message goes on at once

## What Changed

When one of your machines takes over a conversation from another that is gone, a message that waits there goes on at once instead of at the queue's next look. Switching the takeover off, putting it into practice mode, or leaving out a machine now counts from the next round, without a restart.

## What to Tell Your User

Nothing. If you have only one machine, nothing changes for you.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One takeover on 25 December 2026: taken over at 14:01:14 Pacific, the waiting message delivered at 14:03:32. New cases: a takeover wakes only its own conversation, and a failed wake is caught and logged; the three settings count from the next round; switching on needs a start with the takeover on; every other setting stays as at the start; a list that cannot be used keeps the machines left out at the start, while an empty list counts as empty; and a waiting message of the conversation is delivered while a later one of another keeps waiting. Six of them fail without the change.
