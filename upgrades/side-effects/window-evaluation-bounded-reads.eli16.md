# A Window Check Stops Re-Reading Its Files

**Change class:** correction — corrects: observed: one window lifecycle tick read every driver file once per duty and the whole ledger once per evidence record, so a single test took 141 to 307 seconds — surface: the number of times each state file is read in a window lifecycle evaluation no longer grows with the number of duties and evidence records

## What this is

The agent can run a long work window with a list of duties, and checks that list regularly. To judge one duty it looks at who is doing the work and at the proof that was filed.

For every duty it read the same files again: the notes about running work, the whole list of duties and the whole message log. The list grows during the window, so each check cost more than the last. A test that plays through one day took two to five minutes, almost all of it spent on these repeated reads.

## What changes

One check reads each of these a few times at most, however long the list is, and uses that for all duties.

## What stays the same

Every duty and every proof is checked by the same rules. The next check reads everything afresh.

## What we measured

That test took 141 seconds on one of our Macs before the change and 6 seconds after it.

## What we have not measured

The effect on a server in daily use.

## How to undo it

Revert the change.

## Seen before

- **Searched:** the history of WindowLifecycleObligationLedger.ts and the comments on `runtimeRegistry` and `evidenceAuthority` in routes.ts
- **Found:** none found with a date. A comment in `runtimeRegistry` says that reading the ledger again per duty "was the dominant cost of cadence ticks" and was removed there
- **Differs:** that fix kept the driver files live on every resolve and did not touch the evidence checker, which still loaded the ledger for every record; this one covers both

## What to decide

No action is needed from the owner.
