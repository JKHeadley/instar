<!-- bump: patch -->
## What Changed
Nine values in the server's startup function are declared in a form that keeps their full type, so the type checker no longer treats them as always empty after the startup blocks that fill them in.

## Why
After twelve startup blocks moved into their own functions (#4622), the checker treated ten later uses of these values as always empty, which weakens checking of future edits there.

## What Stays the Same
The compiled server is byte-identical, so nothing changes when it runs.

## What to Tell Your User
Nothing; this is an internal type-checking fix.

## Summary of New Capabilities
None.

## Evidence
The full type check is clean. A probe over every use in the file found 10 uses of these nine values typed as always empty before, and 0 after. The compiled JavaScript is identical before and after.
