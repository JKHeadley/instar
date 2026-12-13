# CONST7 report: pr-description-route, round 7

Input: conf-13.json (14 findings) and conf-14.json (10 findings), run on r6. Nothing was compiled, tested or run; every change below is read-and-edit only.

## Priority 1: internal contradictions (one statement per rule)

- **Section 7 against section 4 (Team).** The section 7 results row now states section 4's scope: every capability, the Chief's included, lists only the result it was issued for; several list their union; `?scope=all` is 403. The unit and integration tests already assert per-result scope (round 6 rows kept).
- **Canary runs per day (3 against 8).** There is one value, `canaryMaxRunsPerDay` = 3, in `prDescriptionTuning.ts`. Every "bound 8" is removed from the spec, the constants table, the decision table and the upgrade note. A per-repository `maxRunsPerDay` replaces the default as a soft budget.
- **IPv6 loopback.** `::1` is accepted everywhere: section 6, the constants table, the decision table and the section 7 pull-test row, which wrongly listed `::1` as refused. Refused forms: `::2`, `::`, a bracketed `[::1]` in config, `localhost`, `0.0.0.0` and a `url`. Code and tests already agreed.
- **Full pass (Remove What Demands Attention).** The spec now has one tunables table under "Hard floors and tunable defaults", and it is the only place a value is given.
  - Section 3 through section 7, the constants table, the decision table, the frontloaded decisions and the symbol-versus-state table now name the tunable instead of restating its number.
  - In the code, every module constant re-exports `PR_DESCRIPTION_TUNING_DEFAULTS.<name>` (readback, canary, canary pull, readiness, `MAX_OPEN_REQUESTS`).
  - The tuning unit test checks that each constant equals its default.

## Priority 2: defects

- **Drain (Accepted Intake Must Drain, No Manual Work).**
  - `drainWaiting` runs on every readback pass, not only on a settlement.
  - A failed read records a `retry` with its own backoff (`waitingRetryStartMs` to `waitingRetryCapMs`). After `waitingMaxAttempts` the request closes `gave-up`, which is raised to the Chief.
  - A request whose write fails, or that is too large for one journal line, is held in memory with a marker, and its write is retried. A restart closes it `lost-on-restart`.
  - Admission's transient read failure and spent read budget now keep the request (`BASELINE_UNREADABLE_KEPT`). The "try again" sentence is deleted.
  - Files: `TrustJourneyRuntime.ts`, `TrustJourneyStore.ts`, `prDescriptionDiff.ts`, `prDescriptionReadback.ts`, `server.ts`, and the integration "round 7 Drain" rows.
- **Close the Loop.** On rebuild, a Chief capability is re-issued for every open result, with or without a caller capability and whatever its age. A result already raised, or past the rebuild window, gets the capability privately. The unit row now asserts re-issue for a caller-capability result, the old row reversed, plus an aged-result row.
- **Capacity.** `canaryWriteBreaker` counts consecutive failures at the dispatch and readback steps.
  - At `canaryWriteBreakerFailures` (3), `canaryRunDecision` answers `wait`/`write-breaker-open` before the probe branch, so passing probes and the half-open window admit no write.
  - Only a later readback match on that repository, or the operator's config `trustJourney.prDescriptionCanary.writeBreakerResetAt`, closes it. It is config, not a route, so sessions cannot reset it.
  - Unit rows cover both sides.
- **Suspicion reader.**
  - It has its own budget, `suspicionMaxPrsPerPass` = 10. The basis: at most 1,200 reads an hour, under a quarter of GitHub's 5,000-an-hour REST limit.
  - It reads oldest first with no age cut. The rest are listed (`suspicionCarried()`, log `pr-description-suspicion-carried`) and read next pass.
  - It no longer uses `readinessMaxReposPerPass`.
  - Unit rows cover budget and carry, and no age cut.
- **Verify the State.** I chose the wording option. Readiness, the canary approval docstring, the server wiring comments and the spec now claim only "route reachable and the approved bytes landed", never which account wrote.
- **Safeguard benefit.** `prDescriptionGuardCli.ts` now keeps the server's last mode per repository (`state/pr-description-guard-mode.json`, written only when the mode changes).
  - On an outage, a cached observe applies only while the config still shows no full-diff surface (`noFullDiffSurfaceInConfig`: no documents, no tunnel).
  - Otherwise the ruled lapse refusal stands.
  - Undelivered records go to an outbox (`state/pr-description-guard-outbox.jsonl`), and the next successful post re-posts up to 20.
  - Unit rows cover both sides.
- **Results route.** It is paged with `limit` (default 50, at most 200), `cursor` and `next`. The 20-capability slice is gone; the stated budget is Node's 16 KB header limit. `?history=1` lists the holder's own closed results whatever their age.

## Priority 3: Judgment Within Floors

- `PR_DESCRIPTION_TUNING_BOUNDS` keeps only one ceiling: `readbackMaxConcurrent` at 100, GitHub's documented concurrent-request limit. Every other override is taken as configured.
- These became soft budgets, where work waits instead of being refused:
  - the open-request cap, for description edits (`queue-full` is kept and sent when room frees);
  - canary runs and probes (`wait`);
  - deferred reads;
  - the readiness and suspicion passes (carried).
- The split part count ceiling is removed.
- The fixed 1 KB envelope allowance is replaced by measuring the exact journal line, with every number at its widest.
- Rejections remain only at the five floors.

## Ruled divergences

- Kept unchanged: the offline shell veto (Signal vs Authority). Observe-through-outage is a narrow exception, not a reversal.
- Added: attributed quotes were removed by decision. The pointer is `CONST5-REPORT.md`, section F.

## Docs

The following were updated for round 7: the spec, `pr-description-route.eli16.md`, `src/data/awareness/pr-description-route.md`, `upgrades/next/pr-description-route.md` (a new CONST7 section, marked not run), and `upgrades/side-effects/pr-description-route.md`. The side-effects guard row was stale: it said the guard reads the readiness file and allows when the holder is dark. That row is now corrected.

## Known limits

- Nothing compiled or ran. New test rows may need fixes: in the readback unit test, the suspicion keys and the drain-only constructor; in the guard test, the outbox fake.
- The guard's config test treats `tunnel.enabled` as a surface, while the server checks a live tunnel link. A configured but down tunnel therefore refuses during an outage instead of observing. That errs toward the ruled refusal.
- A memory-held kept request is lost on restart. This is recorded and raised, not silent.
- `selfActionRegistry.ts` calls `canaryRunDecision` with default arguments, so the write breaker is not applied on that path. Check that it compiles.
