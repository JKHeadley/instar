<!-- bump: patch -->
## What Changed
Sometimes a merge lands while the main check of its parent is still running. If that parent check then passes cleanly and the merge is credited from it, the parent's check is now saved as full local evidence: the baseline anchor, plus a known retry history. Before, the server used that parent as the baseline only in memory. Nothing is saved when the credit is refused.

## Why
A Studio restart at 07:04 PT on 12 December found only a weak record of the last clean check, which had finished six minutes after main moved. It threw away the retry history, and the credit receipt had no baseline to rest on.

## What Stays the Same
Who may be credited is unchanged, and so are the startup rules. A late check whose credit was not granted is saved as before.

## What to Tell Your User
Nothing needs telling. This is an internal change so restarts lose less test history.

## Summary of New Capabilities
No new capability.

## Evidence
Unit tests in `tests/unit/localVerify/LocalVerifyService.test.ts` replay this morning's exact sequence. They cover:
- the granted credit saves the parent's evidence, and a restart restores the credit and the history without a check;
- a child mismatch, a lease epoch or holder change, a run that did not start on main's head, and a refused retried child each save nothing;
- a recent retry row is kept.
