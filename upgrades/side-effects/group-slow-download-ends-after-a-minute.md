# Side-Effects Review — A Hanging Download Ends After a Minute, Then Tries Again

**Version / slug:** `group-slow-download-ends-after-a-minute`
**Change class:** no-behaviour-change — only the two test workflows at GitHub and the test that reads them change

## What this change holds

Harm. A job at GitHub first downloads the code. Three times in three days that download simply stood still: two jobs for half an hour on 26 December 2026, one for 15 minutes on 27 December, and the build for 15 minutes on 28 December. The first two times only the jobs that had hung got a limit, so the third hung in a job without one.
Smallest change. Every download of the code in both test workflows gets the limit that four of the thirteen jobs already had: under 1 MB a second for a whole minute ends it, and the step tries again by itself. The test that reads the two files now asks it of every download, not only of those with the full history.
Left out. The workflow that publishes and the small gates stay as they are: no hang was seen there. No job, no check and no time limit of a job changes.

## Decision points

None. No program code changes.

## Over-block and under-block

Over-reach: in main-tests.yml the setting stands at the top, so it also reaches the tests themselves; it only touches git over the network that stays under 1 MB a second for a full minute. A download that is slow and still moving below that speed would be ended too; it is then tried again, up to three times. Under-reach: publish.yml and the small gates have no limit; a hang counted there reopens this.

## Failure modes

Somebody adds a job with a download and forgets the limit: the test names the job. GitHub is slow for everybody for a long time: the step fails after three tries and the job is red within minutes, where it stood still until its own time limit before.

## Self-action

None added.

## Class-Closure Declaration

`unbounded-self-action`: guard, a download without a limit is named by tests/unit/ci-workflow-timeouts.test.ts.

## Signal vs authority

No judgement: a fixed speed and a fixed time that git itself applies.

## Multi-machine posture

machine-local BY DESIGN: it only concerns the machines at GitHub.

## Team posture

There is no new permission.

## Rollback cost

Take the commit back; nothing else depends on it.

## Seen before

- **Searched:** every download step of the two test workflows, and the scripts that read these files.
- **Found:** four jobs already had the same two values, from the hangs of 26 and 27 December. The standards guard forbids a setting for the whole ci.yml, so there it stands beside each download.
- **Differs:** nothing new is built; the same two values now stand everywhere.

## Constitutional review

One run on 28 December 2026: three findings, each answered.
- **Judgment Within Floors** (why 1 MB a second for 60 seconds; a healthy slow download could be ended): both numbers are the ones four jobs have used since 26 and 27 December. 51 downloads read on 28 December took 15 seconds in the middle and 58 seconds at the longest, from start to end. A download that stays under 1 MB a second for a full minute is therefore already slower than every healthy one seen. If it is ended by mistake, it is tried again; nothing is lost but the minutes.
- **Judgment Within Floors** (why three tries): that number belongs to GitHub's own download step and is not set here. After it the job is red within minutes, and a red job can be started again; the hanging ones used up 15 to 31 minutes.
- **Verify the State, Not Its Symbol** (the test reads the setting, not a hang that ends): true, and the paper says so under "Not claimed". A real hang cannot be made on purpose at GitHub's end without a server of our own that stops sending; git's own rule for slow transfers is used as it is, not rebuilt. The next hang shows it: the job log names a transfer that was too slow, and the second try.

## Second-pass review

**simplestRobustRoute** Outcome: a download that stands still ends after a minute. Failure prevented: a job stands still for a quarter or half an hour and holds a machine. Simpler route: one setting at the top of both files; it fails in ci.yml, where the standards guard forbids it. Guard: the test asks it of every download.

**Reviewer:** Small Failures, who did not write it, read the three files on 28 December 2026: CODE PASS on b20b7dce. Nine downloads and nine limits in ci.yml, four in main-tests.yml under the setting at the top; the case asks every download of both files. Two remarks, both taken into this paper: the setting at the top of main-tests.yml also reaches the tests, and the publishing workflow has no limit.
