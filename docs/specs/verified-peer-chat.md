---
title: "Ordinary Threadline messages to verified paired agents"
related-work-review-sha256: 77dcb6831328f36fb44414bbf4c26f6479ca53b436df925770327630dd03ebb4
slug: verified-peer-chat
tier: 2
author: Echo
parent-principle: "Know Your Principal — An Unverified Identity Is a Guess"
eli16-overview: docs/specs/verified-peer-chat.eli16.md
review-convergence: "2026-12-22T01:33:34Z"
review-iterations: 7
review-completed-at: "2026-12-22T01:33:34Z"
review-report: "docs/specs/reports/verified-peer-chat-convergence.md"
approved: true
approved-by: "Echo for the private repair following repeated rounds of source review by One Decision Card. Publication follows the ordinary verification process."
cross-model-review: "Independent agent review. The reviewer model family was not verified."
---
# 💬 Verified Peer Chat

## Problem statement

A first message and an ordinary reply both reached the general approval path. The existing standing path required a separate choice, an explicit existing thread and a restricted set of options that excluded the inbound reply identifier.

## Authority and scope

The shared operation gate recognizes only the two Threadline send names and normal message fields. A full fingerprint, an unambiguous nickname or an unambiguous local profile resolves to a recipient. A curated nickname takes precedence, followed by a unique fingerprint across local directory entries and profiles with that name. For ordinary chat the generated tool hook adds the approved fingerprint to a name using the existing address syntax. The relay refuses a qualified name when the current contact no longer matches. Names that depend on an unreadable directory require the ordinary approval path. The check across requests depends on the host applying the hook’s updated input.

The server accepts an active local pairing with matching key and verification evidence. A verified or higher contact with a matching fingerprint and message permission also qualifies with a previous inbound message, an authenticated thread owner or a matching local directory entry. The relay first-contact flag is unnecessary. The local directory alone cannot establish trust. A fresh profile alone cannot qualify. A pending, failed, inherited or paused pairing cannot qualify through the relay contact rule. This does not confer authority to share credentials or use the explicit standing path. A thread belonging to a different peer blocks the request. The durable owner remains available even if the transcript has gone.

Ordinary chat with a matching peer proceeds without a new approval. Own-session refusal and revival restrictions come first. Other operations keep the established decision path. Explicit standing requests retain their own checks. The relay checks the pairing again on receipt and applies current restrictions. It preserves the local address, checks the recipient against the verified fingerprint before delivery and forwards the fingerprint with a forwarded request. It continues through the existing reply, content and delivery rules. Each sending agent needs this update.

## State and recovery

This change creates no cached approvals and no new pairing state. Each request reads the current identity records. First contact and formal pairing keep their own checks. Reverting changes future decisions only. A request that encounters a blocked action, a different thread owner or unreadable trust history cannot use the verified peer exception.

## Verification

Exercise both tool names, first contact after pairing, subsequent replies, a conflicting thread owner, a duplicate name, missing verification, blocked writes and an ordinary scoped session. Observe the owner approval store and delivery boundary separately.

## Related work

```related-work-json
{
  "observedAt": "2026-12-22T00:53:31Z",
  "paths": [
    "src/server/routes.ts",
    "src/threadline/StandingPeerSend.ts"
  ],
  "keywords": [
    "threadline",
    "paired send",
    "owner approval"
  ],
  "mergedLookbackHours": 48,
  "sources": {
    "open-projects": {
      "coverage": "partial",
      "limit": "Locally visible projects",
      "evidence": "No Threadline entry appeared in the active project list.",
      "locator": "evidence:projects-20261221",
      "matchCount": 0,
      "matches": []
    },
    "project-registry": {
      "coverage": "partial",
      "limit": "Local project registry",
      "evidence": "No separate Threadline project appeared in the registry.",
      "locator": "evidence:project-registry-20261221",
      "matchCount": 0,
      "matches": []
    },
    "open-specs": {
      "coverage": "partial",
      "limit": "Matching specifications at the delivery base",
      "evidence": "Read the verified send policy and checked the earlier standing send design.",
      "locator": "repo:docs/specs/threadline-paired-send-hotfix.md",
      "matchCount": 1,
      "matches": [
        {
          "ref": "#4196",
          "decision": "extend",
          "reason": "Reuse the current local identity checks for ordinary replies."
        }
      ]
    },
    "open-prs": {
      "coverage": "partial",
      "limit": "Threadline titles and named changes",
      "evidence": "Compared the local coordination and direct consent branches and the closed own-session changes.",
      "locator": "evidence:threadline-search-20261221",
      "matchCount": 1,
      "matches": [
        {
          "ref": "#4433 and #4443",
          "decision": "set-aside",
          "reason": "Own-session refusal is already present. Neither change admits verified peer chat."
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "limit": "Two days of affected source history at the delivery base",
      "evidence": "Checked changes to the shared routes and standing policy. No replacement ordinary chat path was present.",
      "locator": "repo:34ed650e",
      "matchCount": 0,
      "matches": []
    }
  }
}
```
