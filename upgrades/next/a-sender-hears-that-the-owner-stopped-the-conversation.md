# A sender hears that the owner stopped the conversation

## What Changed

When one session of your agent writes to a conversation you have stopped, it is now told that you stopped it and when, and that it should wait until you write there again.

## What to Tell Your User

Nothing to do. A conversation you stopped stays stopped until you write there.

## Summary of New Capabilities

None. This is a correction.

## Evidence

After the installation the trial of 26 December 2026 is repeated once with the same test agent: a stopped conversation gets a message from another session. The answer must name the stop and its time, and no session may start. The tests use the real message store, router, retry and stop record, with made-up sessions. After a stop and each of four ways a session can end, the answer holds the sentence and nothing starts, also after a server restart. The same holds for a stop of everything, for a stop on an earlier day, which is named with its day, and for the notice when the message is given up. The sentence does not appear without a stop, when the conversation runs again, when the owner wrote after the stop, or when the record cannot be read. A message marked as a report hears what it hears today. One case goes through the real server and its route.
