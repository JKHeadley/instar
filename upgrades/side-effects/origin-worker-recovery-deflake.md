# Side-Effects Review — origin worker recovery test uses production-scale deadlines

**Version / slug:** `origin-worker-recovery-deflake`
**Date:** `2026-11-29`
**Author:** `echo (Telegram Parity; reported by Feedback Reports after Local Verify failed PR 4103 on this test)`
**Second-pass reviewer:** `independent read-only reviewer (see Second-pass review)`

## Summary of the change

Test-only. `tests/integration/telegram-origin-worker-recovery.test.ts`, case "holds during the stall and delivers again after automatic recovery, with no server restart": the harness now uses `requestTimeoutMs: 2000` (the production default, `ORIGIN_STORE_REQUEST_TIMEOUT_MS`) and `stallTimeoutMs: 4000` instead of 200 and 800, and waits up to 35 s (was 5 s; the worker itself allows 30 s to start) for generation 2 to read ready.

Likely cause (the 409 alone does not say which hold path fired): the reply after recovery goes to a freshly started worker generation. With a 200 ms per-request deadline, the reply's store calls (several per reply) can miss their deadlines on a loaded machine; when a miss blocks a step the reply needs (recording or admission, rather than an evidence write that can fall back to the spool), the reply route holds it (409). Local Verify, PR 4103, 2026-11-29 00:13 PT (run cb39eb8d0e585f592f48f5bd2a9fa95a, head ebc0d54221, base a74e7f46): expected 409 to be 200 at line 104; the same head passed 3 of 3 alone. Production never runs with 200 ms. A 409 after ready is the correct fail-closed answer when a deadline prevents the required recording or admission (an early evidence-store timeout can instead fall back to the spool and still deliver), under production budgets too; this incident shows no recovery defect.

## Decision-point inventory

None in shipped code.

## 1. Over-block

Not applicable.

## 2. Under-block

The test still proves the same things: the reply during a 60 s stall is held (now after about 4 s: a 2 s evidence deadline, then the admission-side call rejected around the 4 s watchdog, instead of under 1 s), nothing reaches Telegram, the same store recovers in place by replacing its worker (generation 2) with one restart whose reason is request-stalled, and the reply after recovery is delivered.

## 3. Level-of-abstraction fit

The third case in the same file already uses 2000/5000 for the same reason (its comment: scheduling delay under CI contention is not a failure).

## 4. Signal vs authority compliance

Not applicable (test code).

## 4b. Judgment-point check

None.

## 5. Interactions

A passing run takes about 3.2 s longer (the stall watchdog moves from 0.8 s to 4 s); the longer wait only matters on a slow restart. Both fit inside the 120 s integration test timeout.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface — not applicable.

## 6c. Delight the user

- Screenshots: no visible change — test code only.

## 7. Multi-machine posture

Not applicable.

## 8. Rollback cost

Revert the one test file.

## Evidence pointers

- The integration file runs on the Studio or Laptop (the M5 runs no integration files by hand); recorded run requested with the handoff.

## Second-pass review

**Reviewer:** an independent read-only reviewer subagent with no author context, on the exact staged tree: CONCUR, nothing blocking. It traced the during-stall reply (evidence write rejected at 2 s and spooled, admission-side call rejected around the 4 s watchdog, hold execution-admission-unavailable), confirmed the watchdog still fires because a deadline miss leaves the request outstanding, that a slow first request on generation 2 cannot add a restart, that nothing re-sends the held reply on its own, and that the 35 s wait covers the 30 s startup cap. Its one wording point (when the held reply returns) was applied.

Before it, Codex CLI (a different model family) ran three rounds: assertions intact, timings deterministic, the cause stated as likely, and the 409 claim narrowed to deadlines that block recording or admission.
