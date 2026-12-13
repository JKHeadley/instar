<!-- bump: patch -->
## What Changed
When a graph peer or witness request fails at the network level, the error now says how it failed: timed out, connection reset, refused, unreachable, closed, or a bad answer. Before, the witness client said only "fetch failed" and the peer request said only "graph-peer-unavailable", so a timeout could not be told from a dropped connection.

## What to Tell Your User
Nothing changes for you. When a sync between machines fails, its cause can now be found.

## Summary of New Capabilities
No new capability. Two error messages carry a fixed cause label.

## Evidence
Studio main checks, 12 Dec 2026: graph-native-member-loss-store failed its first pass with `TypeError: fetch failed` from GraphWitnessClient (20:34Z), and conversation-graph-replication-runtime with `graph-peer-unavailable` (10:56Z). Neither said whether it was a timeout or a reset, so neither cause could be fixed.
