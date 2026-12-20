# Tests Stop Writing the Same Large Program Over and Over

**Change class:** capability — ladder: not applicable: no config flag, test fixtures make a real clone of the Node program on a Mac where they wrote a full copy

## What this is

Some tests check how the agent repairs itself. Each one needs its own private copy of Node, the 113 MB program that runs the agent.

A Mac can make such a copy instantly. It marks the new file as sharing the old file's data and writes nothing until one of them changes. The tests asked for exactly that. But Node does not support it on a Mac. It made a full copy instead and gave no warning, so these tests wrote the whole program to disk again before each test.

## What changes

The tests now ask the Mac's own copy tool, which does make the instant kind. Measured on our test machine, a copy went from 0.1 to 3.4 seconds down to a few thousandths of a second, and from about 125 MB written to about nothing.

## What stays the same

Each test still gets a separate file. Changing it never touches the real program. On Linux the copy is made as before. No part of the agent itself changes.

## What we do not know yet

How much time a full test run saves. We can only tell by running it.

## How to undo it

Revert the change.

## Seen before

- **Searched:** every place that asks for this kind of copy.
- **Found:** no earlier note that it does not work on a Mac.
- **Differs:** the copy is now made by a tool that supports it.

## What to decide

No action is needed from the owner.
