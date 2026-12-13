# Side-Effects Review — Skipping the live Telegraph test only on a confirmed outage

**Version / slug:** `telegraph-outage-skip`
**Date:** `2026-12-10`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: a Telegraph outage turned the shared test run red for unrelated pull requests — surface: the live Telegraph E2E test skips with a logged reason only on a confirmed outage of the Telegraph host`

Tier 1, reversible test change plus a two-field error tag in the Telegraph service. Tests are authored but not run because the coordinator owns the test slots.

## Summary of the change

`tests/e2e/telegraph-publish.test.ts` keeps its existing retries. After the last retry, if the error is a confirmed outage of the Telegraph host, the test calls the vitest skip with a logged reason, and later tests in the file that depend on its pages skip the same way. Otherwise it throws as before. The classifier lives in one helper, `tests/helpers/externalOutage.ts`. `TelegraphService.apiCall` now attaches `host`, plus `status` on an HTTP failure or `telegraphError` on an ok:false API answer, to the errors it throws. On an answered request the host comes from the final response URL after redirects, falling back to the request host only when that URL is empty; a network failure keeps the request host; the messages are unchanged.

## Decision-point inventory

- `isConfirmedExternalOutage(err, host)` — add — true only for an error tagged with the expected host that carries a 5xx or 429 status, a network failure code in its cause chain, or a `telegraphError` of exactly PAGE_SAVE_FAILED.
- `withTransientRetry` in the Telegraph E2E test — modify — skip instead of throwing when the final error is a confirmed outage.
- `TelegraphService.apiCall` — modify — tag thrown errors with host, status and the API error code; no change to when it throws.

## 1. Over-block

Not applicable as a block; the risk is skipping a real failure. A redirect to another host that answers 5xx or 429 is tagged with that other host and fails. The token-bearing API call now refuses redirects (redirect: error), so the access token in its body can never be carried to another host, and a refused redirect has no outage code, so the test fails. A skip needs the host tag that only our fetch wrapper adds, so our own TypeErrors, parser faults and assertion errors cannot qualify. A 4xx other than 429, any ok:false API answer other than PAGE_SAVE_FAILED, and a malformed body never qualify.

## 2. Under-block

PAGE_SAVE_FAILED counts as an outage only as the exact error code in the API's own ok:false answer, because it reports Telegraph's storage failing, not our request. If Telegraph ever returned it for a fault of ours, that one regression would show as a skip rather than a failure; every other API error code still fails.

## 3. Level-of-abstraction fit

The service is the only place that knows which host it called and what status came back, so it tags the error there. The decision to skip belongs to the test, so the classifier is a test helper, not product code.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — this change produces a signal consumed by an existing smart gate.

The new error fields are diagnostic only; no product code reads them to decide anything.

## 4b. Judgment-point check

The classifier is an enumerable structural rule: an exact host match plus a status range, a fixed list of network codes, or one exact API error code. No message text is matched.

## 5. Interactions

- Existing unit tests that check the thrown messages for "500" and "ECONNREFUSED" still pass, because the messages are unchanged.
- The publish route still hands the thrown error to its existing operator-error formatter; the error is the same Error type with the same message, plus plain extra fields.
- A skipped run is visible in the test report and the console line names the host and the last error.

## 6. External surfaces

None new. The test makes the same calls to Telegraph as before.

## 7. Multi-machine posture

Machine-local test behaviour; no state, no shared files.

## 8. Rollback cost

Revert the four files. No data or agent state is involved.

## Conclusion

The live test stops failing shared runs during a Telegraph outage, while a regression in our request, parsing or code still fails it.

## Screen

Screen by Turns on this exact code tree: tests/unit/externalOutage.test.ts, tests/e2e/telegraph-publish.test.ts, the unit tests of src/publishing (tests/unit/*elegraph*), lint, tsc, no-silent-fallbacks.

## Second-pass review

**Reviewer:** echo-increasing-throughput (echo-increasing-throughput, a peer session, not the author's subagent). CONCUR, message be4683df-f6ab-424b-9995-5885e4afbc96, harm-only, one round: "The token-bearing Telegraph API request now refuses redirects before the request can be forwarded, and the classifier still refuses a redirect error as an outage; published-page fetches carry no token. The original cross-host HTTP-response case uses the final response host. No named harm remains."
