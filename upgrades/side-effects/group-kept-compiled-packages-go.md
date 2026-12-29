# Side-Effects Review — A Shortcut That Saved Nothing Is Taken Out

**Version / slug:** `group-kept-compiled-packages-go`
**Change class:** no-behaviour-change — the setting was off on every machine; a run without it does the same steps as before

## What this change holds

Harm. The setting `monitoring.localVerify.laneShards.keepCode` was tried on 27 December 2026 and did not save test time: 7,407 seconds in a full run with it, 7,399 without, in the middle of three runs each way. The runs with it ended 5 seconds earlier, 596.5 against 601.5, but as the tests themselves took no less, that was not the store. Since then it is off, and its program is code that every reader and every later change has to carry.
Smallest change. The setting, its one file and its test go: 66 lines out, 3 in. The test goes together with the code it tested: its one case only checked that store, and nothing is left for it to cover.
Left out. Nothing takes its place. The other settings of the test line are not touched.

## Decision points

None added; one goes. No run asks any more whether it may use the store.

## Over-block and under-block

None. Nothing is refused and nothing is newly allowed.

## Failure modes

A machine still has the setting: it is an unknown field and is ignored, as every unknown field of this group is. A store left on a disk: nothing reads it any more; on the one machine that ever used it, it was removed after the trial.

## Self-action

None added.

## Class-Closure Declaration

`instrument-semantic-darkness`: guard, the cases about the steps and the environment of a run (tests/unit/localVerify/orchestrator.test.ts).

## Signal vs authority

No judgement is added.

## Multi-machine posture

No setting is added; one goes, on every machine alike. It said how one computer runs its own tests, and was only ever used on one.

## Team posture

There is no new permission.

## Rollback cost

Take the commit back; the setting works again as before. No stored data depends on it.

## Seen before

- **Searched:** every place in the program, the documents and the tests that names the setting, the file or the store.
- **Found:** the two program files changed here, the file itself and its test. The release note of the time stays as it is: it is history.
- **Differs:** nothing is built.

## Constitutional review

One run on 28 December 2026: two findings, each answered.
- **Always a Multi-Machine Entity** (why the setting is kept per machine was not said): the sentence in the text now says it. No setting is added here; one goes, on every machine alike.
- **An Instar Agent Always Serves a Team** (who can see or act on the setting): nobody any more, because it is gone. It never showed anything to a person and never held data of anyone.

## Second-pass review

**simplestRobustRoute** Outcome: less code in the test line. Failure prevented: a dead switch that later changes must respect. Simpler route: leave it switched off; it fails because it was already in the way of the next change to the same lines. Guard: the whole folder of tests of the test line.

**Reviewer:** Ladder Operations, who did not write it, read the whole change on 28 December 2026: CODE PASS on dbbe9b25. Asked for beside it: the types, all tests of the test line, and one sentence that a test goes together with the code it tested. All three are here.
