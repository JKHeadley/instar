# Side-Effects Review — The Test Of Kept Packages Knows What An Older Node Does

**Version / slug:** `group-kept-code-on-older-node`
**Change class:** no-behaviour-change — only one test file changes: it failed 20 of 20 times on Node 22.23.5 and never on Node 24.14.1, measured on 27 December 2026, and turned the check of main red

## What this change holds

Harm. The test landed on 27 December 2026 and failed every time it was tried on Node 22.23.5, so the check of main is red on a machine with that version although the program works.
Smallest change. The test asks which Node runs it. From 24.14 on, kept code must be used in the next folder; on an older Node it must not be used there.
Constitution. Nothing is skipped. Both sides are checked, and the program does not change.

## Decision points

None. Tests decide nothing in the running program.

## Over-block and under-block

A Node between 22.23.5 and 24.14 that already knows the setting would turn the test red, because the test expects that it does not. That is loud and harmless.

## Failure modes

The switch brings no gain on a machine with Node 22. The test now says so, but the program does not warn when somebody switches it on there.

## Self-action

None.

## Class-Closure Declaration

`unbounded-self-action`: n/a, only a test changes and no action is added.

## Signal vs authority

Unchanged. No check and no permission of the program changes; only a test.

## Multi-machine posture

machine-local BY DESIGN: the change is program code and holds no state that machines could share. An update replaces the whole installed package, so on every machine the removed files disappear with it and no migration is needed.

## Team posture

There is no new permission.

## Rollback cost

Take the commit back. Nothing is stored.

## Seen before

- **Searched:** the program and the test of the kept packages, and what both Node versions say about their store.
- **Found:** the older Node has no trace of the setting for other folders in its program file; the newer one has.
- **Differs:** the first trials ran only on the newer Node, so the difference was not seen before the landing.

## Constitutional review

One run on 27 December 2026, 113 standards, two possible findings, each answered:

- Verify the State, Not Its Symbol (the test reads the version number although only two versions were measured, instead of asking Node whether it can do it): Node has no question for it, neither its help text nor its list of functions names the setting. The version is therefore the plainest sign. If a version in between can do it too, the test turns red and says so; it cannot stay green by mistake, because both answers are checked.
- Claims Carry Their Evidence and Its Limits (the text said that the test fails on every machine with Node 22): true, that said more than was measured. The text now names the measured version, 22.23.5.

## Second-pass review

**simplestRobustRoute** Outcome: the check of main is green on both Node versions when the program is right. Failure prevented: a red main without a fault in the program. Simpler route: leaving the case out on the older Node would be shorter, but then nobody would check there that a changed package runs as its new self. Guard: the case turns red on the newer Node when the setting is taken out of the program.

**Reviewer:** Ladder Operations, who did not write it, read the whole change on 27 December 2026: CODE PASS on 07f18bc6, five lines in one test, no program file.
