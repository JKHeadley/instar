# CANARY-REPORT: spec-author decisions, F4/F5 canary, F9 basis rows, F10 graduation

Nothing here was compiled or tested. No tsc, vitest, node or npm was run, as instructed. Everything below needs a booked typecheck and test run before anyone relies on it.

## Files changed in this pass

- `docs/specs/pr-description-route.md`: section 3 (reserve, epoch fence, claim key, cross-machine wording, the baseline rules), section 6 (per-repository readiness, canary, breaker, containment, and a new subsection "The canary job"), sections 7, 8 and 9, multi-machine posture, Decision points touched (13 new rows), Constants table, maturation plan, Open questions.
- `src/core/trustJourney/prDescriptionCanary.ts` (new):
  - pure `canaryReadiness`, `canaryBreaker`, `canaryBackoffMs`, `canaryRunDecision`, `canaryFixtureCheck`, `canarySteps`;
  - the `PrDescriptionCanary` class (preflight, settle and probe);
  - `prDescriptionCanaryJob(port)`.
- `src/core/trustJourney/TrustJourneyStore.ts`:
  - new record type `pr-description-canary`, with KNOWN fields `runId`, `steps`, `failedStep` and `repositories`;
  - `foldableCanary`, a per-repository canary fold, and the methods `canaryRecords()`, `descriptionApprovalForRequest()` and `descriptionApprovalById()`;
  - the readiness record now carries `repositories[]`;
  - the claim key always ends in `:<n>`;
  - `claimReleased` ignores `closedVia`.
- `src/core/trustJourney/prDescriptionReadiness.ts`:
  - readiness is per repository, with the canary check replacing the 14-day readback window (`WRITE_PATH_WINDOW_MS` removed);
  - `guardReadiness` answers from the repository's own entry;
  - new optional `canaryRecords` dependency;
  - the degradation text no longer says raw edits are allowed again.
- `src/core/trustJourney/TrustJourneyRuntime.ts`: a `canary` slot, and the reserve comment.
- `src/core/trustJourney/prDescriptionDiff.ts`: the reserve comment.
- `src/server/routes.ts`: `GET /github/pr-description/canary/preflight`, and `POST …/canary/settle` and `…/canary/probe`.
- `src/commands/server.ts`: canary wiring, and the readiness degradation's fallback text.
- `src/core/WriteDomainRegistry.ts`: classifies `/github/pr-description/canary/` and `/github/pr-description/raw-edit-record` as cluster-shared. The raw-edit route was unclassified before this pass, so the write-domain ratchet would have failed on it.
- `src/testing/selfActionRegistry.ts`: the `pr-description-canary` controller (eternal sentinel, 1 h rate floor, driven through the real `canaryRunDecision`).
- `src/data/awareness/pr-description-route.md`: the final sentence now matches the lapse ruling.
- `upgrades/next/…` and `upgrades/side-effects/…`: canary notes.
- Tests:
  - new `tests/unit/pr-description-canary.test.ts`;
  - updated `pr-description-readiness.test.ts`, `pr-description-dispatch-fence.test.ts`, the integration test (claim key `:0`, readiness `repositories`) and the e2e test (a canary record before readiness, and the canary routes alive and refusing).

## Decisions applied

1. The fence compares against `LeaseCoordinator.currentEpoch()`. Spec only; the code already did this.
2. The cross-machine guarantee is the fence plus "only the lease holder dispatches". Key uniqueness is a second line. Gap (c) is kept.
3. Record type `pr-description-baseline` is named in the spec.
4. `:<n>`: n starts at 0 and increments on each release. Code change: generation 0 now carries `:0`, where before it had no suffix.
5. No card while the earlier dispatch is unsettled; the agent's next call after it settles gets the card. Spec now matches the code.
6. `mismatch` is released like `previous-text` and `unknown`. Spec, plus a unit row.
7. A closure with either capability releases the baseline. Code fix: `closedVia` was required to be `caller-topic`. "Session token" wording removed. The unit test that asserted the opposite was rewritten.
8. Reserve: kept in memory per process, 3 s until 50 samples, then p95 floored at 1.5 s, back to 3 s after a restart. The runtime does the timing. Spec and comments.
9. The operator setting floored at 1.5 s was already in the code. Added unit rows on both sides of the floor, and the spec.

## Guesses and gaps

- **Job form.** Shipped templates are generated from `getDefaultJobs()` by a script I could not run, and they install on every agent, Echo included. So the job is an exported `JobDefinition` for the test agent's own jobs, not a built-in. The test-agent provisioning that writes it does not exist yet.
- **How Echo gets canary records.** No transport exists from the test agent's journal to Echo's. This is recorded as a spec open question. Until one exists, Echo's readiness is not ready and the degradation stays raised. The guard keeps refusing either way.
- **Grace.** 6 h, my choice: it covers one run plus two backoff retries, and equals one heartbeat.
- **Backoff.** It now doubles: 1, 2, 4, 8, 16 and 24 h. This replaces the spec's earlier 1/4/24.
- **Not implemented.**
  - The `permissions.push` write check, which neither readiness nor the probe does yet.
  - The scripted demo-owner approve step. The job prompt names it, but no driver was located.
  - The weekly simulator approval.
  - Integration tests for the canary routes.
  - The convergence suite run for the new controller.
- **Older text.** The side-effects file still describes the readiness copy file in older sections. Pre-existing comments and spec text carry internal message ids; none were added in this pass.
