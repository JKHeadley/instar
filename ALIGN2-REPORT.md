# ALIGN2-REPORT: canary read path, canary completion, review findings a-f

Nothing was compiled or tested. No tsc, vitest, node, npm, git commit or push was run, as instructed. Everything below needs a booked typecheck and test run before anyone relies on it.

## Files changed

New:
- `src/core/trustJourney/prDescriptionCanaryPull.ts`: Echo's loopback pull. It covers source parsing, body parsing, token masking, the `PrDescriptionCanaryPull` class (`pull`, `records`), and the failure sentences.
- `tests/unit/pr-description-canary-pull.test.ts`.

Changed:
- `src/core/trustJourney/TrustJourneyStore.ts`:
  - new record type `pr-description-canary-pull` and its fold check `foldableCanaryPull`;
  - new KNOWN field `runAt`;
  - new method `canaryPullRecords()`;
  - new canary step `write-access`.
- `src/core/trustJourney/prDescriptionCanary.ts`:
  - `approve()`, which runs the write check first and then the scripted demo-owner receipt;
  - `status()`;
  - `demoOwnerReceipt()`;
  - a half-open window with `CANARY_HALF_OPEN_MS` (30 min);
  - a run gate on `approve` and `settle`, answering `no-run-due` or `probe-first`;
  - a `write-access` degradation text;
  - job step 4 now calls the approve route.
- `src/core/trustJourney/prDescriptionReadiness.ts`: optional `writeAccess` and `canaryPull` dependencies, folded into each repository's readiness.
- `src/core/trustJourney/prDescriptionDiff.ts`: `checkWriteAccess()`, which requires `permissions.push`, and a truthful split sentence.
- `src/core/trustJourney/prDescriptionReadback.ts`: `readbackResultsList()` and `RESULTS_LIST_WINDOW_MS` (7 days).
- `src/core/prDescriptionGuard.ts`: provably title-only `gh api` and curl PATCHes are allowed.
- `src/server/routes.ts`:
  - `GET /github/pr-description/readback/results`;
  - `POST …/canary/approve`;
  - `GET …/canary/status`.
- `src/commands/server.ts`: wires the pull (secret read by name from the vault), `writeAccess`, `checkWrite`, `ingest` and `machineId`.
- `src/testing/selfActionRegistry.ts`: the canary model's description only.
- `src/data/awareness/pr-description-route.md`, `upgrades/next/…` and `upgrades/side-effects/…`.
- `docs/specs/pr-description-route.md`: sections 3, 4, 5, 6, 7 and 8, the canary job, graduation, constants, decision points, multi-machine posture, carriers and open questions.
- Tests:
  - `pr-description-canary.test.ts`;
  - `pr-description-readiness.test.ts`;
  - `pr-description-readback.test.ts`;
  - `pr-description-diff-card.test.ts`;
  - `dangerous-command-guard-pr-description.test.ts`;
  - the integration test (canary routes and the results route);
  - the e2e test (the new routes are alive).

## Decisions

- **Task 1. Echo pulls the canary result.** Echo reads it from the config source `{host: 127.0.0.1, port, tokenSecret}`.
  - Refused: a `token` key, any other host, `localhost`, `::1` and a `url` key. Redirects are not followed.
  - Missing, unreachable or malformed means not ready, with the existing degradation.
  - Each new run is recorded once, with its source and the pull time. Staleness is judged on the run's own time.
  - The test agent itself reads its own journal. The open question is closed.
- **Task 2.**
  - Scripted approval: a Telegram reply to the delivered card, sent through the real account path. It sits behind the fixture gate.
  - The write check runs before approval. A failure is recorded as `failedStep: 'write-access'` and answered `no-write-access`.
  - The breaker closes only on a matching run after a passing probe that came after the backoff. This is tested.
  - Teardown: the development agent closes the test PR on the fleet decision, after 7 days with the canary switch off, or at the dark-window end, on the same day.
  - Convergence row: none needed. The ratchet iterates every registered controller, and `canary-retry` matches the detector's `retry` token.
- **a)** Fixed, with guard rows on both sides.
- **b)** The server credential needs `permissions.push`. The connector account is proven by the canary match, since the server cannot query that account.
- **c)** Nothing advances by itself. The spec's "computed split plan" claim is removed, because the code never had one.
- **d)** Graduation is decided by the maturation review with two independent readings; a split means no, and the outcome is reported to the operator.
- **e)** The spec now cites CMT-3091. Until it lands, oversized indivisible edits are refused with split guidance, and the fleet waits on nothing.
- **f)** Done as the results route above, with tests.

## Unfinished

- The weekly simulator approval is not built; it is left to the live harness.
- The carrier ledger and the CMT-3091 excerpt need `refresh-carrier-ledger.mjs`, which needs node.
- The teardown is written in the spec but is not registered as a commitment.
- The spec changed after its review stamp, so it needs re-convergence.
- Test-agent provisioning (the job and the source config) is still missing.
