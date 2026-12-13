# Side-Effects Review — The recovery slot smoke limit is a named constant, and the tests that run the real builder allow 90 seconds

**Version / slug:** `recovery-slot-smoke-limit`
**Date:** `2026-12-11`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: observed: two recovery integration tests failed when the slot's cold smoke start took longer than 15 seconds under test-line load — surface: src/recovery/RecoveryRuntimeSlot.ts (optional limit; production unchanged)`

This is a Tier 1 change: one time limit, reversible by a revert.

## Summary of the change

The smoke check's literal 15000 ms becomes the exported constant `RUNTIME_SLOT_SMOKE_TIMEOUT_MS = 15_000`, and `prepareRecoveryRuntimeSlot(sourceEntrypoint, stateDir, options = {})` takes an optional positive integer `smokeTimeoutMs`. Production callers pass nothing, so production behaviour is unchanged. The two integration tests that run the real slot builder pass 90 s, raise their wrapper around the build from 60 s to 180 s, use 90 s for their own cold starts of the slot, and set a 300 s per-test limit (the integration default of 120 s sat below the new wrapper).

Production stays at 15 s on purpose: the smoke check is synchronous, and `RecoveryEnrollment.prepare` runs it on the recovery-enrollment-advert mesh RPC path, whose caller (src/commands/recoveryMainWiring.ts) allows 35 s. A longer production limit would hold the server's event loop past that deadline and block every other request meanwhile (Scaling, review 5124a866). Letting production wait longer would need the check made asynchronous, which is a separate change.

## Decision-point inventory

- The smoke check's pass condition is unchanged: the output must be exactly `recovery-slot-ok`, else the slot is refused.
- A non-integer or non-positive `smokeTimeoutMs` falls back to the 15 s default.

## 1. Over-block

None in production. In the tests, a healthy slot under test-line load is no longer failed at 15 s.

## 2. Under-block

None. Production limits are unchanged; the tests still fail on a slot that does not answer `recovery-slot-ok`.

## 3. Level-of-abstraction fit

The limit stays where the child is started; the option lets a caller outside the server choose a longer one, and the constant documents why production keeps 15 s.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No: no signal or authority changes; a time limit only.

## 4b. Judgment-point check

None added.

## 5. Interactions

None in production: every production caller passes no options. The vi.mock wrapper in the lifecycle test and the sibling test's own wrapper are the only callers that pass the option.

## 6. External surfaces

None.

## 7. Multi-machine posture

Identical on every machine.

## 8. Rollback cost

Revert the commit.

## Evidence

On 11 Dec 2026, tests/integration/recovery-installation-update-lifecycle.test.ts failed twice on the Studio test line (main run 07:23 UTC; #4589 20:34-21:12 UTC), each with `spawnSync ... ETIMEDOUT` on this smoke check after 15 s, and passed on retry. The #4589 retry cost main its equal-tree credit and a full main check of about 38 minutes on the lead machine.

## Conclusion

The two tests stop failing on a slow cold start under test-line load; production timing, and the server's responsiveness on the advert path, are unchanged.

## Screen

run-569 (Mini, Turns 41e42d87) on bbfe9891: VERDICT: GREEN-FOCUSED: only the selected files ran and passed. NOT RUN here, owed to the full: none; real-Chrome 0. tsc 0, lint 0.

## Second-pass review

**Reviewer:** Scaling the Test Line (echo-scaling-the-test-line, a peer session, not the author's subagent). CONCUR, message cd560922-8ca5-448e-adf5-00bdf7b4a001, harm-only, one round: "CONCUR on exact tree bbfe9891310f7c8cb56db4c12c50506a46ee1f72. The production default remains 15 seconds, so the synchronous server block and the 35-second peer-advert timeout are unchanged. No production caller passes the longer option; only the two test wrappers pass 90 seconds, and those run outside the server. Their outer 180-second and per-test 300-second limits remain above the child limit. I found no new production harm. This narrows the fix to the observed test-line timeout; it does not change production behavior. Static review only; I did not run tests."
