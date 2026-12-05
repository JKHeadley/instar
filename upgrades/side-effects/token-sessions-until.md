# Side-Effects Review — optional upper bound on GET /tokens/sessions

**Version / slug:** `token-sessions-until`
**Date:** `2026-11-29`
**Author:** `Echo`
**Second-pass reviewer:** `not required (Tier 1, read-only query parameter)`

## Summary of the change

Feedback fb-e0f0112c-bc5 (handed to Engine Feature Optimization by the Chief of Staff, 53e17f6d): `GET /tokens/sessions` had only `since`, so the top-500-by-tokens list always ran to now and older small job sessions could not be found. `TokenLedger.topSessions` gains an optional `untilMs` (inclusive; default no upper bound) and the route parses `until` with the same digits-only rule as `since`, echoing `untilMs` (null when absent or malformed). The capability index line names the new parameter.

## Decision-point inventory

None. Read-only query shape.

## 1. Over-block

Nothing is blocked. A malformed `until` is ignored (same as a malformed `since` falls back), never refused.

## 2. Under-block

Not a gate.

## 3. Level-of-abstraction fit

The bound sits in the same SQL `WHERE` as `since`.

## 4. Signal vs authority compliance

Observability only; no authority.

## 4b. Judgment-point check

None.

## 5. Interactions

Existing callers (route without `until`, the two `topSessions` test callers) pass no `untilMs` and get identical SQL results (upper bound `Number.MAX_SAFE_INTEGER`). The response gains one field, `untilMs`.

## 6. External surfaces

One optional query parameter and one response field on an authenticated route.

## 7. Multi-machine posture

Per machine, like the ledger itself.

## 8. Rollback cost

Revert; no state.

## Conclusion

Ship.

## Second-pass review (if required)

Not required: Tier 1, a read-only optional parameter with no decision point.

## Evidence pointers

- `tests/unit/token-ledger.test.ts`: an old small session pushed past `limit` by newer big ones is reachable with `untilMs`; the bound is inclusive; omitting it is unchanged.
- `tests/integration/tokens-sessions-until.test.ts`: over HTTP, unchanged without `until`, the older window with it (echoed `untilMs`), and a malformed `until` ignored.

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable (a missing query bound; the new tests guard it).
