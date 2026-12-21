# Account placement history survives a restart

## What Changed

Instar keeps a history of which subscription account it chose for each session. A new record is now written at once in the background, and an orderly shutdown writes what is left before the server ends. Before, records still in memory were lost on every restart.

## What to Tell Your User

The history of account choices no longer loses its latest entries when Instar restarts. How accounts are chosen is the same.

## Summary of New Capabilities

None. An existing history is more complete.

## Evidence

Unit tests cover a record after an empty write, records that arrive during a write at shutdown, a failed write, and a stop without any record. The change has not been run on a live agent.
