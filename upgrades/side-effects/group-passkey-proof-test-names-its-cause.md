# Side-Effects Review — The passkey proof test says why it failed

**Version / slug:** `group-passkey-proof-test-names-its-cause`

**Change class:** no-behaviour-change — tests only: five comparisons of one test print the result they got

## Three questions

1. **Harm removed, and how often:** tests/integration/passkey-cold-proof-fixture.test.ts (real Chrome) needed a second try about eight times between 12 and 23 December 2026, twice on 23 December; on 12 December it turned a check of main red. The last one cost 61 seconds of the counted line. Its cause can no longer be found: the message says only "expected { …(10) } to match object".
2. **Smallest change:** the results already hold the step and the reason. One line gathers them, and the five comparisons that kept silent print it.
3. **Left out on purpose:** a longer time limit and a change to the browser code: only one of the eight has a known step (clearing the browser cache, over 20 seconds), and that is not enough to repair on.

## What is known and what is inferred

- A message for the first case of this file was added on 12 December 2026; the failure of 23 December was in another case.
- The test tool leaves the values out of the message it hands to the run log, so the log and the saved report cannot name them either.
- This change does not make the failure rarer. It makes the next one readable.

## What changes

- `tests/integration/passkey-cold-proof-fixture.test.ts`: `why(result)` gives outcome, reason, page, stage, detail and teardown as one line; the second proof, the wrong-account case, both halves of the rejected-key case and the route case print it when they fail.

## 1. Over-block

None. Nothing is refused.

## 2. Under-block

The browser start in the preparation step is not covered; it already fails with an error of its own.

## 3. Level-of-abstraction fit

The test is the right place: the values exist only there.

## 4. Signal vs authority compliance

No authority: a test file only.

## 4b. Judgment-point check

No judgment.

## 5. Interactions

None with other tests.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

Nothing a person sees.

## Self-action
unbounded-self-action: no loop, timer or retry.

## Simplest robust route
simplestRobustRoute: once two failures name the same step, the repair belongs there.

## 7. Multi-machine posture
machine-local BY DESIGN: the same on every machine.

## Team posture
No person's content is stored or shown: the printed fields are fixed states from a test page, never an address or a key.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the run logs since 12 December, the history of this test, and the result type in PasskeyColdProof.ts
- **Found:** the same kind of message on the first case, added on 12 December
- **Differs:** it covered one of six comparisons; this covers the rest.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-23; the answer is recorded in the pull request's description.
