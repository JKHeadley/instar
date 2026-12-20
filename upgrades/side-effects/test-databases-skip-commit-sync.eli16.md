# Tests Stop Waiting for the Disk After Every Small Write

**Change class:** capability — ladder: not applicable: no config flag, the shared test setup opens test databases in a lighter sync setting and no source file changes

## What this is

Some parts of the agent keep records that must survive a power cut. After every small write they wait until the disk confirms it. For the real agent that is right.

The tests use the same code with databases that are thrown away seconds later. They waited for the disk just the same. On a busy test machine one such wait was 3 to 19 thousandths of a second on average, and there were hundreds to thousands of them in a set of 65 tests.

## What changes

In tests only, these databases use a lighter setting that waits far less often. The agent itself is not changed.

## What stays the same

The tests check the same things. If a test asks a database which setting it uses, it gets the true answer. One store refuses to work without the strict setting, so it keeps it. Tests that check the strict setting itself, and the tests about recovery and durable records, ask for the real one. Any other test can do the same with one line.

## What we give up

A test can no longer notice a write that would be lost in a power cut, unless it asks for the strict setting. No test can cause a power cut, so none noticed it before either.

## What we do not know yet

How much time it saves. The first measurements varied a lot, so runs with and without the change will tell.

## How to undo it

Revert the change, or switch it off for one run with one setting.

## Seen before

- **Searched:** tests/vitest-setup.ts and tests/setup for anything about sync, and `synchronous` in all tests
- **Found:** 2026-11-13, in tests/vitest-setup.ts: the Telegram origin time budgets were lifted for every test because healthy commits outlast them on a busy disk
- **Differs:** that change waits longer for the disk; this one stops most of the waiting

## What to decide

No action is needed from the owner.
