# A reply that never left is sent again instead of being lost

## What Changed

When the connection to Telegram could not be opened, a message that was being sent again after a first failure was recorded as "may have arrived" and never sent again. The reason was two time limits of 10 seconds that ended at the same moment. Opening the connection now gives up after 8 seconds, so the server knows that nothing was sent and tries again.

## What to Tell Your User

After a network outage, fewer of my messages go missing.

## Summary of New Capabilities

None. This is a correction.

## Evidence

In one server's message store for 16 to 23 December 2026, 181 messages have no answer from Telegram. 102 of them ended at the 10 second limit. 82 messages first had a proven failed connection and were lost this way on a later try; of the 22 others with a failed connection, 21 arrived.
