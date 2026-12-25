# Side-Effects Review — Main and the Change Share One Folder

**Version / slug:** `group-one-folder`
**Change class:** correction — corrects: observed: in each of the eight full runs of 24 December 2026 (#5125 to #5132) 16 to 20 seconds passed before the install for the change began, most of it for a second checkout and install of main — surface: a run checks out and installs once when main and the change use the same packages

## What this change holds

Harm. Every full run checks out and installs main in a second folder, reads one list from it and deletes the folder again. In the last eight runs 16 to 20 seconds passed before the install for the change began, and no test runs in that time.
Smallest change. When main and the change install the same packages, the run puts main into its own folder, installs, reads the list, and then switches the same folder to the change. In every other case it goes the way it goes today and writes the reason into its log.
Left out. The list itself, who uses it and when main is read stay as they are. The same list for the change is still read at the end of the run.

## Decision points

One: whether one folder is enough. It is, when `git diff` finds no difference in the files that `npm ci` reads, including the two scripts it starts. Anything else means the longer way.

## Over-block and under-block

A run that could share a folder but does not only takes longer. A run that shares although the packages differ would test with the wrong packages; that is why every file the install reads is compared, and a case fails when the install starts to read another script.

## Failure modes

If the checkout, the install or the switch fails on the short way, the folder is removed, the reason is logged and the longer way runs. That can cost up to one more install. A used-up total time still ends the run, as before. The folder is made anew in every run and is never taken over from an earlier one: if one is still there, whole or half written, it is removed first. If the machine stops in the middle, the next start removes the rest, as today.

## Self-action

None.

## Class-Closure Declaration

`unbounded-self-action`: n/a, a run sets up one folder instead of two. The short way is tried once per run and never repeated.

## Signal vs authority

Unchanged. The change adds no check and no permission.

## Multi-machine posture

machine-local BY DESIGN: a run works in its own folder on the machine that does the test and shares nothing with other machines. The record it sends back has the same fields as before.

## Team posture

There is no new permission.

## Rollback cost

Reinstall the previous version. Nothing is stored.

## Seen before

- **Searched:** the history of main for the second folder, the specification of the list (`docs/specs/fix-classification.md`), the open pull requests, and the finished packages of the other sessions.
- **Found:** #4234 of 4 December gave main a measurement before any command of the change. Nobody else is changing this file.
- **Differs:** the order that #4234 introduced is kept; only the second folder goes.

## Constitutional review

One run on the final text, 112 standards, one finding.
- *Judgment Within Floors* asked why the short way is tried only once. The second try is there: it is the longer way, which sets everything up anew in a folder of its own and always could answer before. Trying the short way again first would only add a third install to a run that is already late. Nothing is refused and no judgment is taken away.

## Second-pass review

**simplestRobustRoute** Outcome: the tests of nearly every full run start sooner. Failure prevented: seconds lost in each run to setting up the same thing twice. The other route, storing the list between runs, would need rules for when it is out of date and would help in only 25 of 35 landings. Cost: none when it works; up to one install when it fails. Guard: the log names the way, and cases cover both.

**Reviewer:** Ladder Operations, who did not write this change, read the exact head 5bf2c6b8 and passed it on 24 December 2026 (d6c91e15). It confirmed that main is read before the change enters the folder, that nothing stays behind after a failed short way, and that the list of files the install reads is complete for today's tree. It noted that the step `npm-ci` can appear twice in a log when the short way failed; time figures must tell the two apart.
