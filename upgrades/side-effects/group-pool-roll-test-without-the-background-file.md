# Side-Effects Review — The pool roll test no longer meets a file that appears while it tidies up

**Version / slug:** `group-pool-roll-test-without-the-background-file`

**Change class:** no-behaviour-change — tests only: one test switches off a record it does not check

## Three questions

1. **Harm removed, and how often:** tests/e2e/updates-apply-development-alive.test.ts failed three times between 21 and 23 December 2026 while removing its folder ("directory not empty"), although all seven cases had passed. Each failure costs a second try, and a second repeat within a day keeps main from being credited.
2. **Smallest change:** one word in the settings of this test: the record that writes the file is off. The setting exists.
3. **Left out on purpose:** five other test files that met the same thing once each since 12 December; and a change in the server, which opens this file in the background on purpose so that a slow disk never holds it up.

## What is known and what is inferred

- Traced on 23 December 2026: every server creates `state/route-starts.log` in the background, in the folder the error names. The file was written 0 milliseconds before the test removed the folder. No other program or thread was still writing.
- Not reproduced: the error itself, on a quiet machine.
- Stopping the server first is not enough: a creation that is already under way still finishes.

## What changes

- `tests/e2e/updates-apply-development-alive.test.ts`: `monitoring: { routeStartRecord: false }`, with one line that says why.

## 1. Over-block

None. Nothing is refused.

## 2. Under-block

This test no longer runs with the record on. The record has its own end-to-end test, route-start-record-alive.

## 3. Level-of-abstraction fit

The test is the right place: the server does what it should.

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
simplestRobustRoute: the class would be repaired in the server; that is worth it when a second case comes in another file.

## 7. Multi-machine posture
machine-local BY DESIGN: the same on every machine.

## Team posture
No person's content is stored or shown.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** all logs since 26 November for this error, the history of the record, and the open pull requests
- **Found:** one earlier repair of the same race in self-violation-signal
- **Differs:** that test waits for the record because it checks it; this one does not need it.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-23; the answer is recorded in the pull request's description.
