# A server that is stopped and started again keeps the lead without waiting for a sleeping machine

## What Changed

Before a restart that the server asked for itself, the leading machine extends its lead over the restart, and one answering machine is enough at the next start. A stop from outside (a signal, `launchctl`, an installation) skipped that step. The next start then asked every known machine and counted a silent one as gone only after three questions over at least 45 seconds. The shutdown handler now takes the same step first when no restart was announced. All rules at the start stay as they are.

## What to Tell Your User

After an update from outside, your agent answers about a minute sooner when one of your machines is asleep or switched off.

## Summary of New Capabilities

None. The existing extension also covers a stop that nobody announced.

## Evidence

25 December 2026, a machine with four known peers, one of them silent: the start of 1.3.2557 took 107.6 seconds until ready; 64 of them it waited for the silent peer. The start before, with every peer answering, took 24.6 seconds. An announced restart on 24 December with one silent peer took 24.3 seconds. The new test is red without the change. Not yet observed on a running machine.
