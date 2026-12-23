Seven test files needed second tries on a busy Studio: 5 (child programs, since 19 December), 2 (deployment check, since 21 December), 3 checks of main (late states, since 21 December) and 3 (stderr drain, 20 and 21 December). No change lost its run to them.
Each gets the smallest repair for its own cause: a load-scaled limit, a raised budget in a test copy, a wait for the state, and one needless program removed.
Left out: any product change, a new helper, and other tests with the same shape but no recorded failure.

# Seven test files stop measuring the machine

**Change class:** correction — corrects: observed: seven test files needed second tries on a busy Studio because short fixed limits, single early looks and needless program starts measured the machine and not the product — surface: seven test files under tests/unit and tests/e2e

## Summary of the change

Tier 1, tests only. Four repairs, each reviewed on its own before:

- **Child programs, 5 second tries.** cli-unknown-command.test.ts and two dangerous-command-guard tests: four fixed limits for a started program become `waitDeadlineMs(...)` from tests/helpers/loadScale.ts.
- **Deployment check, 2 second tries.** deployment-coherence.test.ts: the decision cases run a test copy of the hook with the 3.2 s budget and the 3 s read limit raised to 10 s, and started hooks get `waitDeadlineMs(5000)`. The two deadline cases still run the shipped text.
- **Late states, 3 checks of main.** session-management-e2e.test.ts reaps again, each time after its own look, until the finished session is completed. ThreadlineRelayComprehensive.test.ts waits until the server counts zero connections.
- **Stderr drain, 3 second tries.** codex-exec-json-spawn.test.ts: the stand-in script writes the capital E directly and no longer starts `tr` 300 times.

## Decision-point inventory

None in the product. The values say only how long a test waits.

## 1. Over-block

A state that never arrives fails after the scaled wait instead of at once. No check became stricter.

## 1b. Simplest robust route

Existing helpers only (`waitDeadlineMs`, `waitFor`). No new helper.

## 2. Under-block

- A child program that became slower but stays under 15 or 30 seconds is no longer noticed by these tests. None of them exists to measure speed.
- The deployment check no longer shows that a 2 second answer fits in the shipped budget. The deadline cases show that late answers are refused, not where the limit lies; the literal check of 3200 and 3000 ms holds the numbers.
- The relay case no longer notices a server that needs a few seconds to count a client out.
- The stderr case still sends more than 256 KB, so a reader that stops while more than the buffer remains still fails it. It never proved that every byte was read.

## 3. Level-of-abstraction fit

Each repair sits in the test that failed.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md nothing changes.

## 4b. Judgment-point check

No judgment.

## 5. Interactions

The four repairs touch different files and share only the two existing helpers. The scaled limits stay under the runner's own test limit. The session reap function has no caller in the product, and calling it repeatedly is safe.

## 6. External surfaces

None.

## 6b. Operator-surface quality

Not touched.

## 6c. Delight the user

Not applicable: test code only.

## 7. Multi-machine posture

Test code runs on whichever machine tests the change. No state is kept.

## 8. Rollback cost

Revert the commit. No data is involved. One repair can be taken out alone, because no file is shared.

## Self-action

None. Nothing repeats without an end.

## Seen before

- **Searched:** the seven file names and their failure texts in the test log since 2026-12-15, and the history of the files
- **Found:** second tries from 2026-12-19 to 2026-12-22 (Pacific) as counted above. The child limit class was repaired in single files before, on 2026-12-19 (#4833) and 2026-12-20 (#4862), the lookup budget on 2026-12-20 (#4853), and tmux waits on 2026-12-11 (#4569)
- **Differs:** those changes covered other files or another limit. This one covers recorded cases that were still open

## Evidence pointers

- Child programs: confirmed for the command line test, whose record shows SIGTERM and ETIMEDOUT at 5007 and 5009 ms. Inferred for the two guard tests.
- Deployment check: with an answer after 3.5 s the shipped text refused (3383 ms) and the raised copy accepted (3690 ms), measured outside the test runner. The null status is inferred.
- Late states: the relay cause follows from the code and the counts left over. The session cause, a slow tmux call, is inferred.
- Stderr drain: both scripts give the same 307,200 bytes with the same checksum, in about 0.8 s before and 0.02 s after. That this reached the 15 s limit is likely and was not reproduced.

## Constitutional review

No new run. This text only puts four texts together that were each checked once.

- Child programs: two points. The plain-language text took a passing second run as proof; it no longer does. The deployment check was left out without a tracked follow-up; it is now part of this change.
- Deployment check: one point. The two deadline cases check the refusal and the number of requests, not the elapsed time. That is on purpose, because elapsed time on a busy computer measures the computer. The exact numbers are held by a literal check of the shipped text.
- Late states: one point on the first draft. The session case reaped without first looking for itself whether the session was gone. The look is back, before every reap.
- Stderr drain: no point.

## Class-Closure Declaration

unbounded-self-action: n/a. All waits and loops have an end.

## Second-pass review

**Reviewer:** Operations

Verdict: PASS (46be8361). Operations applied the four reviewed test differences and the joined one separately to the base. Both gave the same tree, with exactly seven files, no overlap and nothing extra.

It had passed each of the four before, by reading the source only (child programs, deployment check f329b805, late states c41abba9, stderr drain d380505a). Operations ran no tests.
