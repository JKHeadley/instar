<!-- bump: patch -->
## What Changed

Every download of the code in ci.yml and main-tests.yml ends when less than 1 MB a second arrives for a minute; the step then tries again. Before, four of thirteen jobs had that limit.

## What to Tell Your User

Nothing. Only the test workflows at GitHub changed.

## Summary of New Capabilities

None; a hang in the test workflows at GitHub ends sooner.

## Evidence

- The change: 1,166 of 1,166 cases pass in 40 files, 0 skipped.
- The change: 458 of 458 cases pass in 6 files, 0 skipped.
- Damaged on purpose (the new case on the old workflows: it names the nine jobs whose download has no limit): 24 of 25 cases pass, exactly 1 fail (our Linux machine, result slowfetchlimit1R).
