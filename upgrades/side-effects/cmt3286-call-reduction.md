# Side-Effects Review — reuse identical watch-only verdicts (CMT-3286 second half)

**Version / slug:** `cmt3286-call-reduction`
**Date:** `2026-12-11`
**Author:** `Gap Fixes Go Live (echo)`, author helper
**Second-pass reviewer:** see the Second-pass review section

**Change class:** correction — corrects: repeat paid model calls on identical inputs from the shadow stop gate and the delivery-failure sentinel — surface: internal LLM call volume

## Summary of the change

CMT-3286 second half (FINDINGS "Savings" items 3 and 4, codex-fanout handoff). The cheap half (url-validity skip, combined observe-only reviewers) already landed.

1. `src/server/stopGateShadowReplay.ts` (new) plus wiring in `src/server/routes.ts`: an in-memory store (64 entries, 5 minutes), keyed by session id plus SHA-256 of the authority's whole judged input after trimming. In shadow mode only, an identical input replays the last real verdict with no call. `keyFor` returns null for every other mode, which is read fresh per request, so the enforce path is unchanged. Fail-opens are never stored. A replayed verdict still runs the evidence post-check, the continue counter and the row write. A replay takes no in-flight slot. `/internal/stop-gate/log` gains a top-level `shadowReplays` count.
2. `src/monitoring/delivery-failure-sentinel.ts`: a bounded map (256 entries, 24 hours) keyed by delivery id plus SHA-256 of the redacted text. A retry of identical text skips only the sentinel's own local tone check, after an earlier clean `gate-passed`. A reviewed token to /telegram/reply was deliberately NOT used, because it would let the weaker, fail-open local check stand in for the route's full gate.

Harm removed: repeat paid calls on one subscription login, with zero added strictness.

## Decision-point inventory

- Shadow stop gate: whether a call is made (an identical input replays). It blocks nothing in shadow.
- Sentinel local tone check: skipped on an identical, already-passed retry.

## 1. Over-block

None. Nothing new is blocked.

## 2. Under-block

Proxy rows and system templates skip the route's tone review, so for them the sentinel's check was the only tone review. On an identical retry of text that already passed cleanly, that check is now skipped. It has no context that changes between tries (local-tone-check.ts), and the credential check still runs on every try. The deferred Jev-first comparison is skipped on a replayed stop, so that stop gets no comparison row.

## 3. Level of abstraction

At each call site, beside the existing call.

## 4. Signal vs authority

The stop gate in shadow holds no authority; the enforce path is untouched. The route gate keeps full authority on every send.

## 5. Interactions

The existing deferred-budget and fail-open tests see concurrent first calls and fail-opens only, so none of them replay. The shadow log object's shape is unchanged; the new count is a separate key.

## 6. External surfaces

No message to a person changes. One new field on an internal log route.

## 7. Multi-machine posture

Machine-local by design: both stores are in-memory caches of this process's own recent calls, empty after a restart; nothing to replicate.

## 8. Rollback cost

Revert the commit and ship a patch. Nothing is stored on disk.

## Second-pass review

**Reviewer:** fresh non-author reviewer helper of Gap Fixes Go Live, briefed without secrets, read-only (CONCUR 00:33 PT Fri 11 Dec 2026, tree d9689ee2). Mode is read per request and keyFor keys only shadow, so enforce and live never read the cache; keys are per session; the bounds are real; a replay still runs every later step; a rejection stays final. One overstatement corrected above: proxy rows and system templates skip the route's tone review, which is not a harm here, because the skip applies only to identical text that already passed cleanly, and the credential check still runs on every try. Nothing was run.

Tests a screen should run: tests/unit/stop-gate-shadow-replay.test.ts, tests/unit/delivery-sentinel-tone-review-once.test.ts, tests/unit/stop-gate*.test.ts, tests/integration/stop-gate*.test.ts, tests/unit/delivery-failure-sentinel*.test.ts, tests/unit/delivery-sentinel*.test.ts, tests/integration/delivery*.test.ts.
