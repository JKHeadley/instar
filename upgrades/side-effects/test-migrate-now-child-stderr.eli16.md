# A Failing Migration Test Now Shows What the Program Printed

**Change class:** capability — ladder: not applicable: no config flag, the migrate --now e2e test prints the child's stderr and stdout tail when it fails

## What this is

One test runs the upgrade step on a sample project and checks it finishes cleanly. On the shared test servers it has sometimes ended with an error code, and the failure only said the code was 1 instead of 0, which gives nobody anything to work from.

## What changes

When that check fails, it now also prints what the upgrade step wrote to its error output and the end of its normal output. What the test checks is the same.

This is carried, unchanged, from an earlier proposal (#4710) so it can go through the current short test path. The earlier proposal is left as it is.

## How to undo it

Revert the change.

## Seen before

- **Searched:** the e2e migrate tests and their failure output.
- **Found:** no earlier change for this case.
- **Differs:** adds diagnostics only.

## What to decide

No action is needed from the owner.
