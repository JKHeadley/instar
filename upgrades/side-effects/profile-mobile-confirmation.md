# Side-Effects Review — Mobile conversation change approval correction

**Version / slug:** `profile-mobile-confirmation`
**Date:** 2026-12-02
**Author:** Echo
**Second-pass reviewer:** fresh_confirmation_review
**Change class:** `Change class: correction — corrects: Solving Puzzles topic 153192 repeated capitalized Yes rejection and five-minute expiry on 2026-12-02 — surface: reply-anchored conversation change question and late-reply explanation`

## Summary of the change

The existing profile proposal path accepts a case-insensitive single-word Yes, gives identified proposals thirty minutes, states remaining time and the effect of declining, retains an expired delivered receipt briefly for an honest reply, and checks owner eligibility before consuming the request. The shared predicate is wired at production Telegram ingress. The changed files are the proposal store, Telegram ingress, reply handler, config default/migration, and unit/integration/E2E checks. The one-tap card is separate; this remains its typed fallback.

## Decision-point inventory

- `ProfileProposalRequests.reply` — modify — recognizes exact Yes independent of capitalization, retains reply-to receipt binding, expiry, and owner eligibility.
- `server.ts` Telegram ingress — modify — uses the same approval predicate as the proposal store rather than a second lowercase-only test.
- `topicProfileIngress` and config default — modify — give identified proposals a distinct thirty-minute lifetime, preserving the configured legacy switch-now lifetime.
- Receipt cleanup — modify — preserves an expired delivered receipt for thirty additional minutes solely to explain a late reply; it cannot authorize a write.

## 1. Over-block

`Yes, please` and a bare `Yes` sent without a native reply still do not authorize a write. Those are intentional limits of the explicit, identified approval protocol; the user can request a new question. A reply more than sixty minutes after issue may lose deterministic expiry recognition and become ordinary conversation. This is a disclosed limitation, not a claimed pass.

## 2. Under-block

A verified owner can approve a still-valid delivered question with any capitalization of `yes`; a forwarded, wrong-owner, wrong-target, expired, or already-consumed response cannot. Two pending questions remain independently answerable, each by its own receipt. Cross-machine custody is not repaired here: on a successor machine, a valid reply may still appear unknown. That is the required second PR.

## 3. Level-of-abstraction fit

The exact-word predicate is a transport consent grammar for a single state-changing command, not a free-text judgment about the user's broader intent. The proposal store remains the sole write authority: it combines the grammar with the delivered receipt, sender eligibility, expiry, immutable patch, and commit-time checks. No parallel approval authority is added.

## 4. Signal vs authority compliance

**Reference:** [Signal vs Authority](../../docs/signal-vs-authority.md)

- [x] No new brittle judgment blocker. This changes a hard-invariant approval protocol whose accepted forms are enumerable.

The regex alone cannot approve a change; it is one input to the existing stateful authority. Wrong owner and expired request fail before consumption. The protocol's refusal of extra words is a deliberate exact-confirmation requirement, not a classifier pretending to infer conversational meaning.

## 4b. Judgment-point check

No competing-signals judgment point is replaced with a static heuristic. Thirty-minute validity and tombstone retention are product choices recorded as judgment candidates in the spec, with an explicit user-visible deadline and bounded memory. The no-write-after-expiry and one-receipt/one-proposal rules are hard invariants.

## 5. Interaction with existing infrastructure

Production ingress previously had a second lowercase-only test before the proposal store, shadowing the proposed case-insensitive rule. It now calls the shared predicate. Reply idempotency remains keyed by inbound message; retaining results alongside receipts avoids redelivery changing a prior outcome. Reminder sends reuse the original deadline, so no retry extends consent. The new config field is add-missing migration and leaves legacy confirmation duration intact.

## 6. External surfaces

Telegram's question text now explains Yes, declining, and remaining time. An expired reply receives a truthful explanation while the receipt remains. No new API route, external integration, secret, durable database, or status route is added. The action is phone-completable as a native Telegram reply. The future one-tap card is a separate project; One Decision Card reviewed the fallback wording.

## 6b. Operator-surface quality

No dashboard page or approval form is changed — not applicable. The Telegram prompt is a message, reviewed for plain language and phone use, but no new visual form is introduced.

## 6c. Delight the user

No screen layout, markup, style, image, or font changes — not applicable. The Telegram question is clearer and states the effect of a Yes and how long it remains usable; its mobile wording was reviewed by One Decision Card. Screenshots: no visual screen change; this is message text and backend routing.

## 7. Multi-machine posture

**Interim gap, not a compliant final posture.** The existing proposal and delivered receipt remain machine-local, and this patch keeps an expired receipt longer in that same memory. On topic transfer, a successor machine can fail to recognize a pending question. The Chief of Staff ordered shared proposal authority, epoch fencing, and durable receipts as the second PR; this first PR must not be represented as closing the constitutional incident. The current owner's Telegram send is the only user-facing voice. No durable state or URL is added, and no `/status`, `/health`, `/capabilities`, or `/channels` result changes.

## 8. Rollback cost

Revert and ship a patch. The add-missing config field can remain inert under the old binary; no schema or user state needs deletion. Existing proposals expire. Users would again face the capitalization and short-window regression until the rollback is replaced.

## Conclusion

The initial review found and led to fixes for a second lowercase gate, premature receipt deletion, and eligibility being checked after consumption. Focused tests on the booked Mini passed: 53 unit, 36 integration, 11 E2E. A fresh reviewer found no remaining material defect in this narrow path. Full Local Verify/CI and the post-merge disposable Telegram ingest proof remain gates. The machine-local custody gap is explicitly open for the second PR.

## Second-pass review

**Reviewer:** fresh_confirmation_review
**Independent read of the artifact:** concur

The reviewer concurred with the change class, signal-versus-authority analysis, over/under-block findings, cross-machine gap, rollback, and proof gates. The reviewer corrected one factual wording claim: the new question is clearer, but not shorter. That correction is incorporated.

## Evidence pointers

- Spec: `docs/specs/profile-mobile-confirmation.md`
- Convergence report: `docs/specs/reports/profile-mobile-confirmation-convergence.md`
- Test tree: `bb2b76d53150f23fec8090e5c7cb98a6728b24a0` on Studio and Mini; wording/spec changes after that tree need a new exact-tree check before upload.
- Incident postmortem: `.instar/reports/2026-12-02-solving-puzzles-constitutional-postmortem.md` in the agent home.

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable. This corrects TypeScript confirmation behavior and message copy, with focused tests of the behavior.
