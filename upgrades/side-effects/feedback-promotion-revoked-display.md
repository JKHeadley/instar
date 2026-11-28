# Side-effects review: drain status no longer reports a live promotion as revoked

## What changes
`GET /feedback-factory/drain/status` builds `consumerPromotion.revoked` in `src/server/routes.ts`. It tested `promotion.revokedAt !== null`, but `FeedbackConsumerPromotionStore` leaves `revokedAt` undefined until a revoke sets it. So every unrevoked record reported `revoked: true`, even while `live` was true.

Seen live on 2026-11-28 at 10:38 PT, right after the operator's Promote tap: the status read `live: true, revoked: true`. The check now counts the record as revoked only when `revokedAt` is set (neither undefined nor null).

## What does not change
- The authoritative checks, `isLive()` and `approvedWorkIds()`, already test `revokedAt === undefined`.
- The proposal route's `summarizePromotionRecord` was already correct.
- Claiming, the promotion and its hashing are untouched.

This changes one read-only status field; nothing decides on it.

## Risks considered
- A consumer that relied on the wrong `true` would now see `false`. No code reads this field to decide anything; the dashboard reads the proposal route.
- Rollback: revert.

## Tests
`tests/integration/feedback-consumer-promotion-proposal.test.ts` gains two checks:
- after a promote, `drain/status` reports `live: true, revoked: false`;
- after a revoke, it reports `live: false, revoked: true`.

## Second-pass review

**Reviewer:** echo-pipeline-strategy (Pipeline Strategy session, an independent read-only reader). CONCUR on staged tree `015b6642c19019ec0e124ebe27fff08029b3f679`, 2026-11-28 11:39 PT.

- `revokedAt` is optional and never null: promote() leaves it unset and revoke() writes an ISO string. So the old check was true for every live promotion.
- No decision reads this status field. `isLive()`, the batch read, the proposal builder and the record marker all test the store record directly, and were already correct.
- The only reader is the dashboard's Development page, which shows the raw object in its Technical fold. The page's actionable promotion item comes from the proposal route.
- So the change corrects only what people see. The two new assertions pin it.
