# Side-Effects Review — The passkey proof test names its reason in the last silent place and gives a browser call 30 seconds

**Version / slug:** `group-passkey-proof-test-names-teardown`

**Change class:** no-behaviour-change — tests only: one message and one time limit in the passkey proof test; the proof itself is not changed

## Three questions

1. **Harm removed, and how often:** the file missed in four of the 16 runs that ended on one test machine between 23:44 PT on 23 December 2026 and 03:43 on 24 December. In the 23 runs before, it did not miss once. Each miss costs about 61 seconds for three passes alone. Twice, a second miss within 24 hours also cost main its credit, and a full check of main of 30 to 50 minutes was ordered.
2. **Smallest change:** two lines in one test file. The one comparison that still hid its reason names it, and one browser call may take 30 seconds, not 20.
3. **Left out on purpose:** a longer limit in the product. The browser helper accepts at most 30 seconds; that stays.

## What is known and what is inferred

- Known: in the last two misses the first case failed after its outcome "ready" and reason "signed-in" had been right. That leaves one compared value: the clean-up after the sign-in was not complete.
- Likely, not proven: a browser call of the sign-out ran out of time. One earlier miss, on another machine, named such a call: clearing the browser's cache had no answer in 20 seconds. Loading the sign-out page is the other candidate. Both calls wait on the limit that this change raises.
- Known: the machine was busy (load 80 to 92 where the groups of tests ended), and every miss passed three times alone.
- Limit of this change: after an error in the clean-up the message says that the sign-out failed, not which call. Naming the call needs a change of the source and is not part of this one.

## What changes

- `tests/integration/passkey-cold-proof-fixture.test.ts`: the comparison of the first proof prints the outcome, the stage and what the clean-up noted, as the other cases do since 24 December 2026.
- The limit for one browser call goes from 20 to 30 seconds, the most the browser helper accepts.

## 1. Over-block

None.

## 2. Under-block

A browser that hangs is noticed 10 seconds later; each case still has its own limit of 90 or 120 seconds.

## 3. Level-of-abstraction fit

The test knows what the proof returned, so it prints it.

## 4. Signal vs authority compliance

No authority: a test file only.

## 4b. Judgment-point check

No judgment.

## 5. Interactions

The start of the browser already has 30 seconds. The limits of the cases are not touched.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

Nothing a person sees.

## Self-action
unbounded-self-action: no loop, timer or retry.

## Simplest robust route
simplestRobustRoute: this is it: the place where the reason was lost.

## 7. Multi-machine posture
machine-local BY DESIGN: the same on every machine.

## Team posture
No person's content is involved.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the run logs of the two test machines for this file, its history, and the browser helper's limits
- **Found:** the change of 24 December that made the other cases of this file name their reason
- **Differs:** it left out this one comparison, and it changed no limit.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), who also asked for this change. Asked for on 2026-12-24; the answer is recorded in the pull request's description.
