# Side-Effects Review — The Start Of The Check Before A Push Is Tested In A Small Folder

**Version / slug:** `group-push-check-start-in-a-small-folder`
**Change class:** no-behaviour-change — only one test file changes: one case ran the whole check over the live repository only to see that it starts, 47 seconds of computing in every full test run, measured on 27 December 2026

## What this change holds

Harm. One test case took 47 of the 47.6 seconds of its file in every full run. On a slower machine it needed 108 of the 120 seconds it is allowed, close to a red without a fault.
Smallest change. The case runs the same script in the small folder that its neighbours use, and now asks for the script's last words.
Left out. No check goes. The two long scans it ran by the way are part of the rule check, which every full run and every push does anyway.

## Decision points

None. Tests decide nothing in the running program.

## Over-block and under-block

The new case fixes the closing sentence of the script. Whoever rewords it must change the test too.

## Failure modes

A fault that shows only when the script reads the whole repository is no longer seen by this test. It is seen by the next push, because every push runs the script over the whole repository.

## Self-action

None.

## Class-Closure Declaration

`unbounded-self-action`: n/a, only a test changes and no action is added.

## Signal vs authority

Unchanged. The check before a push itself is not touched.

## Multi-machine posture

machine-local BY DESIGN: the change is program code and holds no state that machines could share. An update replaces the whole installed package, so on every machine the removed files disappear with it and no migration is needed.

## Team posture

There is no new permission.

## Rollback cost

Take the commit back. Nothing is stored.

## Seen before

- **Searched:** all cases of this file, and where the two long scans run besides.
- **Found:** the neighbours already run the script in a small folder; both scans are part of `npm run lint`.
- **Differs:** the case no longer accepts any end of the script, only the right one.

## Constitutional review

One run on 27 December 2026, before the test results were in: 113 standards, no finding.

## Second-pass review

**simplestRobustRoute** Outcome: the start of the script is tested without 47 seconds of work whose answer nobody reads. Failure prevented: a script that breaks at its start and stops every push. Simpler route: taking the case out would be shorter, and thirty-six other cases of the file would still notice a missing part. It stays because it is the one that says plainly that the script does not reach its end, and it now costs next to nothing. Guard: the new case turns red when one part of the script is missing.

**Reviewer:** Ladder Operations, who did not write it, read the whole change on 27 December 2026: CODE PASS on 1aaf9f78. The new case is stricter than the old one, and the two long scans stay in the rule check and in every push.
