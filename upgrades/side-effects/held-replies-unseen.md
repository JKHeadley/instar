# Side Effects: Held Replies Unseen

## Summary
Tier 1. A reversible observation fix to the existing Never-Silent monitor: an acknowledged conversation can become visibly unanswered again when its later conversational reply is rejected. The original outbound authority is unchanged. Initial implementation and tests cover roughly 200 added lines across runtime, tests and awareness; final size and verification appear in the PR. Three independent review reads, one built-in constitutional check, no spec-convergence rounds; the signed-out demo user is a live-verification blocker, not an engineering approval request.

## Problem and Evidence
The local log has no entries for bug topic 10000002911. Intake records INT-CORR-justinsacstudio-lan-063-o1 and -065-o1 and delivered message 152764 report two held answers after delivered acknowledgments in topic 150026. Those are incident reports, not proof that the original verdicts were wrong. Code independently demonstrates the missing edge: observeLogged closes the waiting obligation for an agent acknowledgment; outbound rejection did not inform it afterward. The regression fails on origin/main and passes with this repair.

## Principle Check
This touches information flow but adds no authority to block or allow content. It observes a concrete failed-delivery outcome. The existing checker retains all decisions. Reference: docs/signal-vs-authority.md. No wording list decides which acknowledgments count.

## Over-Block
No additional messages are blocked. A normal revise-and-resend within the configured notice grace closes the observation before any notice.

## Under-Block and Correlation
The monitor uses conversation-level correlation, matching its existing delivered-reply contract. It does not certify that an answer resolves every question. A later real delivered agent message closes the record, including an acknowledgment. A new rejected attempt makes it pending again. The fixed notice therefore reports only that an answer in this conversation was held, not that a particular request is unanswered or that automatic retry is happening. An explicit released request is not resurrected. Unsolicited automation and job/script sends are excluded by local session classification and the native sealed notification envelope.

## Level of Abstraction
Delivery observation belongs at the outbound decision boundary, not in a shell exit-code filter or a new stop blocker. The ordinary HTTP route and attested native policy callback feed the existing monitor; no parallel timer or content judge is added.

## Signal versus Authority
The rejection is a structural receipt fact. It never authorizes the original payload, replays it, or swaps engines to evade its decision. Withheld output is never stored. The existing watcher sends one fixed notice after grace. Its prior policy remains responsible for engine problems on newer inbound messages.

## Interactions
Repeated rejection does not restart grace or reset notice coverage. Real delivered logs settle the observation; automation and standby logs do not. Lease send holds remain separate non-incidents. Native destinations map the issues chat into the same offset topic key used by inbound logs. An older rejection cannot suppress diagnosis of newer user input. Existing monitor disablement remains authoritative.

## External Surfaces
One new fixed Telegram notice can appear through the existing Never-Silent producer. No API response schema is removed; an optional timestamp is added to an existing obligation. It contains no candidate text, reason prose, credentials or identities. The notice makes no promise of automatic repair. The sender still receives its original rejection.

## Multi-Machine Posture
This is local operational delivery evidence, like existing Never-Silent obligations and receipts, not agent memory. The holder's native policy records its own observed rejection and maps the attested destination; the ordinary route records its local decision. Coverage requires a local tracked conversation obligation and the existing monitor enabled. This patch adds no replication and does not claim to solve missing-history or fleet-rollout coverage. Echo's default development-agent gate is live, verified with GET /never-silent/incidents. A monitor deliberately off stays off.

## Operator Surface
The only new surface is a complete, plain sentence saying an answer was held and not delivered. It exposes neither raw rule ids nor internal paths. It asks the person for no engineering approval.

## Rollback
Revert the code and awareness file. No migration, credential edit, or automatic replay occurs. The additive timestamp is ignored by older readers and existing obligation retention applies.

## Constitutional Findings and Assessment
The built-in checker reviewed 103 articles without degradation; its parent-principle fit was confirmed. Independent review is in upgrades/reviews/held-replies-unseen-independent.md.

1. Verify the State, Not Its Symbol: accepted. The notice was narrowed to the observable delivery fact; no claim that an acknowledgment or task completion was verified. Conversation-level correlation remains explicit.
2. Close the Loop: assessed against the existing monitor's scope. It measures a real reply delivered after the observation, not semantic completion. This change fixes unseen rejection after an acknowledgment, without inventing a brittle classifier of message meaning.
3. Judgment Within Floors: accepted and corrected. Newer inbound work is not trapped behind an older rejection-only notice path; existing engine diagnosis can proceed. Rejected output is never replayed.
4. A Refusal Stays a Refusal: original negative return paths remain negative; this adds a notice where existing monitoring is enabled and has the conversation. Deliberate disablement and missing local history remain the surrounding monitor's explicit coverage boundary. No claim of universal loss guarantees is made.
5. Live-User-Channel Proof Before Done: requires live harness evidence in addition to unit, HTTP and lifecycle tests. Throwaway deployment passed with no bot roundtrip; that is startup evidence only, not live-channel proof. Live proof is BLOCKED by the dedicated demo user being signed out; see upgrades/reviews/held-replies-unseen-live-proof.md. It must be recorded before completion.

No constitutional file amendment is proposed. The concrete fit is Verify the State, Not Its Symbol, Close the Loop and Structure Over Willpower: observing the missing receipt edge rather than reminding a sender to remember it.

## Class-Closure Declaration
unbounded-self-action: existing Never-Silent notification controller. Control edge: unresolved rejection to one notice; steady-state bound: the first deadline is stable and the status revision/coverage is durable; settling brake: a real reply clears the marker, and repeat ticks send no further notice for the same observation. Enforcement: ratchet tests/e2e/never-silent-alive.test.ts plus tests/unit/self-action-convergence.test.ts for the existing registered controller. No new retry or replay loop.

## Second-Pass Review
Independent reviewer: incident_evidence. Concur with Tier 1 and original authority preservation; live-channel proof remains required before completion. See the review document for the findings and scope limits.

## Evidence
Baseline regression: /tmp/held-replies-red.log, 2 expected failures on origin/main. Fixed unit: 2 passed. Final HTTP integration: 4 passed. Final lifecycle: 9 passed. The direct full run was stopped by the Studio coordinator because concurrent suites starved the host; no full-suite pass is claimed. All further tests are booked through Studio Turns, and full verification belongs to the test line after push. Test-as-self no-roundtrip passed deploy, real startup and crash verification. None of these substitutes for live platform delivery proof.
