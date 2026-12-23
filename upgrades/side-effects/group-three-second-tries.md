Three test files needed second tries on a busy Studio, 2 each since 16 December: deadlineExec, voice-transcription-local and ClaudeCliIntelligenceProvider-foldCall. No change lost its run to them.
The first gets a larger time budget, because that cause was found. The other two only print the whole reason next time, because their cause is still open.
Left out: any product change, longer limits or retries on a guess, and other cases in the same files.

# A deadline test gets time to start, two tests show their whole failure

**Change class:** correction — corrects: observed: since 2026-12-16 three test files needed two second tries each on a busy Studio; one had a time budget too short for a loaded machine, two hid the reason for their failure — surface: three test files under tests/unit

## Summary of the change

Tier 1, tests only, one case in each file:

- **deadlineExec.test.ts, 2 second tries.** The command gets 3000 ms instead of 500 ms, the freeze lasts 5000 ms instead of 2500 ms, and the wait for the process number is now checked. A case above it got the same 3000 ms on 2026-12-12.
- **voice-transcription-local.test.ts and ClaudeCliIntelligenceProvider-foldCall.test.ts, 2 second tries each.** The call is awaited directly instead of through `.resolves`, so the test runner prints the original error. No limit changed.

## Decision-point inventory

None in the product.

## 1. Over-block

The deadline case now fails with its own message if the process number is not written within 3 s. Before, it failed later with "not a process id: 0". No other check became stricter.

## 1b. Simplest robust route

Two numbers, one check and two direct calls. No helper and no product change.

## 2. Under-block

- The deadline case still proves its point: the freeze outlasts limit plus grace by 1.7 s, the same margin as before.
- The last two cases can fail again. That is intended, because then the reason is readable.

## 3. Level-of-abstraction fit

Each repair sits in the test that failed.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md nothing changes.

## 4b. Judgment-point check

No judgment.

## 5. Interactions

The three files share nothing. The deadline case takes about 2.5 s longer.

## 6. External surfaces

None.

## 6b. Operator-surface quality

Not touched.

## 6c. Delight the user

Not applicable: test code only.

## 7. Multi-machine posture

Test code runs on whichever machine tests the change. No state is kept.

## 8. Rollback cost

Revert the commit. No data is involved. One repair can be taken out alone.

## Self-action

None.

## Seen before

- **Searched:** the three file names and their failure texts in the test log since 2026-12-15, and the history of the files
- **Found:** second tries on 2026-12-19 and 2026-12-22 (deadline), 2026-12-19 and 2026-12-20 (voice), twice on 2026-12-21 (fold call). The same cause was repaired in another deadline case on 2026-12-12 (#4658)
- **Differs:** that repair left this case at 500 ms. The other two have no earlier repair

## Evidence pointers

- Deadline: both failures read "not a process id: 0", an empty number file. That the limit cut the shell between creating and writing it is read from the code, not reproduced.
- Voice and fold call: the log ends at "on-machine trans…" and "Command failed (…". The cause is open.

## Constitutional review

One run on the first text, two points. The second one took a change out.

- Two tests with an open cause stay active. True, and on purpose: both passed alone right after each failure, both check that a login or a lock is handled safely, and taking them out would remove that check. Small Failures counts every second try in its list and owns the follow-up; the next failure will show its reason.
- A wider limit in a fourth test, agent-worktree-reclaim-live, would have let a two second standstill of the server pass. That change is no longer part of this package. Its spec asks for one second.

## Class-Closure Declaration

unbounded-self-action: n/a. All waits have an end.

## Second-pass review

**Reviewer:** Operations

Verdict: PASS for these three cases (88b1c6f9). The 5 s freeze is longer than the 3 s limit plus 300 ms grace. The case checks a live child before standing still, checks it gone before anything else can run, and then requires the time limit error. The direct calls keep the same text check, the same equality and the checks after them. The empty number file is an inferred cause, as the record says.

Operations held a fourth change, a wider limit in agent-worktree-reclaim-live, because its spec requires one second. It was taken out. Operations read the source only and ran no tests.
