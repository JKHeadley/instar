# Side-Effects Review — invite pairing test cleanup deadline scales with load

**Version / slug:** `quarantine-group-5`
**Date:** `2026-12-11`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: the invite pairing test file failed full verification runs on a busy machine when its cleanup ran past ten seconds — surface: the afterAll deadline in tests/e2e/threadline/pairing-invite-production-path.test.ts`

Tier 1, test-only, reversible. Tests are not run by the author because the coordinator owns the test slots.

## Summary of the change

The file's afterAll hook stops every agent the file booted (up to sixteen: server, trust system, relay client, temp project) and then the in-process relay, one after another. It had no deadline of its own, so the runner's default 10 second hook deadline applied. The hook now takes scaled(60_000) from tests/helpers/loadScale.ts, which is 180 seconds at the default load scale. No assertion, wait or test body changes.

## Decision-point inventory

- afterAll in tests/e2e/threadline/pairing-invite-production-path.test.ts — modify — longer, load-scaled deadline for teardown only.

## 1. Over-block

None. A longer hook deadline cannot make any check fail that passed before.

## 2. Under-block

A teardown that truly hangs now takes up to 180 seconds to be reported instead of 10. It is still reported as a failure, so nothing is hidden; the cost is a slower red on a real hang. If the cause of the past failures was not the hook deadline (the run logs name no failed test, so the exact error text was not kept), the file can still fail, and the next failure will carry its own message.

## 3. Level-of-abstraction fit

The deadline belongs to this file's own hook, next to the work it bounds. The shared loadScale helper is the existing single setting for load-stretched waits.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — test-only; no signal or authority path changes.

## 4b. Judgment-point check

No judgment point is added.

## 5. Interactions

The e2e lane runs files one at a time, so a longer teardown delays only the next file and only when teardown is actually slow. The test timeouts (60 s per case, 120 s lane default) are unchanged.

## 6. External surfaces

None.

## 7. Multi-machine posture

Not applicable: test-only.

## 8. Rollback cost

Revert the two-line change. No state or data is involved.

## Conclusion

A one-line deadline on teardown removes the likely source of the file-level failures without weakening any check.

## Second-pass review

pending
