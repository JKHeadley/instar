# Side-Effects Review — The Push Check Says "Not Verified"

**Version / slug:** `group-push-check-not-verified`
**Change class:** correction — corrects: observed: a push whose affected tests could not be listed in time ran 0 tests and was reported as "Tests failed" (reported 26 November 2026, still so on main of 23 December) — surface: the check before a push

## What this change holds

A push whose affected tests cannot be listed in time runs 0 tests and is reported as "Tests failed", so somebody looks for a failure that does not exist; the new test shows it on today's main.
The runner ends with its own code (75) in that one case, and the hook prints "NOT VERIFIED ... 0 tests ran" for it; the push stays stopped.
Left out: why the listing is slow, a repeat, a new setting, and the other early ends of the runner, which print their own reason.

The repair was first written by Dawn in pull request #3981 (771ece1197). This change carries it onto the code of today.

## Decision points

None is added. A push whose tests could not be listed was stopped before and is stopped now. Only the reason that is printed changes.

## What differs from the original

The original used exit code 3 for "not verified" and turned every other 3 into a 1. Today's runner passes on the exit code of a failed repeat, and existing tests expect a 3 there. This change uses 75, the usual code for "could not be done now, try again", and needs no translation. The original also changed nothing for the full suite; a test now holds that.

## Over-block and under-block

Nothing passes that was stopped before. If the test program itself ever ended with 75, a real failure would be printed as "not verified"; the push would still be stopped, and the test output stands above the line. Other early ends of the runner, for example an unreadable list, keep their code and their own message.

## Failure modes

The hook runs under sh. The new branch compares a number that the shell itself sets, so it cannot be empty. The line begins with a stop sign and not with the cross, because one of our own push scripts treats every unknown line with a cross as a failed test.

## Self-action

None. The line "retrying once" is no longer printed where no repeat follows.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No job, retry or loop is added.

## Signal vs authority

The hook keeps the authority it had. The message gives the reason that is true.

## Multi-machine posture

Machine-local by nature: it concerns the check before a push on one machine. The file .husky/pre-push counts among the test line's install inputs, so the first run with it installs its packages anew.

## Team posture

There is no new public surface, permission or data transfer.

## Rollback cost

Revert the commit. There is nothing to migrate: the hook is not part of an installed agent.

## Seen before

- **Searched:** the history of both files, open and closed pull requests about the push check.
- **Found:** #3948 gave the listing six minutes, #4676 made it list less. Both make the case rarer.
- **Differs:** neither changes what is printed when it happens.

## Constitutional review

The review of 111 standards, run once on 23 December 2026, raised Migration Parity: how installed agents receive the hook. They do not have it. The folder .husky belongs to the source repository and is not in the published package; every checkout reads the hook from its own commit, so a checkout has the repair as soon as it has this commit.

## Second-pass review

**simplestRobustRoute** Outcome: whoever reads a stopped push knows whether a test failed. Failure prevented: a search for a broken test that does not exist. The simpler route, to print the reason only in the runner, exists already and is contradicted by the hook's last line. Cost: one exit code and one branch in the hook. Guards: five new cases on the real hook, and the unchanged tests of the runner.

**Reviewer:** the Ladder Operations session (echo-ladder-operations, not the author) read draft 404bd86c on 23 December 2026 and passed it. Only this line changed after that reading.
