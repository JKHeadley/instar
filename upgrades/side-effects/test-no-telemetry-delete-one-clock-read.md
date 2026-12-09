# Side-Effects Review: telemetry tests stop calling production; one clock read when signing "I am here"

**Version / slug:** `test-no-telemetry-delete-one-clock-read`
**Date:** `2026-12-08`
**Author:** `Echo`
**Second-pass reviewer:** `Increasing Throughput (harm-only pass)`

## Summary of the change

Tests only. No file under src/ changes.

1. `tests/unit/telemetry-routes.test.ts`: the `POST /telemetry/disable` block stubs the global `fetch` in `beforeEach` (`vi.stubGlobal`) and restores it in `afterEach`. Before this change every disable test sent a signed DELETE to `https://instar-telemetry.sagemind-ai.workers.dev/v1/telemetry/<id>` (src/server/routes.ts, the `/telemetry/disable` handler). The tests now assert the URL, the method and the signature header, and pin each outcome: `success`, `failed_500`, `network_error` (with `pending-deletion.json` written) and `not_attempted`.
2. `tests/unit/localVerify/borrowedWiring.test.ts` and `tests/integration/local-verify-borrowed-routes.test.ts`: the "I am here" body is signed with one clock read, `at` and `expiresAt: at + 60_000`. Two reads could straddle a millisecond and exceed `requestMaxLifetimeMs` (src/localVerify/helper/helperProtocol.ts:432), giving a 409 `expired`.

## Decision-point inventory

None. No product decision point changes.

## 1. Over-block

None. The product code is unchanged.

## 2. Under-block

None. The stub covers only this describe block. Supertest goes through node http, not `fetch`, so the HTTP requests to the app are unaffected.

## 3. Level-of-abstraction fit

The stub sits at the test-file level because the route reads the global `fetch` directly. Injecting a client into the route would be a product change, and this fix does not need one.

## 4. Signal vs authority compliance

Not applicable. Tests only.

## 5. Interactions

`vi.unstubAllGlobals()` in `afterEach` restores `fetch` for the later describe blocks in the file, which make no outbound call.

## 6. Rollback

Revert the commit. Nothing persists.

## Second-pass review

**Reviewer:** Increasing Throughput (CONCUR, message 757d758f, 21:30 8 Dec, harm-only).
It checked that the stub asserts the exact endpoint, the DELETE method, the signature header and the success outcome, and that the failure tests cover both a 500 answer and a network error.
