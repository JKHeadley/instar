# A command that only writes a file is not taken for a message

## What Changed

The message check no longer stops a command that only writes a file.

## What to Tell Your User

Nothing to do. The hook is replaced with the update.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Nothing was measured. The extra step runs only when the first search has found something. Twenty-two commands go through both copies of the hook. Four only write a file and pass; they are stopped without the change. Eighteen send something, each in another way, and are checked as before.
