# A Packaging Test Packs Only What It Checks

**Change class:** capability — ladder: not applicable: no config flag, one test packs a small folder with the real packing list and no source file changes

## What this is

One test proves that the agent's constitution is part of what we publish. It did that by packing the whole product, more than 9,700 files, and then looking at seven of them. That took 13 to 49 seconds every time.

## What changes

The test packs a small folder with those files and the real packing list. That takes about half a second.

## What stays the same

It is still a real package, and the same seven files are compared. If the packing list or the build left one out, the test would still fail. If the small folder could not stand for the real product, the test says so and fails. The agent itself does not change.

## How to undo it

Revert the change.

## Seen before

- **Searched:** the history of standards-registry-asset.test.ts and every test that runs npm pack
- **Found:** 2026-11-25, two batches of test speed fixes that touched this file
- **Differs:** both kept packing the whole product; this one packs only the folder the case is about

## What to decide

No action is needed from the owner.
