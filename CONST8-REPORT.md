# CONST8 report: pr-description-route, round 8

Input: conf-15 (12 findings) and conf-16 (13 findings). Nothing was compiled, tested or run. Every change below was made by reading and editing files only, and every new or changed test is unrun. Stop rule: the two ruled divergences (offline veto, quotes) stay as recorded. The offline-veto text was only narrowed, to match the new observe cases.

## Must fix

1. **Accepted intake drains.** "Kept" is answered only after the whole request (its body, or a split's parts) is a durable `pr-description-waiting` journal record. The memory holding (`waitingMemory`) is gone.
   - A request that cannot be made durable is refused `not-kept` with a plain reason (`NOT_KEPT_MESSAGES`): `too-large-to-keep`, `waiting-full` or `not-recorded`.
   - A successor drains the request from the journal. A round 7 fold bug, where kept splits carrying `parts` were never folded, is fixed.
   - Files: TrustJourneyRuntime `keepWaiting`, TrustJourneyStore, AccountPathService `ProposeResult`, routes `cardResult`.
2. **Bounded blast radius.** New tunables `waitingMaxCount` (50) and `waitingMaxBytes` (4 MiB). Past either one, a new request is refused `waiting-full`. The store exposes `waitingOpenTotals()`. The spec's floors sentence now names this as the only refusal that comes from a tunable.
3. **No unbounded loop.** A line that can never fit the journal is refused at intake.
   - A legacy round 7 memory marker, which has no body anywhere durable, closes `too-large` after one look.
   - A drain write breaker (`waitingWriteBreakerFailures`, 5) pauses the drain for `waitingRetryCapMs`.
4. **Claim release needs proof.** Each claim now carries its epoch and a `claimant` (the boot nonce). `releaseOrphanClaims` releases a claim only when `claimantGone` returns a proof: `epoch-moved`, `process-restarted` or `admission-ended`. A claim still in flight is never released.
   - The release record is `claimant-gone` and names its proof.
   - `fenceRefuses` refuses any later dispatch for that approval and baseline.
   - `baselineClaimTimeoutMs` is now only a quiet period.
5. **Cross-store coherence.** The guard's machine-local mode cache is removed. During an outage, observe comes only from the agent-wide config, through the new leaf module `prDescriptionGuardMode.ts` (`configObserveReason`), which the server also uses.
   - Observe that only the server can know (a failed credential or connector) falls to the ruled refusal, and the refusal message says so.
   - Spec §5 states this explicitly.
6. **Migration parity.** `migratePrDescriptionGuardEnforcement` is called from `PostUpdateMigrator.migrateConfig`. It sets `github.prDescriptionGuard.enforcement: 'after-readiness'` only when no canary source is configured and no value is set, and it is idempotent.
   - With this setting, readiness observes each repository until its first canary `match`.
   - Tests: the new `tests/unit/PostUpdateMigrator-prDescriptionGuardEnforcement.test.ts` and rows in the readiness test file.
7. **Contradictions.**
   - Reader version: one statement in §8 (`TRUST_READER_VERSION` 4; plain card 3, split or full-diff card 4).
   - Canary run budget: the leftover "bound of 8" in §6 is removed, and §6 and the tunables table now agree that there is no override ceiling.
   - Graduation is stated once (the duplicate paragraph now points to the criterion).
   - The deferred-read count is gone everywhere.
8. **Readiness wording.** Readiness now says only "route reachable, bytes landed". The "write ability is proven by the canary" and "write proof" phrases are removed from the spec (§6 bullet), the canary and readiness comments, and the upgrade note.
9. **Safeguard benefit.** Readiness marks a repository `observe` when no governed route can complete: no read credential or access, the connector's write check says it cannot write, card off, no approval path, the canary write breaker open, or no canary source.
   - `guardReadiness` and `forGuard` map that to observe.
   - Transient failures (a read that failed just now, a check that could not run, a stale canary) still refuse.

## Judgment fixes

- **Kept edits pause.** After `waitingMaxAttempts`, when there is no read access, or when the queue stays full past `waitingQueueMaxMs`, the request pauses. It stays kept, is retried at the cap, and the Chief is told once, including how to retire it.
  - Retirement happens only through `trustJourney.prDescription.retireWaiting`, which is the owner's or the Chief's decision (`retired-by-decision`).
- **Write-breaker trial.** A probe while the breaker is open that passes both the read and the connector's own write check is recorded `write-corroborated`, and admits exactly one fenced full run (`canaryRunDecision`, reason `write-breaker-trial`).
- **Deferred reads.** `readbackDeferredReads` is removed. Every Retry-After is scheduled at GitHub's stated time while that time is within `readbackReadBudgetMs`.
- **Graduation.** Graduation now needs representative raw-edit coverage: one judged example per raw-edit kind, plus every suspicion readback that came back `changed` or `no-baseline` explained. It no longer needs an explanation for every raw-edit record.

## Docs

The spec sections are updated: tunables, Retry-After, §3 Drain and decision J, §5 outage, §6 observe and the write breaker, §7 test rows, §8 migration, and the decision and constants tables. Also updated:
- the side-effects guard row (mode cache removed);
- the upgrades/next CONST8 section;
- eli16;
- the awareness doc (the `not-kept` answer).

## Risks to check when tests run

- Existing readiness rows with card off, no access or no approval now carry `observe: true` on the repository entry. Their `reasons` arrays are unchanged.
- `migrateConfig` now adds a `github.prDescriptionGuard` key to configs with no canary source. I grepped for migrator tests that assert an unchanged config and found none.
- The round 7 drain integration rows were rewritten for the pause and refuse behavior. The readback unit row for the Chief notice now expects the wording "is paused".
