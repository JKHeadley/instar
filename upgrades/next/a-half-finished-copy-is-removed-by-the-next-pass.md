# A half-finished copy is removed by the next pass

## What Changed

A half-finished spare copy of the installation is removed by the next pass instead of staying for good.

## What to Tell Your User

I keep a spare copy of the version I am running. If making it is cut short, I now clear the half-finished folder away with the next try, so it no longer takes up your disk.

## Summary of New Capabilities

None. This is a correction.

## Evidence

After the next pass that runs out of time, the record is read once: it names the folder, and the pass after it has removed the folder. A made-up pass that runs over its time leaves its folder in the record, and a pass after a restart removes it. A recorded folder that is already gone is dropped without an error. A removal that fails four times keeps the same entry, starts no second copy, and ends once removal works. The full list of tests around the spare copy runs in the screen before the change is published.
