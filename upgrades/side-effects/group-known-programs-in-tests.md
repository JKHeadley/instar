# Side-Effects Review — 21 Test Files Start Programs the Mac Already Knows

**Version / slug:** `group-known-programs-in-tests`
**Change class:** correction — corrects: observed: on 24 December 2026 at 21:36 the full run #5136 took 625 seconds, because every freshly written stand-in script waits at its first start for the check by macOS and for an answer from Apple — surface: Twenty-one unit test files start a stand-in that macOS already knows

## What this change holds

Harm. These tests write a new small program for almost every case and start it. macOS checks each new program file at its first start and asks Apple about it, one file after another for the whole machine. When the line is slow, all tests wait: the run #5136 took 625 seconds.
Smallest change. Twenty-one test files use the helper that main has had since 23 December (`tests/helpers/standInScript.ts`): the program is a link to one known script, and the text of the test stands beside it. The texts of the stand-ins are unchanged.
Left out. Stand-ins written in Python or Node stay new files, except one: the pretend `npx` is now a shell line that starts Node with the same text. Files with the same pattern that other open work touches (one of them is `reply-scripts-tone-reaction`, which S805 changes), or whose stand-in is itself what is checked, are not included. The programs under test are not touched.

## Decision points

None is added. Only test files change.

## Over-block and under-block

The cases and what they expect are unchanged. In `normal-chrome-linux-wrapper` the real scripts are copied once per file instead of once per case; a case that replaces one of them replaces only its own link. In `pre-push-direct` the pretend `npx` is started through a shell line; the arguments and the exit code are passed on unchanged.

## Failure modes

The link needs the temporary folder on one disk; both the shared script and the stand-ins are there. If the shared script was changed by somebody, the helper stops the test with a clear message. A stand-in whose first line is not plain sh or bash is refused by the helper.

## Self-action

None.

## Class-Closure Declaration

`unbounded-self-action`: n/a, only test files change and no action is added.

## Signal vs authority

Unchanged. The change adds no check and no permission.

## Multi-machine posture

machine-local BY DESIGN: only test files change; they run on whichever machine tests a change and store nothing.

## Team posture

There is no new permission.

## Rollback cost

Reinstall the previous version. Nothing is stored.

## Seen before

- **Searched:** the history of main for the helper and these files, the open pull requests, and the finished packages of the other sessions.
- **Found:** #5018 of 23 December added the helper and moved the first test files to it. Several earlier changes gave single tests of this list more time to start their program.
- **Differs:** this change takes the wait away for the files that cause the most questions, instead of allowing more time. Small Failures does the same for the integration and end-to-end tests.

## Constitutional review

One run on the final text, 112 standards, one finding: this section was still empty.
- *Structure beats Willpower* fits: the tests get the known program from one shared helper, which refuses what it cannot serve; nobody has to remember the rule.
- *Claims Carry Their Evidence and Its Limits* fits: the waits come from the log of the test machine itself, the count before and after from another computer, and the text says so.

## Second-pass review

**simplestRobustRoute** Outcome: test runs no longer depend so much on the internet line of the test machine. Failure prevented: runs of ten minutes and more on slow evenings, and cases that fail because a program starts late. The other route, exempting the test machine from the check by macOS, would lower a protection for everything that runs there. Cost: none known. Guard: the helper has its own cases and refuses what it cannot serve.

**Reviewer:** Ladder Operations, who did not write this change, read all test files, the helper and both measured runs on 25 December 2026: the texts of the stand-ins and all expectations are unchanged, and a test that replaces a linked script removes only its own link.
