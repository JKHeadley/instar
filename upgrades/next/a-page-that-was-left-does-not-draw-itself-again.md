# A page that was left does not draw itself again

## What Changed

Dashboard pages no longer refresh themselves after they were left. Nothing looks different.

## What to Tell Your User

Nothing changes for you.

## Summary of New Capabilities

None. This is a correction.

## Evidence

A full test run on 27 December 2026 was red with no failed case and the words "document is not defined". The shipped page code gives the same words when the page is taken away before the timer ends; with the change it does not, and a page that stays is still drawn again.
