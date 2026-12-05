---
title: "Accept mobile capitalization in conversation change approvals"
slug: profile-mobile-confirmation
author: echo
approved: true
approved-by: "Echo, after reading the three-round convergence report and the CMT-2657 carrier correction on 2026-12-02; Chief of Staff requires the second PR"
parent-principle: "The User Experience Is the Product — Reachability, Responsiveness, and Coherence Are Sacred"
eli16-overview: docs/specs/profile-mobile-confirmation.eli16.md
review-convergence: "2026-12-03T06:37:43.685Z"
review-iterations: 3
review-completed-at: "2026-12-03T06:37:43.685Z"
review-report: "docs/specs/reports/profile-mobile-confirmation-convergence.md"
related-work-review-sha256: 97c47d67647f9cde59b9e452d87cd0e18ce4de58d0a60c5ca44e6757004b4460
cross-model-review: "codex-cli:gpt-6.2-astra"
single-run-completable: true
frontloaded-decisions: 3
cheap-to-change-tags: 0
contested-then-cleared: 0
---

# Mobile conversation change confirmation

## Problem

The live handler for a delivered, reply-anchored conversation change accepts only the byte string `yes`. A phone's ordinary capitalization produces `Yes`, which is treated as an unrelated message even though the same verified owner replied to the exact server question. The existing five-minute lifetime then makes a renewed question easy to miss. This happened repeatedly in topic 153192 on 2026-12-02; Justin described it as an “abysmal failure in violation of the Instar constitution in many ways” in his 19:03 PST message.

## Related work

```related-work-json
{
  "observedAt": "2026-12-03T04:03:59.774Z",
  "paths": [
    "src/core/ProfileProposalRequests.ts",
    "src/core/topicProfileIngress.ts",
    "docs/specs/"
  ],
  "keywords": [
    "profile confirmation",
    "topic profile",
    "one decision card"
  ],
  "semanticScope": "Identified Telegram topic-profile consent and native reply handling",
  "mergedLookbackHours": 336,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects returned 31 items; one-decision-card is the relevant active project",
      "locator": "evidence:local-projects-api-2026-12-02",
      "matchCount": 1,
      "matches": [
        {
          "ref": "one-decision-card",
          "decision": "extend",
          "reason": "Typed Yes path remains the fallback to its planned one-tap card"
        }
      ]
    },
    "open-specs": {
      "coverage": "partial",
      "evidence": "Searched docs/specs by profile/confirmation terms",
      "locator": "repo:docs/specs",
      "matchCount": 2,
      "matches": [
        {
          "ref": "docs/specs/profile-confirmation-clarity.md",
          "decision": "extend",
          "reason": "Preserve receipt and owner binding while changing capitalization and lifetime"
        },
        {
          "ref": "docs/specs/TOPIC-PROFILE-SPEC.md",
          "decision": "extend",
          "reason": "Change identified-proposal lifetime only"
        }
      ],
      "limit": "File search did not establish lifecycle status for every matching spec"
    },
    "open-prs": {
      "coverage": "partial",
      "evidence": "gh pr list --state open --search profile confirmation, 2026-12-02",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 1,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3675",
          "decision": "set-aside",
          "reason": "Truthful reply work is adjacent; this patch changes approval matching and expiry"
        }
      ],
      "limit": "GitHub text search is noisy and may miss differently named related PRs"
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "evidence": "gh pr list --state merged --search profile confirmation, 336-hour window",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 1,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3592",
          "decision": "set-aside",
          "reason": "Sibling-machine awareness is related but does not own this ephemeral proposal"
        }
      ],
      "limit": "Search returned older unrelated results and did not exhaust all recent merges"
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "Inspected .instar/project-registry.json; no profile-confirmation match",
      "locator": "repo:.instar/project-registry.json",
      "matchCount": 0,
      "matches": []
    }
  }
}
```

`profile-confirmation-clarity` introduced the identified question, verified operator, delivered message receipt, one-use write, and a deliberate exact affirmative. This correction keeps those authorities. The existing `TOPIC-PROFILE-SPEC` sets a five-minute default; we extend the user-facing identified proposal lifetime while preserving expiry and the configured switch-now lifetime for legacy recovery controls. Existing profile-confirmation tests and the full HTTP and production-boot fixtures are the verification baseline.

Local related-work inventory on 2026-12-02: current `JKHeadley/main` at `d3504d3f64`; source and tests for `ProfileProposalRequests`, `handleProfileProposalReply`, `topicProfileIngress`, and `owner-framework-confirm-lifecycle`; existing `profile-confirmation-clarity`, `profile-confirm-lifetime`, and `telegram-confirmation-expired` branches. This change extends the identified proposal path rather than creating a second approval authority. The `profile-confirm-lifetime` branch explored prompt lifetime but is not in the current upstream path. The local inventory found no live case-insensitive ingress change.

## Decision points touched

