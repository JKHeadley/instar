# The Package Test Packs Once

**Change class:** correction — corrects: observed: the package test packs the whole product a second time only to read the mode of one command file, which took 35 of its 38 seconds — surface: where the executable-bit case of that test reads the mode

## What this is

One test checks that everything the agent needs is in the package we publish, and that its command can be run.

## What was slow

It packed the whole product twice. The second time was only to look at one file's permission, and took 35 seconds.

## What changes

The first packing already reports that permission, so the test reads it there.

## How to undo it

Revert the change. The agent itself is not touched.

## Seen before

- **Searched:** the history of package-completeness.test.ts and every test that runs npm pack
- **Found:** 2026-10-31, #2521, made the packing in this file repeat itself when another test removes a helper file; 2026-12-05, commit 21a4c86f79, reads only npm's own JSON from the list
- **Differs:** both made the packing safer; neither asked whether the second one is needed

## What to decide

No action is needed from the owner.
