# Closure capability: implementation report

Spec: docs/specs/pr-description-route.md section 4 (resolve route) and the "Closure capability" test line.

## Files changed

- src/core/trustJourney/prDescriptionReadback.ts
- src/core/trustJourney/TrustJourneyStore.ts
- src/server/routes.ts
- src/data/awareness/pr-description-route.md
- tests/unit/pr-description-readback.test.ts
- tests/integration/pr-description-diff-card-routes.test.ts
- tests/e2e/pr-description-route-alive.test.ts

## Design choices

- **Where the hashes live:** on the readback record itself, as `callerCapabilitySha` and `chiefCapabilitySha` (sha256 hex). A `match` record has neither, so a matched result can never be closed. Both fields were added to the store's allowed-field list (`KNOWN`).
- **Minting:** `mintClosureCapabilities()` makes two values with `randomBytes(16).toString('hex')`, minted in `record()` before the readback write, and only for a non-match result. If the first-record-wins write is dropped, nothing is posted.
- **Delivery:** the caller's capability goes into the caller notice text. The Chief's capability is held in memory on `OpenResult.chiefCapability` and goes into the Chief's attention line, whether that line is raised at once (no topic) or an hour later.
- **Comparison:** `closureCapabilityMatch()` hashes the presented value and compares it with both stored hashes using `timingSafeEqual`, always comparing both. A value that is not a string, is empty, or is longer than 200 characters gets no match.
- **Order of checks in `close()`:** lease holder, then reason, then the result exists, then not a `match`, then the capability (403 `not-the-holder-of-this-result`), then a second closure (409 `already-closed`), then made-again (unchanged).
- **Closure record:** `{approvalId, reason, closedVia}`. The fold now requires `closedVia` to be `caller-topic` or `chief-item`. `closedBy` was removed: these record types have not shipped yet.
- **Route:** takes `{reason, capability}`. Body names are ignored. A missing capability gets a local 403 without a hop. A forwarded call sends `{reason, capability}` unchanged. The reply is `{ok, approvalId, reason, closedVia}`.
- **Removed:** `prDescriptionSessionLive`, `prDescriptionChiefSession`, `closureAllowed`, `ClosureAuthority`, `forwardedCallerLive` and `forwardedChief`. The old F2 comment block was replaced. The hourly listing now says which delivery closed a result.
- **Logs:** the readback's two catch-block logs mask any 32-hex run (`maskCapabilities`).

## Grep proof

The capability reaches `JSON.stringify`/`write` only as a sha256. Its only plain-text uses are the notice text, the Chief line, and the forward body. Tests assert the journal file, the stored records and the reply bodies never contain it.

## Unfinished / limits

- Not compiled and not tested here, because there was no booking. tsc and the three test files must run.
- After a restart the Chief's plain capability is gone (only its hash is stored). A rebuilt Chief line says so, and the caller's capability still closes the result.
- The Telegram deliveries themselves (topic history) hold the capability by design.
