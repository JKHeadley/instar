# A repeated second try no longer orders a full check of the main copy

## What Changed

With the switch for shared checks on, one kind of landing still ordered a full check of the main copy at once: a change whose own full test had needed a second try for a test file that had needed one within the last 24 hours. It now waits for the clock like every other landing. The repeated second try is still reported to those who repair such tests, and it still gives the landing no credit.

## What to Tell Your User

Nothing changes in how you use me. My test machine spends less time testing the same thing twice.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Between 23 December 2026, 23:48 PT and 24 December, 05:04 PT this happened three times, each time because a test had been slow on a busy machine and passed when it was repeated alone. One of these checks ran for 35 minutes for this reason alone.
