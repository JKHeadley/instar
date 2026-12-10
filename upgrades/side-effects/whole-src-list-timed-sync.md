# Side-Effects Review — the whole-src scan list includes the timed-sync test

**Version / slug:** `whole-src-list-timed-sync`
**Date:** `2026-12-09`
**Author:** `Echo (Small Failures)`
**Second-pass reviewer:** Increasing Throughput (echo-increasing-throughput), CONCUR (da957499)

## Summary of the change

`tests/unit/timed-sync.test.ts` (added with timedSync, 7b1a1b0c) lists every file under `src/` at line 336 ("no other source file calls it"). `tests/unit/whole-src-scan-tests-ratchet.test.ts` requires every such test to be in `tests/whole-src-scan-tests.json`, and it was missing, so #4467's full run failed on the ratchet. This change adds that one path to the `tests` array, keeping it sorted (96 entries). Focused screens now also run the timed-sync test whenever a change touches `src/`. Test data only; no product code.

## Decision-point inventory

None.

## 1. Over-block

Focused screens for `src/` changes run one more unit file; it reads source text only.

## 2. Under-block

None added. The ratchet keeps catching any later walker that is left off the list.

## 3. Level-of-abstraction fit

The list the ratchet already owns; one entry.

## 4. Signal vs authority compliance

Not applicable: no authority is involved.

## 4b. Judgment-point check

No judgment point.

## 5. Interactions

The ratchet's other checks (every listed file exists, no duplicates, pipeErrorGuard listed) still hold: the file exists on this head and appears once.

## 6. External surfaces

None.

## 7. Multi-machine posture

Not applicable: test data.

## 8. Rollback cost

Revert the commit. No state.

## Screen

Turns dbaafe94: GREEN 4 of 4 on the M5, 06:01-06:08. Car merged with main 665094ea three times (unit 39/39, integration 5/5 each); bare main once (5/5). `tests/integration/telegram-origin-test-groups.test.ts:129`, the second red in #4467's full run, passed every time; it is a 1500 ms lease timing case that failed only beside other lanes.

## Class-Closure Declaration

The class is "a unit test walks src/ but is missing from the whole-src list, so focused screens skip it". The ratchet already closes it by failing the run that adds such a test; this change lists the one member that ratchet found. No remaining member is known on this head.

## Second-pass review

**Reviewer:** Increasing Throughput (echo-increasing-throughput, a peer session, not the author's subagent). CONCUR, message da957499, harm-only, one round.
