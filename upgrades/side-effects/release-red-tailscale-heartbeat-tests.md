# Side-Effects Review — Two main-run test races: Tailscale fixture first exec, heartbeat scan vs deadline

**Version / slug:** `release-red-tailscale-heartbeat-tests`
**Date:** `2026-12-16`
**Author:** `echo (Small Failures builder session on the Studio)`
**Second-pass reviewer:** `Increasing Throughput (non-author; held r1 e0e78411 b0f3cbaf, r2 2b6ba8f8 af641b95, r3 b7027f85 c8217ecb; CONCUR on r4 63e2440e in 0272988a, withdrawn for the fixture in fe1cc7d7 after the push-config RED; CONCUR on r5 5ca749b6 in c2b1ac89)`

**Change class:** correction — corrects: observed: the Studio main run 72e8179e on release 64311b97 (16 Dec 2026, 46 min 38 s) failed on two tests: recommended-services-tailscale-recipe.test.ts:82 read timeout (one candidate exec killed at its 10 s limit; expected ok; no solo run saved), and resume-heartbeat-health-concurrency.test.ts:139 counted 22 of 25 archive partitions because the 1.2 s probe deadline cut the scan (the failing case took 1207 ms; two saved solo re-runs passed in 145 and 34 ms) (Chief b1b67e3b) — surface: two test files only

## Summary of the change
Test-only. No product code changes and no time limit changes.

1. **tests/unit/recommended-services-tailscale-recipe.test.ts.** Only in the failing case ("the first program that answers wins"), the two fixture programs each run once before the product's read, through `warm(file, budgetMs)`.
   - Warming runs only when currentTestTimeoutMs() is a finite number of at least 120 000 ms (the known unit timeout). Both warm-ups then share one fixed 76 000 ms cap: 120 000 × WAIT_SHARE_OF_TEST_TIMEOUT (0.8), less 2 × the product's 10 s. Each gets the remaining cap as its execFile timeout, with SIGKILL.
   - Under any other timeout (the 10 s push config, any shorter setting, or a missing or non-finite one) no warm-up runs, and the case reads the programs exactly as on main. No substitute timeout is assumed, no timeout of 0 is passed, and the case never returns early.
   - The case asserts each warm-up exited 0 and printed its written BackendState.
   - The product read, its 10 s limit and the PATH-first assertion are unchanged. The other cases and `program()` are unchanged.
   - What is known: the product read returned 'timeout', so one candidate exec was killed at 10 s.
   - What is not known: which candidate (a first program that failed without usable output would pass the read to the second), its elapsed time, and the cause. The unit lane's raw report was not kept, and no solo re-run of this file was saved.
   - Likely, unproven cause: a host first-run cost on a newly written program's first exec (on macOS the per-exec first-run security check; one slow Studio window on 12 Dec showed 327 such scans).
   - The same lane's worker RPC timeout (snapshotSaved) is separate and owned by Throughput.
2. **tests/integration/resume-heartbeat-health-concurrency.test.ts.** The untagged-session case observes the tick's own lookup through a call-through spy on resumeMap.jsonlExistsAsync.
   - The spy returns the original promise. It immediately attaches fulfilment and rejection observers that record the outcome and `signal.aborted` AT SETTLEMENT. Read later, the signal proves nothing, because the 2 s pass signal stays linked.
   - The tick, the health loop, the lag probe, the spy restore and the draining of every recorded lookup sit in try/finally, so all of them settle before any assertion can throw.
   - Asserted: the /health and lag bounds are unchanged (under 500 ms each); exactly one call for the stale id; sync reads and names 0.
   - Cancelled means: rejected with exactly the signal's own abort reason (recorded at settlement as signal.aborted && error === signal.reason), or a miss reported after the signal had fired. Either deadline may win: the probe deadline aborts with an AbortError, and the 2 s pass deadline (AbortSignal.timeout) with a TimeoutError. No list of error names is used.
     - On cancellation only, partial counts are accepted. Then, after resetRolloutLookupState, the same lookup with no deadline must enumerate once, read all 25 partitions and miss.
     - In every other case (normal completion, an error not caused by an abort, a miss before any abort), the outcome must equal { found: false, abortedAtSettle: false }, with 1 enumeration and 25 asynchronous reads.
   - The two following ticks must reuse the miss (enumerations unchanged, negativeHits +2), and the mapping stays null.
   - The earlier fix, #4657, scaled the probe deadline (400 ms × 3). The full-scan counts still raced it. This removes the race without widening anything.
   - The config fixture is now fully typed: users, sessions.projectName and completionPatterns, scheduler.quotaThresholds, the monitoring fields and updates.autoApply. That clears the TS2352 conversion error present on 64311b97.

