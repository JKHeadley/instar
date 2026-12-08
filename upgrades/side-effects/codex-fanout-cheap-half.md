# Side-Effects Review — Codex fan-out, cheap half: no-URL skip and one combined observe-only call

**Version / slug:** `codex-fanout-cheap-half`
**Date:** `2026-12-08`
**Author:** `echo (echo-gap-fixes-go-live)`
**Second-pass reviewer:** `independent static reviewer subagent (one round, owner rule 51194fc0): 2 REAL items (ratchet test) fixed, rest FOLLOW-UP`
**Change class:** `Change class: fix — ladder: not applicable: observe-only cost reduction; nothing that blocks today changes, and combineObserveOnlyReviewers false restores the old transport`

## Summary of the change
CMT-3286, cheap half (Chief aea0adbb). On 7 Dec, 16:26-16:56 PT, the Studio spent 559 Codex calls; 204 came from the response review's three observe-only reviewers (three per Codex turn end), and all 68 url-validity calls judged an empty URL list.
1. `UrlValidityReviewer.resultWithoutCall`: a message with no URL passes without a model call. Every rule in its prompt is about a URL in the message; the prompt already used exactly `extractedUrls ?? extractUrls(message)`, so the skip fires exactly when the prompt would have shown `[]`.
2. While `responseReview.observeOnly` is true, the specialist reviewers that need a call and run the base `review()` share ONE call (`src/core/CombinedObserveReview.ts`). Each reviewer still writes its own prompt (own random boundary) and parses its own section with its own parser and metrics. Default on; `combineObserveOnlyReviewers: false` restores one call each.
3. `CoherenceReviewer.review()` is split into `resultWithoutCall` / `resultFromRaw` / `resultFromError` (same code, same metrics) so the combined path reuses them. `InformationLeakageReviewer`'s primary-user skip moves from a `review()` override into `resultWithoutCall` (same behaviour).

## Decision-point inventory
- url-validity no-URL pass: `invariant` — with no URL there is nothing the reviewer's rules can flag; not a judgment.
- Combined transport: not a decision point; it changes how verdicts are fetched, only while nothing blocks.

## 1. Over-block
None. Nothing new blocks; observe-only always passes (CoherenceGate row 3).

## 2. Under-block
- Under ENFORCEMENT too, url-validity now passes a no-URL message without a call (the shortcut lives in the reviewer). Before, a provider error, timeout or capacity shed on that empty-list call could raise highCritTimeout (url-validity is in the critical floor) and hold the message on an external channel. That hold judged nothing (the prompt showed an empty list), so removing it loses no check; every other critical reviewer still fails closed, and a message with any URL is unchanged. Reviewer finding 3, sorted FOLLOW-UP: no harm of the five kinds.
- A bare domain without a scheme ("deepsignal.xyz") is not extracted, so no-URL now skips. It was never shown to the model before either (the prompt carried only extracted URLs), so nothing is lost.
- A combined answer could be lower quality than three separate ones (one model reading three tasks). It only feeds the observe-only audit log. A missing or malformed section is an abstain, never a pass.

## 3. Level-of-abstraction fit
The skip lives in the reviewer that owns the rule; the transport choice lives in the gate's fan-out step that owns the calls. No new general framework.

## 4. Signal vs authority compliance
No authority added or removed. Under enforcement every reviewer keeps its own call exactly as before.

## 4b. Judgment-point check
No static heuristic at a competing-signals point.

## 5. Interactions
- §D3 conversation scoping: a reviewer handed the recent conversation keeps its own call, so the conversation never shares a prompt with reviewers that were not given it.
- Reviewers that override `review()` (escalation-resolution, gate-reviewer) keep their own call.
- Counterfactual re-review (observe-only soak) still calls `reviewer.review()` individually; unchanged.
- Capacity shed: one failed combined call gives every batched reviewer the same capacity/abstain result; in observe-only the capacity hold does not apply (`!observeOnly`), so no new hold.
- Existing tests that check per-reviewer calls in observe-only set `combineObserveOnlyReviewers: false` (four files). The fail-closed ratchet now drives url-validity with a URL (its no-URL path makes no call) and its known override set drops information-leakage.
- DynamicReviewer (custom reviewers) does not override review(), so it joins the combined call in observe-only unless it was given the conversation.
- Follow-ups (one-round rule; none is one of the five harms), owner echo-gap-fixes-go-live, date Thu 10 Dec 18:00 with the second half: pass rateLimitWaitMs into the combined call; consider a longer timeout for the combined prompt; catch a synchronous throw in resultWithoutCall on the combined path; quote-safe section names.

## 6. External surfaces
No message, route or user-visible text changes. Fewer Codex calls; the combined call carries the same attribution as the single calls (`CoherenceReviewer`, gating true), so routing and failure swap are unchanged.

## 7. Multi-machine posture
machine-local BY DESIGN: per-call transport inside one server's review step; nothing stored or replicated.

## 8. Rollback cost
Set `responseReview.combineObserveOnlyReviewers: false` (no restart semantics beyond config reload), or revert the commit. No data migration.

## Conclusion
Ship as an ordinary member. Expected saving in the 7 Dec window: about 136 of 204 review calls (68 URL calls gone; the remaining two-per-turn become one).

## Evidence pointers
- Findings: .instar/state/handoffs/gap-fixes-go-live/codex-fanout/FINDINGS.md (agent home).
- Tests: tests/unit/combined-observe-review.test.ts (both sides of each boundary).
