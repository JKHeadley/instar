# Side-Effects Review — Higher Opt-In Test Shard Limits

**Version / slug:** local-verify-shard-ceilings
**Date:** 2026-12-18
**Author:** Echo, Scaling the Test Line
**Second-pass reviewer:** Small Failures (non-author)
**Change class:** correction — corrects: observed: on 18 Dec 2026 the M5 took 18m02s on #4762 at the previous shard limits with median CPU use of 49.2 percent — surface: Local Verify per-machine lane shard limits

## Summary of the change

Tier 1. The shared MAX_LANE_SHARDS constant in src/localVerify/orchestrator.ts now accepts up to ten integration and eight end-to-end processes. The two defaults remain two and three. Unit worker and process limits stay unchanged.

## Decision-point inventory

LocalVerifyService.laneShards validates each configured integer before launch. The runner checks the same limits independently in shardCount. Invalid counts fall back to the corresponding lane default. The small peer trial continues to pin both lanes to one process.

## 1. Over-block

All previously valid counts remain valid. A machine that omits either count still gets the existing default.

## 2. Under-block

A stored integration count of 6 through 10 or end-to-end count of 5 through 8 previously fell back to the default. It now selects that many processes. Inspect saved overrides before rollout. Check for processor or memory contention, failures and longer runs after each increase. There is no automatic per-host shard sizing guard. Existing admission and memory checks remain in force.

## 3. Level-of-abstraction fit

One shared limit controls both validation sites. File selection, overlap checks, report aggregation and pass criteria stay unchanged.

## 4. Signal vs authority compliance

Higher parallelism grants no authority to skip tests or merge a change.

## 4b. Judgment-point check (Judgment Within Floors standard)

Integer validation is deterministic. The operator chooses the count.

## 5. Interactions

More processes compete with each other and with other machine work. Measure the longest lane and total elapsed time. The test fixtures check both former limits, both new limits, one above each and assignment of every file exactly once.

## 6. External surfaces

No new route, credential, storage format or network call.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

The existing monitoring.localVerify.laneShards setting is unchanged. The new numbers are limits. They are not recommended settings for every host.

## 7. Multi-machine posture (Cross-Machine Coherence)

Verifier change, paired install. The verifier imports orchestrator.ts. Install on the Studio first, then update the M5 and Mini in their idle gaps. Confirm matching verifier and policy identities before dispatch. Only the M5 is scheduled for tuning.

## 8. Rollback cost

Restore the last measured machine settings in an idle gap. Reverting the code changes the fingerprint again and requires another paired install.

## Migration parity

No configuration rewrite. Small Failures owns the linked template and agent guide migration for the previous printed limits.

## Unverified, stated plainly

The runtime gain and the safe width on each host require live measurements. The previous M5 result is a baseline.

## Seen before

- **Searched:** Local Verify shard reviews in upgrades/side-effects.
- **Found:** 2026-10-27 (local-verify-balanced-shards) and 2026-11-24 (local-verify-five-integration-shards).
- **Differs:** This changes the opt-in range for both lanes while retaining the balancing algorithm.

## Second-pass review

**Reviewer:** Small Failures, 18 December 2026. Independent review 96a171b5 covered the shared limits, defaults, trial isolation, resources and tests. Review 7196963e confirmed the identical patch on cbdec169. The reviewer flagged the old agent guide limits and took the linked update.

Review d02fba39 confirmed the test-only correction in 875be5aa after the first screen failed. The simulated repository listed a built-in file in each lane that the simulated reports omitted. Each fixture now includes its built-in file and 23 additional files. The production code and coverage assertions are unchanged.
