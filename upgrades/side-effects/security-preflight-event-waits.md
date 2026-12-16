# Side-Effects Review — Security preflight tests wait on events, not a 1 s clock

**Version / slug:** `security-preflight-event-waits`
**Date:** `2026-12-16`
**Author:** `echo (Small Failures builder session on the Studio)`
**Second-pass reviewer:** `Increasing Throughput (non-author; independent review of r1 and r3, CONCUR on r3 7b8432d7)`

**Change class:** correction — corrects: observed: tests/integration/security-preflight-routes.test.ts failed #4732 (d65aab23, 15 Dec 2026 22:35 PT) at a vi.waitFor using the 1 s default, in a lane part that ran 2274 s, and the same head passed its full rerun at 23:21 PT; inferred, not shown by the saved failure: the wait's 1 s polling expiry passed before the background work it watched (which runs after the trigger route answers) had completed; which step was unfinished is not known — surface: the security preflight tests' waits on the scheduler's background work

## Summary of the change

1. **tests/helpers/security-preflight.ts.**
   - The rig wraps its project's StateManager.appendEvent: it calls the real one first, then records the event and resolves any waiter.
   - It returns eventCount(type) and untilEvent(type, count = 1). An already-recorded event counts, so a late waiter never hangs.
2. **tests/integration/security-preflight-routes.test.ts.**
   - The packet case waits for security_review_preflight, then checks one packet.
   - The off-or-missing case puts a call-through spy on SecurityReviewPreflight.prototype.capture before the trigger, waits for job_triggered, and checks the spawn. It then asserts capture was called exactly once when on and zero times when off. capture is called in the same synchronous block before job_triggered, and a capture started but not yet settled would have no event, so starts are counted directly. When on, it then waits for security_review_preflight; when off, it also asserts no preflight event.
   - afterEach now restores mocks.
   - The AgentServer config is a properly typed InstarConfig fixture (required sessions, scheduler and monitoring defaults, users and messaging). The \`as InstarConfig\` cast is gone; there is no suppression or widening.
   - All existing assertions are kept. Two vi.waitFor calls are replaced.
3. **tests/unit/security-preflight-scheduler.test.ts.** The same rig and the same pattern, so its five vi.waitFor calls are replaced:
   - job_triggered before the spawn checks;
   - security_review_preflight before the packet and persisted-event checks (the persisted queryEvents assertion is kept, because StateManager.appendEvent catches write errors);
   - job_triggered before the capture-spy check.
   The off-to-on case adds a call-through capture spy: zero calls after the off run, then exactly one after the on run.

**Why these waits are exact (source, JobScheduler.ts at 8e38d2a7):**
- triggerJob returns 'triggered' after calling spawnJobSession without awaiting it (line ~1429).
- Inside spawnJobSession, spawnPromise.then(session => ...) (~3289) runs saveJobState, reads the preflight switch and calls capture(...).then(...) (~3352), then appends job_triggered (~3366), all in one synchronous block with no await between them.
- The two other job_triggered sites (~2058, ~2807) are the script-runner and other launch paths, which these prompt-job tests do not take.

**The one way this could do harm:** a test now waits on an event instead of failing after 1 s, so a real break that never emits it waits for the integration testTimeout (120 s) or the unit default instead. That is slower to fail but still bounded, and the failure message names the waiting test.

**Proportion:** Tier 1. Test-only: 3 test files.

## Decision-point inventory
None in src.

## 1. Over-block
None.

## 2. Under-block
None.

## 3. Level-of-abstraction fit
It waits on the scheduler's own events in the shared rig.

## 4. Signal vs authority compliance
None.

## 4b. Judgment-point check (Judgment Within Floors standard)
None.

## 5. Interactions
The e2e test tests/e2e/security-preflight-alive.test.ts already uses an explicit 10 s wait on the same event and is left as it is.

## 6. External surfaces
None.

## 6b. Operator-surface quality (Operator-Surface Quality standard)
None.

## 7. Multi-machine posture (Cross-Machine Coherence)
None.

## 8. Rollback cost
Revert.

## Migration parity
None; test-only.

## Tests and thresholds
No timeout or threshold changes. A clock wait is replaced by the completion signal, and every existing assertion is kept. The effective bound on each wait is now the per-test timeout, read from the configs at 8e38d2a7:
- integration (vitest.integration.config.ts, testTimeout 120000): 120 s;
- unit (vitest.config.ts, testTimeout 120000): 120 s.
Neither file sets its own per-test timeout.

## Unverified, stated plainly
- Not run yet; authors do not run the test runner on the Studio.
- narrow-typecheck on the 3 files: 0 errors, 0 in imports, 0 global. The TS2352 InstarConfig cast that main had at security-preflight-routes.test.ts:12 is replaced by the typed fixture.
- The typed fixture now gives AgentServer values where the cast left fields undefined: sessions (maxSessions 1, echo as the CLI path), scheduler (enabled false) and monitoring (quota and memory tracking off). The route under test is unchanged, but a server path that reads these fields now sees them.

## Seen before
- **Searched:** this session's work ledger; the other users of the rig.
- **Found:** on 15 Dec 2026, #4732 failed here; Turns and a second reader agreed it was unrelated to that change. The Chief asked for a separate timing fix (fc7f81bb), tracked as CMT-5040. The e2e test already waits explicitly.
- **Differs:** this waits on the exact events rather than lengthening a clock.

## Conclusion
Two security preflight tests wait on the scheduler's completion events instead of a 1 s clock. That the failure was this race is inferred from the source; the saved failure does not show it.

## Second-pass review
Increasing Throughput held r1 (e796db9e: disabled-path proof, fixture typing, record wording) and gave CONCUR on r3 b9d83b52 (7b8432d7). Both call-through spies come before the trigger and count starts after job_triggered; mocks are restored; the persisted event assertion is kept; the typed config does not change the exercised route. Turns focused screen pfw1: GREEN-FOCUSED, 21 ran (unit 17, integration 3, e2e 1, every importer of the rig), tsc-mini2 PASS.
