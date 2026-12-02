---
title: Preview an exact feedback group with live starts disabled
slug: feedback-executor-exact-group-preview
author: Echo
approved: true
approved-by: Echo after review of the bounded read-only design and independent findings
parent-principle: Structure beats Willpower
eli16-overview: docs/specs/feedback-executor-exact-group-preview.eli16.md
review-convergence: "2026-12-02T21:34:56.317Z"
review-iterations: 3
review-completed-at: "2026-12-02T21:34:56.317Z"
review-report: "docs/specs/reports/feedback-executor-exact-group-preview-convergence.md"
related-work-review-sha256: 94cc604119e7d4db0027147a187ac1ef16598d9a4045351de6e0e2bd5ca1de21
cross-model-review: "codex-cli:gpt-6.2-astra"
---

# Preview an Exact Feedback Group

## Problem and scope

A feedback group combines reports of the same problem. Feedback Reports needs to inspect one intended group while the daily start cap is zero. The current practice tick checks the cap before it records its next candidate, so it cannot answer the question. The December 2 Feedback Reports handoff `2f388ed4-28a3-4066-b64a-0b2a414e5220` authorizes this read-only stage. The exact live selector, one-use authorization and restore findings remain in the full selector design and Thursday's packet. This endpoint does not choose a live target or create authority.

## Related work

```related-work-json
{
  "observedAt": "2026-12-02T21:30:46Z",
  "paths": [
    "src/feedback-factory/execute/FeedbackExecutorService.ts",
    "src/server/routes.ts",
    "src/server/CapabilityIndex.ts"
  ],
  "keywords": [
    "feedback executor",
    "exact group preview"
  ],
  "semanticScope": "Read-only canonical preview of an exact candidate at zero starts",
  "mergedLookbackHours": 48,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "Read 29 native projects; no separate feedback/fixer title. The active Feedback Reports conversation explicitly owns the preview.",
      "locator": "evidence:feedback-readiness-20261203",
      "matchCount": 1,
      "matches": [
        {
          "ref": "Feedback Reports topic 18330",
          "decision": "extend",
          "reason": "Deliver the independently useful read-only stage."
        }
      ]
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "Claim-check exact group preview and feedback executor headings, plus operative design and both local selector and identity drafts.",
      "locator": "repo:docs/specs/feedback-triage-and-execution.md",
      "matchCount": 3,
      "matches": [
        {
          "ref": "Operated feedback design",
          "decision": "reuse",
          "reason": "Keep its exact existing eligibility and canonical read authority."
        },
        {
          "ref": "Full selector design",
          "decision": "set-aside",
          "reason": "The live scope, durable claim protection and restore decisions stay separate."
        },
        {
          "ref": "Feedback executor review-failed recovery",
          "decision": "reuse",
          "reason": "Its parking rule remains part of regular candidate selection."
        }
      ]
    },
    "open-prs": {
      "coverage": "partial",
      "evidence": "Claim-check listed route-file overlaps. Read the feedback-specific diffs and verified their modified endpoint areas.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 3,
      "matches": [
        {
          "ref": "#4192",
          "decision": "set-aside",
          "reason": "Changes error-report health route and diagnostic text, not the executor preview."
        },
        {
          "ref": "#4066",
          "decision": "set-aside",
          "reason": "Changes consumer promotion display, not executor candidate selection."
        },
        {
          "ref": "Other shared routes and capability file matches",
          "decision": "set-aside",
          "reason": "Distinct emergency stop, sessions, notice, dashboard, sign-in and project routes; keep the preview in the executor section."
        }
      ],
      "limit": "Search covered the three implementation files and the semantic keywords, not every active PR."
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "Claim-check covered 48 hours, including executor and route files.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 2,
      "matches": [
        {
          "ref": "#4193",
          "decision": "reuse",
          "reason": "Preserve its actionable approval behavior and add an independent read surface."
        },
        {
          "ref": "#4070",
          "decision": "set-aside",
          "reason": "Preserve existing shipping declaration and verification."
        }
      ]
    },
    "project-registry": {
      "coverage": "partial",
      "evidence": "The compact project map did not expose an exact feedback/fixer title match.",
      "locator": "evidence:feedback-readiness-20261203",
      "matchCount": 0,
      "matches": [],
      "limit": "Label-level search, with the active conversation and readiness packet used to establish ownership."
    }
  }
}
```

The operated feedback design, section 4, already owns queue ranking, worker eligibility, identity availability and the cap. Reuse its candidate selection. The existing ranked triage queue includes entries the executor cannot claim, and it may be served from cache on a standby machine. It cannot substitute for current executor eligibility. The awaiting identity re-probe design concerns live identity evidence. The waiting full selector design adds persistence and live authority decisions. The preview will carry neither. No release may present this stage as authorization or proof that a worker was selected.

## Read behavior

