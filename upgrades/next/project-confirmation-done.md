<!-- bump: patch -->

# A project confirmation stays answered

## What Changed

After you marked a project confirmation Done, its card disappeared but a separate reminder asked for your reply. Needs you and the daily note now check the answer on that card.

## What to Tell Your User

When you mark a project confirmation Done, the same question goes away on the next refresh. You can restore the card, and a changed checklist can ask again. The project stays open.

## Summary of New Capabilities

This corrects an existing action.

## Evidence

The old server returned “Agent Management is waiting on you” on the first read after Done in a test project. The regression test reads four combinations of client and filter immediately, at the next check and after three more days. It also restores the card.
