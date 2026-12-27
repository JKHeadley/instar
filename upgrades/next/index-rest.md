<!-- bump: patch -->
# A finished message index no longer holds up the server

## What Changed

The index for search by meaning now rests once it is complete. Until now the agent looked up every older message again on every round, which could keep its server from answering for seconds.

After a complete pass the older messages of a source are left alone for an hour. The newest ones are still checked on every round, so a new message is found by meaning as quickly as before. While messages are looked up, the server gets a turn after every 25.

**What takes longer:** an older message that was edited, or that came late from another computer, can be missing from search by meaning for up to an hour plus the next pass. Keyword search, which is the default, finds it at once.

## What to Tell Your User

Your agent stands still less often when it has a long history of messages. Search works as before. Only if you search by meaning, an older message that was edited, or that came late from another of your computers, can be missing for a good hour.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The server of one agent was measured for 45 seconds on 27 December 2026. The index work took 4.2 of 19.9 seconds of computing, in one piece, although every message was already indexed. Two tests hold the repair: a complete index is left alone until the hour is over and an edited message is found afterwards; and the server gets a turn while indexed messages are looked up.
