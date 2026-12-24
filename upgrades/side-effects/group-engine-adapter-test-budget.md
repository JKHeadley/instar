# Side-Effects Review — The engine pre-tool adapter test gives one guard run 30 seconds

**Version / slug:** `group-engine-adapter-test-budget`

**Change class:** no-behaviour-change — tests only: the copy of the adapter under test gets a longer time budget; the shipped adapter is not changed

## Three questions

1. **Harm removed, and how often:** one test file failed in three checks of main on 24 December 2026. At 00:29 PT and 02:09 it needed the second try. At 01:24 it was one of five files that got none, and that check ended red.
2. **Smallest change:** the test's copy of the adapter allows one guard run 30 seconds, not 10 or 12, and its last-resort end moves from 25 to 36 seconds. One test file.
3. **Left out on purpose:** the shipped limits, which stay as they are; the other files of the red check, whose messages were not kept.

## What is known and what is inferred

- Proven for 00:29: the adapter answered "Instar pre-tool guard ran out of time". Its own budget for one guard run is 10 seconds.
- Inferred for 02:09: the case got "deny" where "allow" was expected. The same limit explains it; the reason text was not kept.
- Not known for 01:24: no message was kept.

## What changes

- `tests/unit/engine-pretool-adapter.test.ts`: two numbers are replaced in the copy of the adapter the test writes. If the adapter ever names them differently, the test stops with a clear message.
- The case "a hanging guard is stopped at its budget" writes the shipped text, so the shipped limit is still tested.

## 1. Over-block

None. Nothing is refused.

## 2. Under-block

A guard that hangs in another case is ended after 30 seconds, not 10, and the case still fails.

## 3. Level-of-abstraction fit

Only the test knows that it asks what the guard decides, not how fast it is.

## 4. Signal vs authority compliance

No authority: a test file only.

## 4b. Judgment-point check

No judgment.

## 5. Interactions

The test ends an adapter after 40 seconds; the new numbers stay below that.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

Nothing a person sees.

## Self-action
unbounded-self-action: no loop, timer or retry.

## Simplest robust route
simplestRobustRoute: this is it: the numbers in the copy the test runs.

## 7. Multi-machine posture
machine-local BY DESIGN: the same on every machine.

## Team posture
No person's content is involved.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the run logs of the last seven days on one machine for this file, and the test helpers
- **Found:** the helper that does the same for the time budget of the dangerous-command guard
- **Differs:** that one raises the guard's own budget; this is the adapter's.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-24; the answer is recorded in the pull request's description.