- Exact affirmative and native reply binding — **invariant**; basis: enumerable-domain; evidence: the only affirmative word is `yes` (case-insensitive), and the delivered Telegram message ID identifies one immutable question. Extra words, punctuation, quotation, forwarding, wrong owner, and wrong reply target remain non-consent. Owner eligibility is checked before the question is consumed.
- Thirty-minute identified proposal lifetime — **judgment-candidate**, selected by the Chief of Staff in the 19:50 incident disposition after Justin reported repeated five-minute failures. Deterministic floor: a delivered question must expire and reminders must not extend it. Arbiter: the operator through the Chief of Staff for this product duration. This bound gives six times the failed five-minute window for ordinary phone interruptions; it is not a claimed safety threshold. The question states remaining time in plain language.
- Legacy switch-now and reapply lifetime — **judgment-candidate (unchanged here)**. The existing configured duration stays in force; a change to it requires a separate product decision. This repair changes only identified proposals.
- Expired-reply write authority — **invariant**; basis: irreversible-consequence; evidence: an expired question cannot grant write authority, including through a retained receipt.
- Expired-reply explanation retention — **judgment-candidate**. A receipt tombstone remains for thirty further minutes to explain late replies while bounding in-memory retention. After eviction, the reply is unmatched and routes as ordinary conversation. Requests without a delivered receipt are deleted at expiry. The thirty-minute retention is a product choice, not a safety threshold.
- Receipt-to-proposal binding — **invariant**; basis: enumerable-domain; evidence: one delivered receipt maps to one immutable proposal. The exact native reply target selects it; changed consequence or placement is refused again at commit.
- Multiple pending questions remain independently answerable — **judgment-candidate**. A newer question does not silently supersede an earlier one. This preserves existing behavior, with the receipt binding determining which one a native reply chooses.

## Acceptance

Unit tests cover the affirmative boundary, expiry, tombstone eviction, and an ineligible sender who cannot consume the owner's request. Integration tests cover a capitalized reply through the HTTP proposal and real write surface. E2E boot tests cover Telegram receipt parsing, profile writes, persistence, and forwarded refusals. A composition-root wiring test checks that the live ingress uses the shared approval predicate; the E2E harness does not execute that private callback. The booked Mini focused checks pass; Local Verify and CI run the full suite and build before merge. After merge, a throwaway agent drives the real Telegram adapter ingest with a synthetic owner-authored, reply-anchored `Yes` update and verifies question receipt, saved profile, acknowledgment, and deployed version. That proof excludes a person typing in the Telegram app and is labeled accordingly. This repair reaches Justin's Studio conversation at its next update, no earlier than Friday.

## Multi-machine posture

The question is sent by the current conversation owner, and its receipt is held by that machine's existing ephemeral identified-proposal store. The existing topic placement snapshot and owner check refuse a write if ownership changes while the question waits. A move therefore requires a fresh question on the new owner. The new expiry tombstone is a temporary explanatory record on the old owner; it cannot authorize a write or move with the topic. No new durable or cross-machine state is introduced.

Shared cross-machine proposal authority, epoch fencing, and durable receipts are a separate follow-up <!-- tracked: CMT-2657 --> pull request, ordered by the Chief of Staff on 2026-12-02 after this wording repair. This first pull request extends the lifetime of an existing machine-local receipt into a temporary expiry tombstone. That is a known interim P21 multi-machine-entity gap, not a claim that the approval flow is constitutionally complete. The second pull request is required closure; until then, a move can leave a reply unrecognized on the successor machine. The documented nonissuing-machine `unknown-request` reproduction is in `.instar/reports/2026-12-02-solving-puzzles-delivery-root-cause.md`. This staged sequence is the Chief of Staff's work order, not an operator-ratified permanent machine-local exception.

> **Carrier (frozen excerpt from the commitment registry, 2026-12-02):** <!-- tracked: CMT-2657 -->
> **CMT-2657** — “I will implement shared proposal authority, owner-epoch fencing, durable reply receipts and a two-machine proof in the second pull request after the wording fix merges. I will give the Chief of Staff an hour-by-hour schedule Thursday at 10:00 Pacific.”

## Maturation plan

- **test-agent-live:** After merge, deploy to a disposable agent, drive `TelegramAdapter.processUpdate` with a synthetic verified owner and a reply-anchored capitalized `Yes`, and verify the write, acknowledgment, and deployed version. Label the untested human-app step.
- **dev-agent-live:** The Studio receives the release at its scheduled update no earlier than Friday; verify the installed version and observe the next real confirmation before calling the user-conversation behavior proven.
- **fleet:** Roll out through the normal Instar update path after CI and the disposable proof; record the version and watch failed-confirmation reports. The separate shared-custody fix remains required.
- **graduation criterion:** Focused tests, full Local Verify/CI, disposable adapter-ingest proof, and deployed-version check pass; no claim of full constitutional repair until the second cross-machine PR is proven.
- **dark-window:** Not applicable for this correction to an existing live approval path; the change is gated by CI and deployed through the normal versioned update.
- **ladder:** topicProfiles

## Open questions

None.

## Rollback

Revert the code in a new release. No durable schema changes occur. The add-missing migration leaves an inert `proposalConfirmTtlMs` key in existing configs until a later cleanup; the old binary ignores it. Existing unconsumed requests expire naturally.
