# Side-Effects Review — The Small Messaging Package Is Tried Against Instar Before It Goes Out

**Version / slug:** `group-threadline-mcp-is-tested-before-its-release`
**Change class:** no-behaviour-change — only the release workflow of the package threadline-mcp and two test files change; neither Instar nor the package itself does

## What this change holds

Harm. Five test files try the package threadline-mcp against a real Instar agent. They need the parts of that package, and no computer that runs our tests has them, so all ten cases skipped themselves everywhere. One of them has been wrong since 20 October 2026, and nobody could see it.
Smallest change. The release workflow of the package gets one more job that installs those parts and runs the five files. Without its green nothing is published, and a skipped case counts as a failure. The one wrong case is brought up to date, and where it slept for a second and a half it now waits for the message itself.
Left out. Landings do not wait for this job. No secret and no permission of the workflow changes, and nothing was published to try it.

## Decision points

One, by a fixed comparison: the package is published only if all ten cases ran and passed.

## Over-block and under-block

Over-reach: a passing trouble of the machine at GitHub can turn the job red and hold a release of the package; it is started again by hand. Under-reach: the job runs on main only, not on a pull request. A change in src/threadline that breaks the package is therefore seen after its landing. The builder of this change looks at each red run.

## Failure modes

The parts cannot be installed, or a case is skipped: the job is red and nothing is published. The job itself runs for the first time after this change has landed, because it only runs on main; the builder reads that first run. It publishes nothing, because the version of the package stays the same. Until then it is shown only that the same five files pass on the same kind of machine.

## Self-action

None added.

## Class-Closure Declaration

`unbounded-self-action`: guard, no release without the ten cases (tests/unit/publish-threadline-mcp-workflow.test.ts).

## Signal vs authority

No judgement: two numbers are compared, cases passed and cases in all.

## Multi-machine posture

machine-local BY DESIGN: it only concerns one job on a machine at GitHub.

## Team posture

There is no new permission.

## Rollback cost

Take the commit back; the package is then published after its own tests only, as before.

## Seen before

- **Searched:** all workflows for a place that runs these five files, the history of the one wrong case, and the list of cases that are skipped on every machine of ours.
- **Found:** no place ran them. The product has encrypted replies to paired agents on every sending path since 20 October 2026; the case was older.
- **Differs:** the package keeps its own tests; this adds the conversation with Instar.

## Constitutional review

One run of the conformance check on 30 December 2026 against all 113 standards, two possible findings, both read and answered here:
- "Zero-Failure": the new job runs only after a landing, so a broken package can reach main. True, and named above under failure modes. Before this change the same break reached main too, and nobody saw it, not even at the release. Now it is seen right after the landing and stops the release. Running the job on each pull request as well would make every landing wait for a package that rarely changes.
- "Constitutional Traceability": this section was still empty when the check ran. The standards this change serves are "Zero-Failure" and "Testing Integrity": ten cases that skipped themselves everywhere run again, and a skipped case counts as a failure.

## Second-pass review

**simplestRobustRoute** Outcome: a release of the package has talked to a real Instar agent first. Failure prevented: ten cases that step aside everywhere and grow old unseen. Simpler route: install the parts on every test computer; it fails because every full run would pay for a package that rarely changes. Guard: the test that reads the workflow.

**Reviewer:** Claude Builder Two, who knows the release workflows and did not write this change, read it on 29 December 2026 and read the repaired form on 30 December 2026: CODE PASS on 0be1ad7d. The reader checked that the answer cannot be missed now that the test waits for the message instead of a fixed time, and that the test goes red after 15 seconds if the message never comes. Two things belong in this record at the reader's wish. The new job runs for the first time after the landing, because it only runs on main; the builder reads that first run. And it does not run on a pull request, so a break that comes from src/threadline is seen after its landing; the builder looks at each red run.
