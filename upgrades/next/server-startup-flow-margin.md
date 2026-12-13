<!-- bump: patch -->
## What Changed
Twelve existing blocks inside the server's startup function now each run as their own small async function, the pattern the function already uses for 48 other blocks. The code inside each block is unchanged.

## Why
The type checker refuses a function whose chain of branches reaches 2,000. The startup function had reached 1,995, so any further change to it would have failed the build. On 12 December two changes combined did fail. After this change the chain is 1,673.

## What Stays the Same
Startup does the same things in the same order, and errors behave as before.

## What to Tell Your User
Nothing; this is an internal build fix.

## Summary of New Capabilities
None.

## Evidence
The full type check is clean. The deepest chain was measured at 1,995 before the change and 1,673 after, with an instrumented copy of the TypeScript compiler.
