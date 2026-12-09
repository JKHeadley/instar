# Side-Effects Review — the shared test waitFor deadline scales with one load setting

**Version / slug:** `test-wait-load-scale`
**Date:** `2026-12-09`
**Author:** `Echo (Small Failures, helper waitfor)`
**Second-pass reviewer:** Scaling the Test Line, CONCUR (f81f7d32)

## Summary of the change

The shared `waitFor` in `tests/helpers/setup.ts` polled until a fixed wall-clock deadline (5 s by default). On a loaded machine a condition that comes true at 6 to 10 seconds failed the test and turned a whole full run red. New `tests/helpers/loadScale.ts` holds one setting, `INSTAR_TEST_LOAD_SCALE` (default 3), with `scaled(ms)` and `waitDeadlineMs(requested)`. The shared `waitFor` now waits `max(requested, min(scaled(requested), 0.8 x the runner's testTimeout))`: waits stretch by the scale, stay under the test timeout so a real failure still prints waitFor's own message, and are never shorter than before. New unit test `tests/unit/test-load-scale.test.ts`. Tests only; no product code.

## Decision-point inventory

None in product code. The test helper's deadline moves from a fixed value to a scaled, capped value.

## 1. Over-block

None: nothing blocks.

## 2. Under-block

A test that uses the shared `waitFor` for something that never comes now waits up to 3x longer before failing; it still fails. A condition that arrives slowly but within the stretched deadline no longer fails; these tests check that the condition arrives, not its speed. Per-test timeouts set in `it(name, fn, ms)` are not visible to the cap; the never-below-asked rule keeps those tests no worse than today.

## 3. Level-of-abstraction fit

One setting in one helper, used by the shared `waitFor` that 412 test files import, rather than per-test timeout bumps. The 29 local copies of `waitFor`/`waitUntil` do not get the scale until they switch to the shared one.

## 4. Signal vs authority compliance

Not applicable: no authority is involved.

## 4b. Judgment-point check

No judgment point.

## 5. Interactions

The cap reads `globalThis.__vitest_worker__.config.testTimeout`, a vitest-internal value present in the pinned 2.x. If it is missing there is no cap, so a stretched wait can outlast the test timeout and show a bare test timeout instead of waitFor's own message (diagnostic follow-up, not a harm). No existing test asserts the shared waitFor's message text.

## 6. External surfaces

None.

## 7. Multi-machine posture

Not applicable: test code only.

## 8. Rollback cost

Revert the commit. No state or format to undo.

## Second-pass review

**Reviewer:** Scaling the Test Line (a peer session, not the author's subagent). CONCUR, message f81f7d32, harm-only, one round. It noted that a missing vitest worker timeout could give a bare test timeout instead of waitFor's own error: a diagnostic follow-up, none of the five real harms. The helper still fails when the condition never arrives. Mac mini screen GREEN (Turns 29277cd0).
