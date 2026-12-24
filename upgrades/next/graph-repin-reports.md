# Upkeep of shared conversations no longer reports a false fault

<!-- bump: patch -->

## What Changed

Each machine keeps a signed confirmation from every other machine for the shared conversations. Once all are held, the server still offers the set again at intervals. When a machine did not answer that repeat, the server reported "Conversations synchronization remains pending", which was not true. A failed repeat now writes one log line per machine and reason a day and no fault report. A first delivery that fails is reported as before.

## What to Tell Your User

My list of faults no longer fills up with a notice about shared conversations that was not a fault.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 24 December at least 26 of the 100 places in the fault list held this notice within six hours, about one every 15 minutes, while all five confirmations were held. `tests/unit/conversation-graph-pin-failure-throttle.test.ts` drives the real delivery with every confirmation held and a machine that refuses, and then with one still missing.
