Two test files needed a second try on a busy computer, twice each from 21 to 23 December 2026, the last time in a check of main. Another repeat within 24 hours would refuse the baseline of main. No change lost its run to them so far.
Three places change: one test waits for the state it needs instead of 200 ms, one time comparison that proves nothing more goes, and one time limit becomes wider.
Left out: any product change, a new helper, the five-second limit in the recovery script, and the other tests of both files.

# Two test files stop measuring the machine

**Change class:** correction — corrects: observed: two test files needed a second try twice each from 2026-12-21 to 2026-12-23 because short fixed limits measured the machine and not the product — surface: two test files under tests/unit

## Summary of the change

Tier 1, tests only.

- **antigravity-session-side-round8.test.ts**, "the wrapper deletes the prompt file": the test waited a fixed 200 ms before it ended the wrapper. It now waits, with the shared `waitFor`, until the output file exists. It listens for the exit before that wait, so a wrapper that ends by itself is not missed. The 100 ms pause after the exit goes. The test's own limit becomes 60 s instead of 15 s, because the wait may stretch to 30 s on a busy machine.
- **locked-proof-watch-end.test.ts**, "recovers after the independent driver dies": the comparison `recoveredAt < deadlineAt` goes. The line before it already asks for the reason `driver-ended`.
- **locked-proof-watch-end.test.ts**, "the monitor deadline cannot be extended": the allowed lateness becomes 60 s instead of 2 s.

## Decision-point inventory

None in the product. The values say only how long a test waits.

## 1. Over-block

None. No check became stricter.

## 1b. Simplest robust route

One existing helper (`waitFor`), one line less, one larger number.

## 2. Under-block

- A wrapper that is ended before it has set its traps leaves the prompt file behind. The test met that by accident and no longer does. The sweep at the next start removes such a file and has its own test.
- If the wait returns later than one second after the start, the slow program has ended by itself, and the test then sees a normal exit instead of an ended one.
- A rescue that decides in time and then works slowly is no longer noticed by the comparison. The test still gives up after about eight seconds.
- An extension of the deadline by less than a minute would pass the comparison. The test extends it by an hour, and also gives up after about eight seconds.

## 3. Level-of-abstraction fit

Each repair sits in the test that failed.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md nothing changes.

## 4b. Judgment-point check

No judgment.

## 5. Interactions

The two files share only the existing helper. Its limit grows with the load of the machine and stays under the test's own 60 s.

## 6. External surfaces

None.

## 6b. Operator-surface quality

Not touched.

## 6c. Delight the user

Not applicable: test code only.

## 7. Multi-machine posture

Test code runs on whichever machine tests the change. No state is kept.

## 8. Rollback cost

Revert the commit. No data is involved.

## Self-action

None. Nothing repeats without an end.

## Seen before

- **Searched:** both files and their failure lines in the test record, as counted by Small Failures
- **Found:** round8 on 2026-12-21 and 2026-12-23, watch-end on 2026-12-22 and 2026-12-23. The same class was repaired in seven other files on 2026-12-22
- **Differs:** that change did not touch these two files

## Evidence pointers

- Wrapper: the shell sets its traps in its first line, and only the pipeline after it creates the output file. That the 200 ms were too short is inferred.
- Supervisor: `monitor` tests the deadline first and names `driver-ended` only while it has not passed. The two late results were 0.4 s and 0.3 s over the limit.

## Constitutional review

Checked once, on the final test change and plain text; one point.

- "Testing Integrity: the test drops the comparison with the deadline and permits recovery up to 60 seconds late." The rescue decides on time by a clock of its own that nothing can set back, and it names `driver-ended` only while the deadline has not passed. The test still asks for that reason. What came late was the work after the decision, by 0.4 s and 0.3 s. The 60 s cannot be used up: the test stops waiting after about eight seconds and fails.

## Class-Closure Declaration

unbounded-self-action: n/a. Every wait has an end.

## Second-pass review

**Reviewer:** Small Failures

**Verdict:** PASS on 2026-12-23 (9ba416c5). Read, not run.

The three places are as asked. The wrapper this test really starts is the isolated one; there too the traps stand before the output file. `waitFor` throws when its time is up, so the wait cannot pass silently. Attaching the listener before the wait is right.

One wish, no condition: take out the test's own limit of 15 s, because the wait can stretch beyond it.

**Answer:** done as 60 s instead of no number. The configuration used before a push has a default of 10 s, so without a number the test would have less time there. The reviewer had said that this one line needs no new read and was told of the difference.

The reviewer also found the two failures and proposed the three places. The author wrote the change, checked both causes in the code and added the earlier listener.
