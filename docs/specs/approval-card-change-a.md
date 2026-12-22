---
title: "Match private approval cards to dashboard requests"
slug: approval-card-change-a
parent: trust-journey
author: Echo
tier: 2
parent-principle: "Agent Proposes, Operator Approves"
eli16-overview: docs/specs/approval-card-change-a.eli16.md
review-convergence: "2026-12-22T05:48:31.967Z"
review-iterations: 4
review-completed-at: "2026-12-22T05:48:31.967Z"
review-report: "docs/specs/reports/approval-card-change-a-convergence.md"
approved: true
approved-by: "Echo for scoped chat correction after round four and Jobs and Projects review of f93ae9b2."
related-work-review-sha256: d37ec767a27a6e7c4f27c55f91a78f4d23a754906e414456d70b9a3e7ab740db
cross-model-review: "codex-cli:gpt-6.3-astra"
single-run-completable: true
frontloaded-decisions: 1
cheap-to-change-tags: 0
contested-then-cleared: 0
---
Harm. From December 9 through December 21 at 19:37 PT, the Studio recorded 28 requests refused for lack of an approver. The log does not distinguish how many were due to app setup.
Smallest change. Use the existing private chat card during app setup for tool requests with a configured owner chat. Match its reply code to the exact request on the dashboard.
Left out. The approval button is separate. The short iPhone and Mac card with a matching code and one tap to the full input follows installation of Change A.

# Match private approval cards to dashboard requests

## Frontloaded Decisions

Change A of the trust journey decision 5 amendment restores private chat delivery during app setup and keeps typed approval. A button belongs to Change B. No new setting or permission is needed.

## Decision points touched

- invariant (basis: enumerable-domain | evidence: The machine handling approvals chooses the delivery channel once per proposal. During setup a tool request with a configured owner adapter uses the existing private chat path. Without one, refuse a new tool request before storage. Owner-raised proposals retain the device path. An accepted app takes precedence. A bound board policy still requires an accepted device. Keep the existing caps, duplicate handling, expiry and delivery failure behavior.)
- invariant (basis: enumerable-domain | evidence: On repeat, use the current delivery state and the existing duplicate path. When the app takes precedence, only an undelivered chat request may move to the device. During an in-flight send the device carrier applies only until confirmed chat evidence arrives. TrustJourneyStore.withCarrier gives a durable card message ID precedence in every replay order. Delivery is separate from approval authority. An accepted device can review the same request. Neither a late card nor a channel change can reopen a consumed request. The trust journey store tests cover these permutations. Without an applicable chat adapter or current acceptance, a chat reply cannot authorize the action. Preserve the existing acceptance, device and expiry checks.)
- invariant (basis: external-constraint | evidence: Keep the exact summary by default, including storage, the 3,000-character check after escaping and all native listings and approvals, even for chat-originated records. Only verified private chat summaries and their dashboard entries use bounded plain labels. A failed lookup makes no claim about a profile. The card warns that names can be shortened. Replace line breaks, control and direction marks with spaces and bound labels. A name can still imitate instructions. Treat it as data. Use only the separate reply instruction below the warning and the dashboard title code, never a code in a name. Withhold approval on doubt.)
- invariant (basis: external-constraint | evidence: Keep the existing access boundary of GET /trust/requests. Callers already authorized to read the listing could see the tool and recorded input in the old summary. For chat one-action records those details move to exactRequest, rendered as text behind “Show the exact request”. The field is visible to the same API readers even when collapsed. No new reader, log or public route. The existing code is also the request ID suffix. Under serialized proposal creation, newApprovalCode rejects any code in the local store via codeTaken and throws after 64 collisions. Match only within that agent's dashboard. The code alone grants nothing.)
- judgment-candidate (owner decision, matching reply required). The owner decides. Dashboard inspection is guidance, not an enforced precondition. Match the private card to its exact details when names overlap or the label is insufficient. Withhold approval on ambiguity or a stale view. The owner's private account must have current chat acceptance and reply to the matching card with its own code. The full input remains bound by the proposal hash.

## Verification and rollback

Check two messages to one peer against the HTTP listing and native display, crossed replies, collision exhaustion, repeated requests and expanded input. No new background work. Deploy server and console together. For rollback first pause request-producing sessions and scheduled work in the maintenance window. Wait for in-flight sends and pending chat approvals to finish or expire. Verify the authenticated listing has no open chat requests before reverting. If arrivals continue, postpone rollback. Older servers can resend full arguments in chat. Existing records need no conversion.

## Maturation plan

- **test-agent-live:** Exercise setup and paired-device fixtures in the selected tests.
- **dev-agent-live:** Verify the chat code and dashboard entry after installation.
- **fleet:** Use the existing release process after review and tests.
- **graduation criterion:** Match both same-peer requests and preserve native disclosure. The new automated cases await execution.
- **dark-window:** None. This corrects the existing approval path.

## Open questions

None.

## Related work

```related-work-json
{
  "observedAt": "2026-12-22T05:41:38Z",
  "paths": [
    "src/core/trustJourney/AccountPathService.ts",
    "src/core/trustJourney/TrustJourneyRuntime.ts"
  ],
  "keywords": [
    "approval card",
    "trust journey"
  ],
  "mergedLookbackHours": 48,
  "sources": {
    "open-projects": {
      "coverage": "partial",
      "limit": "Local project list",
      "evidence": "One Decision Card covers approval delivery.",
      "locator": "evidence:projects-20261221",
      "matchCount": 1,
      "matches": [
        {
          "ref": "One Decision Card",
          "decision": "extend",
          "reason": "Reuse the private typed card and its existing code."
        }
      ]
    },
    "project-registry": {
      "coverage": "partial",
      "limit": "Registry endpoint returned HTML.",
      "evidence": "No independent match confirmed.",
      "locator": "evidence:project-registry-20261221",
      "matchCount": 0,
      "matches": []
    },
    "open-specs": {
      "coverage": "partial",
      "limit": "Local checkout at the delivery base",
      "evidence": "The parent and delivery correction define the existing receipt path.",
      "locator": "repo:docs/specs/trust-journey.md",
      "matchCount": 2,
      "matches": [
        {
          "ref": "trust-journey",
          "decision": "extend",
          "reason": "Amend the setup and presentation behavior only."
        },
        {
          "ref": "approval-request-delivery",
          "decision": "reuse",
          "reason": "Keep the owner receipt checks and limits."
        }
      ]
    },
    "open-prs": {
      "coverage": "partial",
      "limit": "Local refs and queue review only",
      "evidence": "Turns found no conflict with the waiting changes.",
      "locator": "evidence:ce59ddab",
      "matchCount": 0,
      "matches": []
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "limit": "Local history through 34ed650e",
      "evidence": "No commit in the preceding 48 hours touched either listed service. The wider dashboard, server and receipt history includes #4842 on Telegram session delivery, separate from approval cards.",
      "locator": "repo:34ed650e",
      "matchCount": 0,
      "matches": []
    }
  }
}
```
