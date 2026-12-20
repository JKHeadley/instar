# A Finished Test Run Is No Longer Thrown Away When a Release Arrives

**Change class:** correction — corrects: observed: a pull request passed its full run and was sent back for a second one because a release had reached main seven seconds earlier — surface: the hand-off checks such a release again for up to a minute before it asks for a new run, and writes down why each check refused

## What this is

Before a change is merged, all tests run on it together with the main code. That takes about 17 minutes. If only a release arrives in the meantime, the result still counts, because a release changes just the version number and the release notes.

## What went wrong

A release arrived seven seconds before a test run finished. The check that should keep the result said no, gave no reason, and the whole run was started again.

## What changes

If GitHub has no clear answer yet about a new release, we now ask again a few times, for up to a minute. If the answer is a clear no, nothing waits. Each no is written down with its reason, so the next case explains itself.

## What stays the same

The proof itself. Asking again can never let through something the proof would refuse.

## How to undo it

Revert the change.

## Seen before

- **Searched:** the history of releaseChain.ts, releaseDelta.ts, handoffReadRetry.ts and the hand-off in LocalVerifyService.ts
- **Found:** 2026-12-18 #4757 and #4766, 2026-12-19 #4775 (a pass is kept across certified releases); 2026-12-13 #4666 and 2026-12-14 #4712 (a pass whose main or pull request read failed is offered again); 2026-12-19 #4817 (a pass the merger was not ready for is offered again)
- **Differs:** those cover a release that can already be certified, and failures outside this proof; none covers a proof that fails because GitHub cannot answer yet about a release that is seconds old

## What to decide

No action is needed from the owner.
