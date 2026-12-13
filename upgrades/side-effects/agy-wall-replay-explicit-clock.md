# Side-Effects Review: Antigravity wall replay test uses an explicit order and clock

**Version / slug:** `agy-wall-replay-explicit-clock`
**Date:** `2026-12-11`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: a load-sensitive e2e test whose wave 3 lift fell back when more than one second passed between wave 1's reading and wave 3's wall — surface: tests/e2e/agy-wall-held-message-replay-lifecycle.test.ts only`

Tests only. No file under src/ changes. Tests are written but not run by the author; the coordinator owns the test slots.

## Summary of the change

In `tests/e2e/agy-wall-held-message-replay-lifecycle.test.ts`:

1. Wave 3 calls `gate.readingFor(account, 'gemini', t1 - 1_500)` on the fresh 0% CLI reading before `markWalled(..., t1 - 1_000, ...)`, and asserts it read 0%. Before, the gate's last judged reading was wave 1's 80% reading. When over one second passed (a loaded machine), that reading was earlier than the wall and inside the 90-minute suspect window, so markWalled set a D6 pre-exhaustion suspicion. readingFor clears that only on a reset or when a page reading and a CLI reading agree; this account has CLI readings only, so step 3 got no reading, the wall held, and placement returned fallback. On a fast machine the 80% reading was stamped after `t1 - 1_000`, so the rule did not apply: the test passed only by timing.
2. Both lift steps take one clock value (`t3`, never before `t1` in wave 3) for the reading, the placement `nowMs` and the finish, instead of separate `Date.now()` reads.
3. The `until` helper's 5 s limit goes through `waitDeadlineMs` from `tests/helpers/loadScale.ts`, so it stretches with load and stays under the test timeout.

Line 307 now gets antigravity at any speed because the last reading the gate judged before the wall shows no room, so no suspicion is set, and the step-3 reading is always measured after the wall was set and is judged at its own measurement time.

## Decision-point inventory

None. No product decision point changes.

## 1. Over-block

None. Product code is unchanged.

## 2. Under-block

None for the product. The test still proves the whole chain: the wall holds the message, a fresh identity-stamped CLI reading lifts it early, the replay starts and is bound, and only the app reply deletes the held entry. The added readingFor call is the same judgement any admission makes on a stored reading; it does not lift a wall or set state the chain depends on beyond the last-seen reading.

## 3. Level-of-abstraction fit

The fix is at the test level because the timing dependence is in the test's own ordering of wave 1 and wave 3 on one shared gate. The src rule (D6 suspicion after room shown before an exhaustion) behaves as written.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — this change adds no signal and no authority; it is test-only.

## 5. Interactions

- Wave 1 is unchanged except that its reading, placement and finish share one clock value.
- The readingFor call writes the 0% reading to the gate's in-memory last-seen entry and its reading log, both already written by the step-2 dispatch's own admission a moment later.
- Observation for the owners of quotaFailover.ts: a CLI-only account that gets a D6 pre-exhaustion suspicion cannot clear it before the reset, because the clearing check compares a page reading with a CLI reading and there is no page reading. This change does not alter that; the test no longer depends on it either way.

## 6. External surfaces

None.

## 7. Multi-machine posture

Not applicable; test only.

## 8. Rollback cost

Revert the one test file and the two notes. No state, migration or agent repair.

## Conclusion

The flake came from the test, not the product: whether D6 fired depended on whether more than one second passed between wave 1 and wave 3. The order is now explicit, the clock reads are single, and the wait is load-scaled.

## Screen

Mini, 03:43-03:53 PT 11 Dec (Turns 3ac8a94d): tests/e2e/agy-wall-held-message-replay-lifecycle.test.ts alone, 10 runs as two parallel waves of five, all rc=0 (Tests 2 passed each); tsc rc=0, lint rc=0.

## Second-pass review

**Reviewer:** echo-topic-145097 (echo-topic-145097, a peer session, not the author's subagent). CONCUR, message c66a0dd6-2ac0-486e-bb4f-895423854811, harm-only, one round: "CONCUR on exact tree 7f05c0ca. The test still exercises wall marking, admission-time reading judgment, wall lift, held-message replay and app-reply deletion. I found no weakening or concrete harm."
