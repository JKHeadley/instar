---
title: "Direct owner model orders for conversations without an operator record"
related-work-review-sha256: a9f633eb7e3095f23bd677e3d762ad00246a9cf728e8aee3a29059476fc377bb
slug: owner-model-order
tier: 2
author: Echo
parent-principle: "Know Your Principal — An Unverified Identity Is a Guess"
eli16-overview: docs/specs/owner-model-order.eli16.md
review-convergence: "2026-12-21T22:33:25Z"
review-iterations: 3
review-completed-at: "2026-12-21T22:33:25Z"
review-report: "docs/specs/reports/owner-model-order-convergence.md"
approved: true
approved-by: "Echo for the private repair after Operations and One Decision Card independently reviewed the implementation and concurred in round three. Publication follows the ordinary verification process."
cross-model-review: "Independent project reviews by Operations and One Decision Card. Model families were not verified."
---
# 🗣️ Direct Owner Model Orders

## Problem statement

A live conversation can have an owner without any message from that owner in the destination. The shared profile API correctly requires a verified operator record. Using that API to enact a direct instruction elsewhere lost the evidence of who gave the instruction. The problem occurred twice. A successful pin also caused a fresh conversation because Claude cross-model resume is unverified.

## Authority and scope

Only an original human message on the receiving Telegram server qualifies. Require an authorized sender matching the configured owner and verified source operator, an exact original message with matching text and sender within the citation window, a known unshared destination in the same chat, the current placement and the existing cross-topic permission. Keep the ordinary token and proposal checks. Never bind an operator or accept a citation from a caller as permission.

Recognize the complete command naming one numbered topic or all sessions, the old version and the desired version. Both must be catalogued Opus or Sonnet models. The command can follow a request to support the same two model versions and an optional instruction to update the command line tool. In this case deliver the earlier instructions independently. A rejected result delivery cannot send the model order to the agent again.

## State and recovery

Limit the action to live matching local Claude conversations in the original snapshot. Claim the Telegram event once under local-state before writing. Snapshot the session generation, profile revision and ownership epochs. Check eligibility again under the topic lock. Only the model can change. A local model, conflicting tier or stale placement keeps its existing protection.

The current conversation stays open after a new pin. The launch reads it normally. Ordinary delayed restarts and boot reconciliation respect the saved intent. Breaker recovery and explicit switch requests keep their authority. An identical pin does not cancel an earlier scheduled switch. Report this separately.

After partial completion, compare saved profiles and issue a new message for any missing changes. Never broaden a replay to another generation. The event receipt contains identifiers and versions only and remains on the receiving machine. An unavailable catalog or ambiguous request follows normal routing.

## Verification

Exercise the grammar, saved model, delayed restart, failure to deliver the acknowledgement, unchanged model, missing binding, changed destination, direct token refusal and repeat event. Test against synthetic conversations. The owner does not need to send a new message merely for verification.

## Related work

```related-work-json
{
  "observedAt": "2026-12-21T22:33:18Z",
  "paths": ["src/core/topicProfileWriteSurface.ts","src/core/TopicProfileOrchestrator.ts","src/commands/server.ts"],
  "keywords": ["model order","topic profile","owner confirmation"],
  "mergedLookbackHours": 48,
  "sources": {
    "open-projects": {"coverage":"partial","limit":"Local work view only","evidence":"Checked the 22 visible projects and the separate catalog assignment.","locator":"evidence:work-projects-20261221","matchCount":1,"matches":[{"ref":"model catalog update","decision":"reuse","reason":"The catalog owner maintains the model list."}]},
    "project-registry": {"coverage":"partial","limit":"Local registry only","evidence":"Checked 35 local entries for related placement work.","locator":"evidence:projects-20261221","matchCount":1,"matches":[{"ref":"Token Pacing","decision":"extend","reason":"Preserve the running conversation during a model pin."}]},
    "open-specs": {"coverage":"partial","limit":"Specs visible on the base","evidence":"Read the owner confirmation and creation provenance contract.","locator":"repo:docs/specs/identity-security-creation-provenance.md","matchCount":1,"matches":[{"ref":"identity-security-creation-provenance","decision":"extend","reason":"Reuse eligibility and live identity checks for an exact direct command."}]},
    "open-prs": {"coverage":"partial","limit":"Current publication handoffs only","evidence":"Read the active publication list and the separate catalog handoff. No matching profile change identified there.","locator":"evidence:publication-list-20261221","matchCount":0,"matches":[]},
    "recently-merged-prs": {"coverage":"partial","limit":"First-parent history for the affected source paths","evidence":"Checked the two days before the delivery base for placement and conversation changes.","locator":"repo:34ed650e","matchCount":1,"matches":[{"ref":"#4901","decision":"set-aside","reason":"Account movement is independent of profile authorization."}]}
  }
}
```