## Decision-point inventory
None.

## 1. Over-block
None.

## 2. Under-block
A lookup cancelled by its deadline no longer has to finish the whole scan, because the cut is the product's bound. Every other outcome must show the full scan, and a cancelled one is followed by a clock-free full scan. In the precedence case, the fixture programs' first exec is no longer timed by the product read. The shared budget, exit and output checks catch a hung or wrong fixture.

## 3. Level-of-abstraction fit
Fixture and assertion changes inside the two test files.

## 4. Signal vs authority compliance
Not applicable.

## 4b. Judgment-point check (Judgment Within Floors standard)
None.

## 5. Interactions
No shared helpers changed. The spy is call-through and is restored in finally. The tick's lookup is drained before any reset, so its enumeration's finally (which deletes the in-flight key, sessionPaths.ts:448) and the probe's outstanding slot (ResumeHeartbeat.ts:104-117, cleared when the request settles) have run before a second scan starts.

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

- **Searched:** "resume-heartbeat-health-concurrency", "recommended-services-tailscale-recipe", "expected 20 to be 25", "probe deadline" and "first-run" in failure records, retried-file lists, side-effects records and merged changes (16 Dec 2026).
- **Found:** the heartbeat test failed the same way on 12 Dec 2026 (20 of 25 partitions read), and #4657 scaled the probe deadline (400 ms × load scale); #4452 (9 Dec 2026) replaced an earlier 250 ms bound in the same test; a slow Studio window on 12 Dec 2026 logged 327 per-exec first-run security scans. None found for the Tailscale test.
- **Differs:** #4657 gave the scan more time, and it still raced the clock under load. This removes the race: the full scan is required unless the lookup settled with its signal's exact abort reason, and then a clock-free full scan follows. The Tailscale test is the first to run its fixture programs once before a timed product read, under one shared budget.

## Evidence
- cos-restore/failure-72e8179e/.local-verify-failures.json.
- Run dir .worktrees/.verify/runs/64311b977153/.local-verify-reports/integration-3.json: the case took 1207 ms and failed; integration-rerun-0-1 and 0-2 passed it in 145 ms and 34 ms.
- waitDeadlineMs(400) = 400 × INSTAR_TEST_LOAD_SCALE default 3 = 1200 ms.

## Checks
- Increasing Throughput held r1 e0e78411 (b0f3cbaf): the first heartbeat phase accepted zero work, the direct lookup seeded the cache, and the warm-up was unbounded and unchecked.
- Increasing Throughput held r2 2b6ba8f8 (af641b95): cancellation was read after settlement, the two warm-ups did not share one budget, and the fixture typing was incomplete.
- Increasing Throughput held r3 b7027f85 (c8217ecb): matching on the name AbortError rejected a valid pass-deadline TimeoutError and would accept an unrelated error named AbortError. r4 matches the signal's exact abort reason. Throughput gave CONCUR on r4 (0272988a); the underlying exec timing cause remains unproven.
- Turns' 5j push-config run of 82de5561 (60f62be9) failed this case at once: the budget was 10 000 × 0.8 − 20 000 = −12 000 ms and the case refused. The Chief held it (98416d03). Throughput withdrew its r4 concurrence for the fixture (fe1cc7d7): a positive-only guard is also too small just above 25 s. r5 warms only when the test timeout is finite and at least 120 s, with a fixed 76 s cap, and otherwise goes straight to the unchanged product read.
- narrow-typecheck on both files: 0 errors, 0 in imports, 0 global.
- Fixed-wait ratchet count for both files is 0. git diff --check is clean.
