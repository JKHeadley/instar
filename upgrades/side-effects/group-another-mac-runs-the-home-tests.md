# Side-Effects Review — Another Mac Runs The Home Tests

**Version / slug:** `group-another-mac-runs-the-home-tests`
**Change class:** correction — corrects: observed: with the bulk of the tests outside, the tests that need a Mac ran beside the server of this machine, and one of its answers took eight seconds — surface: the second lane with secondLaneOutside set

## What this change holds

Harm. When the bulk of a change's tests runs on borrowed machines, about 120 test files that need a Mac stay on the machine that also answers people. Measured on 27 December: beside them one answer of the server took eight seconds.
Smallest change. One optional setting names a second program that has these files run on another Mac. It gets the same question as the first program, and its answer passes the same checks.
Constitution. Off until it is set. No doubt counts as green: every test file must have exactly one result, for the same tree and Node version, from a Mac.

## Decision points

One. Where a test file that needs a Mac runs: on this machine, or, when the setting names a program, on another Mac. What counts as passed is unchanged.

## Over-block and under-block

An answer from the other Mac that is late, incomplete or unclear gives the change back to the first lane, also when all tests would have passed. That costs time and never a wrong result.

## Failure modes

The program could report a test as passed that did not run, as any test program could; the owner of the machine names it. The answer must therefore hold every asked file exactly once, with its cases, for the same tree; the same holds for the borrowed machines today. A red file gets its second try on this machine, as before; more than three red files give the change back. After silence of the other Mac nothing goes outside for an hour, the same pause as after silence outside.

## Self-action

None that is new. The program is started by the run it belongs to and ends with it.

## Class-Closure Declaration

`unbounded-self-action`: n/a, a run asks the second program at most twice, inside the time limit it already has, and stops it with itself.

## Signal vs authority

No check is added or loosened. The checks of the first answer now read both answers.

## Multi-machine posture

machine-local BY DESIGN: only the machine that directs the second lane reads the setting. It is a path on that machine's disk, so a copy on another machine could name nothing. It holds no state. An update brings the code to every machine, where it stays off.

## Team posture

There is no new permission.

## Rollback cost

Remove the setting: the tests run on this machine again. Or take the commit back. Nothing is stored.

## Seen before

- **Searched:** the second lane, its outside part, the rented pair and the settings of the dispatch.
- **Found:** the outside part already asks one program and checks its answer; the rented pair already joins reports from a Mac and from Linux with the same reader.
- **Differs:** the same question and the same reader are used for a second program. No second way of reading results is built.

## Constitutional review

One run on 27 December 2026, before the test results were in: 113 standards, six possible findings, each answered:
- Judgment Within Floors, three times (the limit of three red files, the pause of an hour, at most two requests): the first two are existing limits of the second lane that this change does not touch. Two is no limit but the shape of a run: one request at the start and one for files that left a case out. Giving a change back costs time only, because the first lane tests it completely.
- Verify the State, Not Its Symbol (a report could be made up): true for every report of a test program, also for the first lane. The program is named by the owner of the machine and reads the report of the test runner; the reader asks for every file with its cases, once, for the same tree. The text now says this openly.
- Always a Multi-Machine Entity (why the setting is not shared): the setting is the path of a program on the disk of the directing machine. The same path on another machine may name nothing, so it is not copied. A machine that takes over the lead works without it: the tests run there, as before.
- An Instar Agent Always Serves a Team (whose code and results the other Mac sees): it is a machine of the same owner and the same agent, and it gets the change that the same agent already tests on its other machines. Nobody gets a new right.

## Second-pass review

**simplestRobustRoute** Outcome: a second lane that leaves the answering machine free. Failure prevented: slow answers to people while tests run. Simpler routes: running the tests at low priority was how it was measured, and one answer still took eight seconds; leaving these tests out would let a change land that is broken on a Mac. Guard: five wrong answers of the other Mac are tried, and each gives the change back.

**Reviewer:** One reader who did not write it (session Ladder Operations), 27 December 2026, on 93ebd5dc6a83: CODE PASS. The reading named the seven cases that must turn red when the other Mac is believed without checks; exactly those seven did.
