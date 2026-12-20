# A Failed Read Is Not A Missing Line

**Change class:** correction — corrects: observed: one timed-out GitHub read during the rule-book check was reported as a missing counterpart line, and the next look at a passed change was set at least 15 minutes later — surface: a failed read in the merge step's rule-book check has its own result name, is read again after 5 and 10 seconds, and keeps the passed result for the existing hand-off retry

## What this is

Before a tested change is merged, a script checks a few things on GitHub. One of them is for changes to Instar's rule book: they must name the matching change in a second rule book.

On 20 December GitHub did not answer in time during that check. The script then reported that the line was missing. The change did not touch the rule book at all. It had passed a 27 minute test run, and its next try was set at least 15 minutes later.

## What changes

The script tries the read again after 5 and then 10 seconds. If GitHub still does not answer, it says so under its own name, and the server offers the change again soon after.

## What stays the same

The rule itself. A change to the rule book without the line is still refused, and a failed read never lets anything through.

## What we have not measured

How often this happens. The journal shows four such refusals in a month, and only for this one is the cause recorded.

## How to undo it

Revert the change.


## Seen before

- **Searched:** the merge journal of this machine since 2026-11-20 for failed reads and for this refusal, and the history of safe-merge.mjs and handoffReadRetry.ts
- **Found:** 2026-12-14, #4707: two other reads of the merge step failed (`refused:contexts-unverifiable`, `error:pr-unreadable`). Both got a short second read and a place in the hand-off retry afterwards
- **Differs:** the rule-book check is a third read. It was missed because its failure came out under the name of a refusal

## What to decide

No action is needed from the owner.
