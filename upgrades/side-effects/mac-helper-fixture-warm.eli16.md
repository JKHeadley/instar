# Mac Desktop Helper Tests Start Their Stand-In Once First

**Change class:** correction — corrects: observed: the Mac desktop helper stand-in timed out in two tests on two days (desktop-displays 16 December, MacDesktopHostIdentity 20 December), each test's first helper call being the first launch of a freshly written program — surface: two desktop helper test fixtures

## What this is

Two tests check how the agent talks to its Mac screen helper. Instead of the real helper they write a small stand-in program and run it. On a Mac, the first time a newly written program starts is much slower than later times: on the busiest test machine about 130 to 190 milliseconds against 20. Each of these tests timed out once, on a different day, and in each the first call the test makes is the stand-in's very first start.

## What changes

Each stand-in now recognises one extra word and, given it, stops at once before writing or reading anything. Each test starts its stand-in once with that word before the calls it times, so the timed call meets a program that has already started once. No time limit is raised and no check is relaxed.

## How to undo it

Revert the change.

## What is not known

The records do not say which call timed out, so it is not proven that the first start was the slow one. If a later call was slow because the machine stalled, this change does not help. A third test of the same helper failed on 19 December for a different reason (it read a file that was not yet completely written); that is looked at separately.

## Seen before

- **Searched:** past failures of these tests, and earlier fixes of the same kind
- **Found:** two timeouts in about two weeks; an earlier change on 20 December did the same for another test
- **Differs:** the stand-in starts before the timed call, instead of the call getting longer

## What to decide

No action is needed from the owner.
