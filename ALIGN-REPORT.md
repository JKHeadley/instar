# ALIGN-REPORT: pr-description-route F1, read budget, baseline release

Nothing has been compiled or tested yet: no tsc, vitest or node runs were made, because they need a booking. Everything below needs a booked typecheck and test run before anyone relies on it.

## Files changed

- `src/core/trustJourney/TrustJourneyStore.ts`
  - New record types `pr-description-baseline` (the claim) and `pr-description-baseline-release`.
  - New KNOWN fields `leaseEpoch` and `releasedBy`.
  - `leaseEpoch` added to the resolution type, and `replaces?` added to the `pr-description-diff` change.
  - Constructor takes a 4th argument, `leaseEpoch?: () => number | null`.
  - A write fence in `write()`.
  - Claim/release fold cases. An unreadable claim still holds its baseline.
  - New: `baselineClaimKey()`, `baselineClaimCount()`, `baselineHold()`.
- `src/core/trustJourney/TrustJourneyRuntime.ts`
  - New dependency `leaseEpoch?`.
  - `AdmitOptions.readBudgetMs` replaced by `deadlineMs`.
  - Epoch re-check, then the claim, then the fenced dispatch.
  - `baselineTaken` (the 15-minute clock) removed and replaced by `baselineHold`.
  - Replacement card, and the release write in the apply case.
  - Delivery samples taken around `proposeForAdmission`, and the reserve computed from them.
- `src/core/trustJourney/prDescriptionDiff.ts`
  - Deadline and reserve constants.
  - `deliveryReserveMs()` and `descriptionReadBudgetMs()`.
  - `fitDiffCard` takes an optional `notice` argument.
  - New `BASELINE_REPLACES_NOTICE` and `BASELINE_TAKEN_REPLACEMENT_CARD`. `BASELINE_TAKEN` no longer says "15 minutes".
- `src/core/trustJourney/AccountPathService.ts`: `proofSubject` binds `replaces`, only when it is present.
- `src/server/routes.ts`: passes `deadlineMs` (8 s, or 6 s when forwarded) and `startedAt`, taken when the request arrives.
- `src/commands/server.ts`: wires `leaseEpoch: leaseCoordinatorRef.currentEpoch()`, or 0 when there is no coordinator.
- `src/data/awareness/pr-description-route.md`: the agent-facing sentence about `baseline-taken`.
- Tests:
  - New file `tests/unit/pr-description-dispatch-fence.test.ts`.
  - Updated `tests/unit/pr-description-readback.test.ts`: the store gets an epoch source, and dispatches carry `leaseEpoch`.
  - Updated `tests/integration/pr-description-diff-card-routes.test.ts`: the 15-minute test is replaced by match-release and previous-text-replacement tests, plus an epoch test and new budget assertions.

## Decisions

1. **No epoch accessor existed** in the runtime dependencies, so I added an injected `leaseEpoch` dependency.
   - When it is absent, the runtime uses `SINGLE_MACHINE_LEASE_EPOCH = 0`, which mirrors `holdsLease`'s "single machine: always true".
   - When it returns null, the dispatch is refused.
   - A store with no epoch source refuses every fenced write.
2. **Where the fence sits.** The fence runs only at `write()`, not when records are folded. Fencing replicated history by today's epoch would drop legitimate older dispatches.
3. **Claim and resolution are two writes:** first the claim, then the resolution, both under the same epoch.
   - A claim with no dispatch resolution, and none being written, holds nothing, because its call was never admitted.
   - An unreadable resolution counts as a dispatch.
4. **Claim key.** After a release, the next claim on the same baseline uses `…:<oldBodySha>:<n>`, where n is the number of earlier claims. Racing writers compute the same key, so only one wins. The repository part is lowercased.
5. **Caller-closure release** is read straight from the `pr-description-closure` record: `closedVia: 'caller-topic'`, with reason `superseded-by-person` or `no-longer-wanted`. This leaves the closure code untouched.
6. **`mismatch` is treated like `previous-text` and `unknown`:** it holds until released.
7. **While the earlier dispatch is unsettled,** the call gets `baseline-taken` with no new card. Once the earlier readback is terminal and not `match`, a replacement card is proposed.
8. **Read budget.** The reserve floor (1.5 s) also applies to an operator's override. A budget of 0 or less does no read and returns `baseline-unreadable`. The old 250 ms minimum read time was removed, since the spec says no fixed cutoff.

## Open questions

1. The spec says to compare against "the epoch in the store's current lease record". The trust store has no lease record, so I used the coordinator's `currentEpoch()`. Is that what the spec means?
2. Uniqueness of a single-winner key is enforced on each machine only: replicated writes of the same key from two machines both succeed locally. Is the epoch fence enough across machines?
3. The spec does not name the claim's record type. I used `pr-description-baseline`.
4. How should a claim be re-taken after a release, when the key is immutable? The generation suffix (decision 4) is my choice.
5. The spec says a `baseline-taken` void comes with "a fresh card" (§3 and line 232). Should that card also be proposed while the earlier dispatch is still unsettled? It would be voided again at dispatch.
6. `mismatch`: should it release the baseline?
7. The spec says caller closure uses a "session token, §4". §4 now uses capabilities. Should a closure with the Chief's capability release the baseline too?
8. The spec says "`proposeForAdmission` already times" delivery, but it did not. I time it in the runtime. Where should "the first 50 measurements are recorded" be kept? For now they are only logged.
9. Should an operator's reserve setting be floored at 1.5 s?
