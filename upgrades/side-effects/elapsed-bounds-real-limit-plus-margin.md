# Side-Effects Review — the six riskiest elapsed-time test bounds are written as their real limit plus one shared margin

**Version / slug:** `elapsed-bounds-real-limit-plus-margin`
**Date:** `2026-12-15`
**Author:** `echo (Small Failures builder)`
**Second-pass reviewer:** `Jobs and Projects (non-author); Identity and Security Levels for the guard FIFO row`

**Change class:** correction — corrects: observed: on 15 Dec 2026 a group rerun failed only on a wall-clock bound equal to the limit it measured (expected 5020 to be less than 5000); a read-only sweep of the suite found 168 elapsed-time assertions, of which the six riskiest groups (14 assertions) bound real work a few hundred ms above its limit or with no limit at all — surface: tests/integration/telegram-origin-outcome-owner.test.ts, tests/e2e/telegram-origin-owner-read-alive.test.ts, tests/unit/server-graceful-stop.test.ts, tests/unit/desktop-mesh-broker.test.ts, tests/helpers/dangerousCommandGuardAnchorCases.ts, tests/e2e/claim-intercept-lifecycle.test.ts

## Summary of the change

Tests, plus two constants named in product code with unchanged values. A new helper, tests/helpers/elapsedBound.ts, holds one shared SCHEDULING_MARGIN_MS (1500) and withinLimit(limit). Each of the six risky bounds is now its real limit plus that margin: the owner-read route deadline (OWNER_READ_ROUTE_DEADLINE_MS, 4000, imported) in two tests; stop()'s force-close timer (now AgentServer.STOP_FORCE_CLOSE_MS, 5000); the replay sniff window (REPLAY_SNIFF_MS, 1000, now exported); the hang kill of the guard FIFO case (10000, the only limit there, since the log open is O_NONBLOCK); and the claim-intercept Phase 17 budgets (500 per run, 3000 for ten), named as constants since no product limit exists. Test names now say what is measured.

## Decision-point inventory

- None in product code. AgentServer.stop() reads a static with the same 5000 value; DesktopMeshBroker exports a constant with the same value.

## 1. Over-block

None: no product behaviour changes.

## 2. Under-block

Each bound is looser by up to 1.5 s (the FIFO case by 2 s, to the kill it already used). Every case keeps its outcome assertions: the owner cases still require pending, not safe to resend, why timeout; the broker cases still require the generic refusal and one cancel; the FIFO case still requires exit 2 before the kill and an intact FIFO; Phase 17 bounds stay under the 5 s hook-run timeout.

## 3. Level-of-abstraction fit

One helper for the margin, so a future change of the margin is one line. Limits are imported from the code where the code has a named limit.

## 4. Signal vs authority compliance

Not applicable: tests only.

## 4b. Judgment-point check (Judgment Within Floors standard)

No LLM judgment.

## 5. Interactions

The guard timing test in group B keeps its own 1500 ms margin (same value), untouched here. No static checker was added (Chief: add one only if a THIN or UNKNOWN row flakes later).

## 6. External surfaces

None.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

Fewer false reds that each cost a 40-minute full run.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not applicable.

## 8. Rollback cost

Revert the commit.

## Migration parity

Tests and unchanged-value constants only.

## Unverified, stated plainly

No test runner was used by the author (the Studio refuses one); the Mini screen runs these files. Narrow type check: 0 errors on all changed files. tests/unit/desktop-mesh-broker.test.ts had 2 "Cannot find name BodyInit" errors that are also on main cdc9d4bd; its two uses now name the type as ConstructorParameters<typeof Response>[0] (a type-only change, made after the review and reported to the reviewer). Existing coverage limits noted by the reviewer and not changed here: Phase 17 ignores the hook exit code, and the stop fixture connects to port 0 and accepts an error, so it does not prove a live keep-alive connection.

## Seen before

- **Searched:** the full suite for elapsed wall-clock assertions (168 found, list at the Chief's request).
- **Found:** 15 Dec 2026: one with the exact failing shape (the guard test, fixed in group B) and these six risk groups; three other tests were already widened after flaking under load.
- **Differs:** this fixes the class at its riskiest rows with one shared margin instead of one-off widening.

## Conclusion

The six riskiest timing bounds now state the limit they measure and share one margin, so a loaded machine no longer fails them without a defect.

## Second-pass review

**Reviewer:** Jobs and Projects (non-author), 15 Dec 2026: CONCUR on ef92b584 (tree 42d3b91a), static. Production timers keep their values; the owner, mesh and FIFO cases keep their outcome assertions; Phase 17 bounds stay below the 5 s hook timeout; asked that test names match what is measured (done). Identity and Security Levels, 15 Dec 2026: CONCUR on the FIFO row only: the 10 s process timeout stays, refusal status 2 and elapsed strictly below the timeout are required, the FIFO stays intact for all three writers, and the production open is O_NONBLOCK.
