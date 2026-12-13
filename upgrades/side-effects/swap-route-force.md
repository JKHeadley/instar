# Side-Effects Review — operator force on an exact-target swap

**Change class:** capability — ladder: not applicable: an optional request field on an existing route with no switch, POST /subscription-pool/swap takes force with targetAccountId and the busy work gate then restarts with mitigations instead of refusing
**Version / slug:** `swap-route-force`
**Date:** `2026-12-12`
**Author:** `Echo Bugs`
**Second-pass reviewer:** Echo (echo-small-failures-big-delays), non-author: CONCUR

## Summary of the change

Harm prevented: a session whose account is walled stays stuck until the limit resets, because a stale or walled subagent keeps it "busy" and the only operator swap (exact target, interactive-refresh class) is refused session-busy with no way to force it. On 12 Dec this cost a ladder session 33 minutes of refusals and its 2-hourly reviews.

Four source files. `src/server/routes.ts`: the swap route reads an optional boolean `force`, refuses it without `targetAccountId` (400 `force-needs-target`) or as a non-boolean (400), passes it to `onQuotaPressure`, and records it on the manual ledger row (also on the thrown path). `src/core/QuotaAwareScheduler.ts`: `onQuotaPressure` takes `force` and hands `force: true` to the refresh only when the swap is a repair (`repairTargetAccountId`); `RefreshFn` gains `force?: true`. `src/commands/server.ts`: the refresh wrapper passes `force` to `SessionRefresh.refreshSession`, which already supports it (§4.5: overrides the work gate only, never the rate guard, and attaches the mitigation payload). `src/core/SwapLedger.ts`: `manualSwapRow` takes `force` and writes the existing `force` field.

## Decision-point inventory

- Changed: the work gate for an operator exact-target swap may now proceed over busy work, only when the caller sends force:true. The decision itself is SessionRefresh's existing interactive-refresh + force branch; no new gate logic.
- Unchanged: automatic swaps (proactive, reactive, recovery) never carry force; the scheduler sets it only on a repair. The rate guard, framework match and target checks are unchanged.

## 1. Over-block
None added. Two new 400s refuse only malformed or pointless requests (force with no target: the reactive path already proceeds).

## 2. Under-block
A forced swap kills in-flight work. That is the documented §4.5 toll, carried with the mitigation payload (re-injection notice, killed-subagent list) and recorded as force on the ledger. Only a Bearer-authenticated operator caller can send it, the same authority that can already POST /sessions/refresh with force.

## 3. Level-of-abstraction fit
Plumbing only: the decision stays in SessionRefresh's work gate.

## 4. Signal vs authority compliance
The request field is the operator's explicit authority, recorded on the ledger. Invariant I11 (callerClass never from the wire) is kept: the class is still derived server-side; force is the separate, already-designed interactive override.

## 4b. Judgment-point check
No new judgment point.

## 5. Interactions
The anti-thrash engine does not read manual rows (audit only). The reactive path is untouched.

## 6. External surfaces
One optional request field and one error code on an authenticated route.

## 7. Multi-machine posture
Machine-local by design: a swap acts on a session on the machine that runs it; the request goes to that machine's server.

## 8. Rollback cost
Revert the commit. No state or config.

## Conclusion
Small plumbing change exposing an existing, reviewed override to the one route whose own refusal text already told callers to use it.

## Second-pass review (if required)

**Reviewer:** Echo (echo-small-failures-big-delays), who did not write this change, 12 Dec 2026 01:41 PT, read tree 1394b125 on 325b8f50. force reaches SessionRefresh only through the repair path: the route refuses force without targetAccountId (400 force-needs-target) or as a non-boolean; the scheduler passes it only when isRepair, whose callerClass is interactive-refresh; the server wrapper forwards only force === true. In SessionRefresh the flag is read in exactly one place, the interactive-refresh busy refusal, which it turns into proceed-with-mitigation-payload; the rate guard records the attempt before the work regardless of force, and every repair revalidation of the target account (active, executable, fresh, under the soft threshold, improvement delta) runs before refreshFn, unchanged. The manual ledger row records force. The 60-minute stale-subagent reasoning is in the note only, not the code: force does not test subagent age, it is the operator's choice on a named target, and the restart carries the existing mitigation and resume payload. Residual: a forced repair restarts a session doing live work; accepted, operator-only and recorded. CONCUR.

## Evidence pointers
- tests/unit/quota-swap-repair-force.test.ts
- tests/integration/subscription-pool-swap-target.test.ts (force describe)
