# Side-Effects Review — Semaphore test fixture pids can never be the test's own process

**Version / slug:** `semaphore-fixture-pids-never-self`
**Date:** `2026-12-16`
**Author:** `echo (Small Failures builder session on the Studio)`
**Second-pass reviewer:** `Increasing Throughput (non-author), CONCUR 2026-12-16`

**Change class:** correction — corrects: observed: on 2026-12-16 the gate-4 case of tests/unit/host-test-runner-semaphore.test.ts found no holder row in a Mini focused screen (nxMs), the outcome gate 1 gives when the fixture pid 40705 equals the test worker's own pid; the worker pid was not recorded, so the historic cause stays unproven — surface: fixture process ids and failure diagnostics in one unit test file

## Summary of the change
Test file only: tests/unit/host-test-runner-semaphore.test.ts.
1. `fixturePid(n)` returns n, or n + 100 000 (repeated) while it equals process.pid or process.ppid. Every fixed holder id, on the 86 lines that use one (40_000–41_401, including `40_000 + i`, object keys of the fake evidence maps, expected signal targets such as `-40_705`, and pidAlive predicates) go through it, consistently in evidence, row and expected values. Intentional own-process rows (`row()` default, the gate-1 self case, merge-gate waiters) still use process.pid directly.
2. A new case, "gate 4 control", uses the same inputs as gate 4 with the test's own pid. It expects no row, no fake signal, one signal-pid-sanity-refused, reclaim reason ttl-mismatch, and zero mismatch and capacity-only events. This is the deterministic reproduction of the observed red.
3. The gate-4 length assertion carries a failure-only message from `gateDiagnostics`. It holds whether the pid was the test's own, the fake signal count, the reclaim reasons (allowlisted names, else 'other'), and the sanity-refusal, reclaim-mismatch and capacity-only counts. It has no ids, paths or raw messages. Every original assertion is unchanged.

## Decision-point inventory
None.

## 1. Over-block
None.

## 2. Under-block
Other test files hold fixed pids that reach code comparing with process.pid (a static scan found 15). Whether each case is actually exposed needs a per-file read. They are not changed here and are named in Evidence for a follow-up.

## 3. Level-of-abstraction fit
A test helper at the fixture source; no production change.

## 4. Signal vs authority compliance
Not applicable.

## 4b. Judgment-point check (Judgment Within Floors standard)
None.

## 5. Interactions
Fake signals only; the helper changes no timing.

## 6. External surfaces
None.

## 6b. Operator-surface quality (Operator-Surface Quality standard)
None.

## 7. Multi-machine posture (Cross-Machine Coherence)
None.

## 8. Rollback cost
Revert.

## Migration parity
None.

## Seen before

- **Searched:** the test file and src/core/hostTestRunnerSemaphore.ts at main 238e13b2 and at the screened commit 1342facc (both files are identical in the two).
- **Found:** one earlier appearance, on 2026-12-16: the gate-4 case red in Mini screen nxMs (rows [] at the length check); no other collision found. In the code, gate 1 at hostTestRunnerSemaphore.ts:1666 refuses `row.pid === process.pid` and frees the slot, and the fixture pids were fixed numbers near the Mini's test process ids (parent 40492).
- **Differs:** fixture pids can no longer equal the test process.

## Evidence
- Screen nxMs on 1342facc (Mini, 2026-12-16 21:39): the gate-4 case failed at its rows length check (expected 1, got 0). Turns found the vitest parent pid 40492 in unit.log; the worker pid was not recorded. Increasing Throughput traced the self-equality path independently. It also named the alternatives a saved length assertion cannot tell apart: a missing tuning file (capacity-only at the TTL branch) and failed identity corroboration (reclaim-mismatch). The new diagnostics separate all three.
- Other test files with fixed pids reaching a process.pid comparison (static scan, unverified exposure): e2e/local-verify-lifecycle, e2e/reaper-open-work-revival-lifecycle, integration/install-tree-unchanged-after-caches, integration/resume-queue-guard-posture, unit/cloudflare-bin-path, unit/lifeline/lifeline-lock-identity, unit/peer-authorized-keys, unit/reaper-open-work-revival-d2 and -d3, unit/resume-queue-autoheal-lock, unit/resume-queue, unit/single-instance-lock, unit/telegram-origin/browser-enrollment, unit/test-runner-run-classifier, unit/test-runner-selfdisable-patterns.

## Checks
- narrow-typecheck on the test file: 1 error at the unchanged line `acquireMs: '3000000'` (a deliberate wrong-type input). The same error is on main 238e13b2 at its line 1701. Nothing new.
- Fixed-wait ratchet: no wait added.
- Not run by the author: the test file. It runs only in Turns' screen.
