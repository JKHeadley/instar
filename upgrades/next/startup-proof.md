<!-- bump: patch -->
# A lost sign of life after a restart is sent again

## What Changed

After a start of the server, the message fetcher now repeats its first report every 15 seconds until the server has answered. Before, a lost report was followed by the next one only after 15 minutes, and the check after a restart could record that the message fetcher was missing although it was running. A lost report is now visible in the log of the message fetcher.

## What to Tell Your User

After a restart of the computer, your agent notes less often that a part of it is missing although it is there.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Read on one of our own machines on 26 December 2026: 11 checks after a restart, 5 of them failed, each time with the message fetcher named, once with the server as well. On 25 December the seven other checks passed. That exactly this lost report was the reason on that day is not proven, because a lost report left no line.
