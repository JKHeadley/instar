# ELI16: The shared-store switchboard gets its own file

## What this change is

When an agent starts, one block of code in the main server file decides which kinds of shared records the agent's machines copy to each other. Examples are Chief of Staff state, Work Board cards, topic names and recommended services. That block reads about fifteen on/off switches and produces one list of switched-on stores.

The block sits in the middle of a very large function. TypeScript checks every possible path through a function, and it has a limit on how big a function it will analyse. This one has reached that limit. On 29 November, while merging Project Momentum, adding a single extra condition to the block made the build fail with "The containing function or module body is too large for control flow analysis". Any future change that touches the block would hit the same wall.

This change moves the block, unchanged, into a small function in a separate file (`src/core/resolveStateSyncStores.ts`). The server now calls that function with the same fifteen values the block used to read. The giant function gets smaller, so the next person to add a store has room to do it.

## What already exists

The logic is the same as before. A reviewer compared the new function body against the old block line by line and found it identical, apart from indentation. Every input is passed in, the evaluation order is unchanged, and when nothing is switched on the function returns the same object the block used to return.

## What is new

- The new file and its function.
- A test that pins the function's output across representative settings: everything off, each switch on by itself, the kill switches, and a mixed case. It also checks that the input is never modified.
- Seven existing wiring tests now check the new file for the store lines and check that the server passes each switch in.

## Safeguards

- There is no behaviour change and no new setting.
- Rolling back is a plain revert.
- An independent reviewer with no author context agreed with the change.

## What you need to decide

Nothing. This is a small internal refactor with no change to what agents do.
