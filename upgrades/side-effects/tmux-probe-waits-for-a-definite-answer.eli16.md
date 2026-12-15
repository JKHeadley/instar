# A test asks tmux again instead of giving up on a slow answer (plain-English overview)

**Change class:** correction — corrects: observed: tests/e2e/context-budget-sentinel-lifecycle.test.ts needed a retry in two Studio main checks on 14 Dec because its one-time tmux check got "unknown" on a busy machine — surface: tests/e2e/context-budget-sentinel-lifecycle.test.ts only

One test checks that a session really ended by asking tmux. On a busy machine tmux can be too slow to answer, and the check then says "unknown", so the test failed even though nothing was wrong. The test now asks again for a while, and if tmux still cannot answer, the failure shows exactly what tmux said. Only the test changes.

## Seen before


- **Searched:** the list of flaky tests for 14 Dec.
- **Found:** 14 Dec 2026: the same test was retried in the 17:07 main check.
- **Differs:** this is its first fix.

