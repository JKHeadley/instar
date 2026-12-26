# Three machine parts that nothing uses are removed

## What Changed

Three modules that were never connected, MachineLoadBroker, TransferOrchestrator and FencedOutbox, are removed. Placement and moving a conversation work as before.

## What to Tell Your User

Nothing to do. Three internal parts that never ran are gone. Your agent chooses a machine and moves a conversation exactly as before.

## Summary of New Capabilities

None. This is a correction.

## Evidence

A search of the whole program finds no file that loads any of the three; before this change only their own tests did. The type check is clean without them. One of the three stands in the folder of the message channel, but no message ever went through it, so a live test would show nothing.
