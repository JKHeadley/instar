# Side-Effects Review — the guard's hung-lookup timing test gets a stated margin and a fixed deadline check

**Version / slug:** `guard-hung-lookup-timing-margin`
**Date:** `2026-12-15`
**Author:** `echo (Small Failures builder)`
**Second-pass reviewer:** `Jobs and Projects (non-author)`

**Change class:** correction — corrects: observed: on 15 Dec 2026 the rerun of a group change failed only on tests/unit/dangerous-command-guard-fail-closed.test.ts 'a checks lookup that hangs is refused within the 5-second engine limit' (expected 5020 to be less than 5000) on a loaded machine; the bound equalled the limit it measures — surface: tests/unit/dangerous-command-guard-fail-closed.test.ts, the gate's fail-closed cases for both rendered guard copies

## Summary of the change

Test only. The wall-clock case bounded the whole guard run, bash start included, by exactly the 5 s engine limit, so any scheduling delay failed it. It now allows the limit plus a stated 1500 ms margin and asserts that this is still shorter than the fake checks lookup's 8 s hang. Because a margin alone could let the guard's own deadline drift past the engine limit unnoticed, a new deterministic case reads each rendered copy (migrator and init) and requires exactly one DCG_DEADLINE, below 5 s and at least 1, with the remaining time feeding the lookup's alarm and a refusal when it runs out.

## Decision-point inventory

- None in product code. Two test cases: one new static case, one timing case with a margin.

## 1. Over-block

None: no product behaviour changes.

## 2. Under-block

The timing case is looser by 1.5 s; the static case covers what that loosening could miss (an internal deadline at or past the engine limit).

## 3. Level-of-abstraction fit

The deadline is a constant in the rendered guard text, so a text check on each rendered copy is the direct test.

## 4. Signal vs authority compliance

Not applicable: test only.

## 4b. Judgment-point check (Judgment Within Floors standard)

No LLM judgment.

## 5. Interactions

The static case depends on the current dcg_gh shape; a rewrite of that function must update the case.

## 6. External surfaces

None.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

Fewer false reds that hold up landings.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not applicable.

## 8. Rollback cost

Revert the commit.

## Migration parity

Test only.

## Unverified, stated plainly

The new patterns were checked with python against both sources (deadline 4 found once in each, all three function patterns match). The test file itself runs in the Turns screen; no test runner was used by the author.

## Seen before

- **Searched:** the guard's other timing tests (tests/unit/dangerous-command-guard*, tests/helpers/dangerousCommand*).
- **Found:** one other wall-clock bound (the FIFO log case, under 8000 ms against a 10 s kill), which already has a margin.
- **Differs:** this is the one bound that equalled its limit.

## Conclusion

The hung-lookup test no longer fails on scheduling noise, and the guard's deadline is checked directly against the engine limit.

## Second-pass review

**Reviewer:** Jobs and Projects (non-author), 15 Dec 2026: CONCUR on head 3f8ce070, static. Checked both rendered copies get one positive deadline below five seconds, the remaining-time feed, refusal on exhaustion and the alarm argument; a six-second deadline fails regardless of scheduling; the timed case still requires refusal before 6.5 s against an 8 s hang.