Add authenticated `GET /feedback-factory/execute/preview?initiativeId=<exact-id>` alongside executor status. Accept one nonempty identifier in the same bounded format as the existing stop/release endpoints. Treat duplicate, structured and malformed parameters as invalid. Use trusted full-agent owner/developer access with the existing master Bearer comparator (the same mechanism used by project inventory). Device, dashboard-scoped, document/public and other scoped credentials do not acquire feedback preview access through delegation. Check full-agent access before forwarding and on the peer. This is a subset of the existing canonical triage audience. The endpoint returns no titles, report content, repo credentials, approver names or other candidates' identifiers. The requested item is eligible only if it appears in the existing candidate computation. Present both an one-based eligible position, counted after existing execution eligibility filtering, and whether it is first under today's ordinary ranking. Ineligible or unknown items use the same response, with no identifier-specific reason disclosure. Both echo the requested identifier with position null and first false.

On the canonical owner, existing dark, disabled and no-source-checkout cases return 503, except the daily cap itself is not a preview gate. A standby can forward without its own checkout. Return the requested ID, eligible position or null, and whether it is first among eligible groups. Include effective max starts per day and practice-mode state as configuration observations, and the reason and time of the last observed executor availability if one exists. Only the fixed public executor availability codes or an unknown fallback can leave the route, on local and proxied response paths alike. A fixed-code projection discards diagnostic free text instead of forwarding it. These fields report recent evidence and a selection snapshot. They do not claim to preflight current GitHub readiness or promise execution. A zero cap does not prevent calculating the snapshot.

Reuse the executor's existing `candidates()` read path exactly, so the preview and ordinary ranking use the same eligibility logic. Only an explicit preview request triggers the scan. It does not write last practice state, read remote GitHub, reconcile pull requests, open a worker or reserve a start. Capture the drain's current authority binding, which includes the machine and lease epoch, on every preview read. On the direct canonical path compare that binding before and after the candidate scan and confirm the lease still belongs to this machine. A non-owner forwards at most once to the captured owner over the existing full-agent authenticated read transport. Include the captured owner and epoch and the exact validated target in the delegated request. A request with that delegation can only be served by the matching canonical lease; it cannot forward again. Compare the captured binding and requested ID against the reply, and recheck the local authority binding after awaiting it. Decode and return only allowlisted response fields. Caller authorization is enforced at the original mount before the peer's scoped read. Refuse when the authority binding or peer response is missing, changes, or cannot be validated, including same-machine epoch rollover. Use no cache read or write for this route. Existing status and queue caching behavior stays as it was.

## Decision points touched

- Input and caller validation — invariant; basis: enumerable-domain; evidence: the existing feedback API identity and exact identifier format define which read is valid.
- Selection snapshot — invariant; basis: external-constraint; evidence: preview must reflect the existing ranked candidate method and cannot change its advisory meaning or launch policy.
- Fresh proxy result — invariant; basis: external-constraint; evidence: only the current canonical owner's result can answer the requested ID, and a lost owner yields explicit unavailability.

## Multi-machine posture

The full-agent authenticated counterpart serves the read on the current canonical owner or forwards the exact validated preview to it. Results are never persisted or served from a stale cache. The route inherits the trust and transport of the existing owner read and further requires the full-agent credential at both hops. No new state follows a move.

## Open questions

*(none)*

## Maturation plan

- **ladder:** feedbackFactory.execute
- **test-agent-live:** Feedback Reports runs the targeted service, API and lifecycle tests with a seeded queue. Evaluate the feature at the next authorized focused window.
- **dev-agent-live:** At the December 3, 2026 9:00 AM Pacific readiness review, use the preview against the selected Documents group if the candidate has passed verification and a development agent is running it. Verify the start count and observed eligible rank.
- **fleet:** The read-only capability may ship after ordinary shared verification and two independent graduation reads through the existing executor ladder. That ladder owns recurring readiness review. No default start or policy change accompanies it.
- **graduation criterion:** Existing candidate ranking and read authorization are independently reproduced, the exact target survives the remote-owner hop, unavailable owners never produce stale responses, and no change appears in the attempt ledger or worker port.
- **dark-window:** No separate activation flag or product setting. The route is available automatically whenever the existing authenticated executor context is present and follows its deployment ladder. Feedback Reports reviews evidence at the December 3 readiness checkpoint. If absent, record the next test window before considering release.

## Verification and rollback

- Unit: exact eligible target among higher-ranked peers, absent and held groups, zero live cap and no identity observation, unchanged attempts or spawn counters, and unknown availability text that is reduced to the public unknown code.
- Integration: authenticated caller, malformed and repeated IDs, canonical versus owner-proxied results, split ownership views, one-hop refusal, same-machine epoch change and owner outage. Cover trusted credential versus scoped direct/forwarded requests, and dark, disabled and missing-source owners versus a qualified owner observed from a standby without a checkout. Prime the old cache and show the preview ignores it.
- Lifecycle: exercise the production feedback executor construction with the zero cap and an eligible seeded group, make two preview calls through the mounted route, confirm correct rank, and compare the attempt ledger, last practice observation, GitHub adapter and spawn port before and after.
- Add one capability label and one agent-awareness entry so agents can discover the preview. Roll back by removing the read route and labels. There is no data or configuration migration.
