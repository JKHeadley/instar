---
title: "Three paired checks on one verifier"
slug: local-verify-pair-credit
author: echo
parent-principle: "Verify the State, Not Its Symbol"
eli16-overview: docs/specs/local-verify-pair-credit.eli16.md
review-convergence: "2026-12-21T14:40:55.580Z"
review-iterations: 5
approved: true
approved-by: "Echo, after reading the five-round design report and accepting the external review timeouts, for private implementation only. Installation and activation require separate review."
review-completed-at: "2026-12-21T14:40:55.580Z"
review-report: "docs/specs/reports/local-verify-pair-credit-convergence.md"
related-work-review-sha256: 8a61cac27b2a61f8b80182a3be1201264d7cd0d58e72c4cba711b2a0d8a06580
cross-model-review: "degraded-all-rounds"
cross-model-review-reason: "Both the external and independent same-family readers timed out in all five rounds. The internal reviewers and standards inspector completed their reads."
single-run-completable: true
frontloaded-decisions: 7
cheap-to-change-tags: 0
contested-then-cleared: 0
---

# Three paired checks on one verifier

## Problem statement

The existing two-slot worker can run a second change against a prediction of the first landing. It has no durable three-opening limit. A retry can re-enter prediction on another parent, a prepared child can outlive an admission pause, and the normal release bridge permits a tree that differs from the tested tree. Measure the first three real openings without relaxing any credit check. This change ships off. No practice run or new credit importer.

## Related work

```related-work-json
{
  "observedAt": "2026-12-21T14:30:14Z",
  "paths": [
    "src/localVerify/LocalVerifyService.ts",
    "src/localVerify/trainDispatch.ts",
    "src/localVerify/peerSlots.ts",
    "src/localVerify/localVerifyWiring.ts",
    "src/localVerify/peer.ts",
    "src/server/localVerifyWiring.ts"
  ],
  "keywords": [
    "paired verification",
    "train dispatch",
    "stacked start",
    "two-slot",
    "stacked tree",
    "second slot",
    "parallel pr"
  ],
  "mergedLookbackHours": 48,
  "sources": {
    "open-projects": {
      "coverage": "partial",
      "limit": "Only visible work projects.",
      "locator": "evidence:pair-credit-r2-projects",
      "evidence": "Checked 22 project titles and goals.",
      "matchCount": 1,
      "matches": [
        {
          "ref": "Verification throughput",
          "decision": "extend",
          "reason": "Measure credited pairs in the existing queue."
        }
      ]
    },
    "project-registry": {
      "coverage": "partial",
      "limit": "Other installations are outside scope.",
      "locator": "evidence:pair-credit-r2-registry",
      "evidence": "One local registry entry checked.",
      "matchCount": 1,
      "matches": [
        {
          "ref": "Local agent",
          "decision": "reuse",
          "reason": "Use its existing verifier."
        }
      ]
    },
    "open-specs": {
      "coverage": "partial",
      "limit": "First 2048 bytes of top-level Markdown only.",
      "locator": "repo:docs/specs",
      "evidence": "Checked 3151 document headers on b9199c53 and reviewed verifier titles.",
      "matchCount": 6,
      "matches": [
        {
          "ref": "local-verify-stacked-start and overview",
          "decision": "extend",
          "reason": "Retain dependent admission and add a trial limit."
        },
        {
          "ref": "local-verify-stacked-tree-handoff",
          "decision": "extend",
          "reason": "Preserve exact proof until landing."
        },
        {
          "ref": "local-verify-stale-preview-proof",
          "decision": "set-aside",
          "reason": "Require the live preview during the trial."
        },
        {
          "ref": "local-verify-peer-works-through-restart",
          "decision": "reuse",
          "reason": "Keep durable attempt recovery."
        },
        {
          "ref": "account-placement-exclusions and keychain-per-agent-master-key overviews",
          "decision": "set-aside",
          "reason": "Account selection and key storage are unrelated."
        },
        {
          "ref": "feature-maturation-ladder and feature-maturation-recurring-evaluation",
          "decision": "reuse",
          "reason": "Use the existing recurring model review and peer-slot tracking."
        }
      ]
    },
    "open-prs": {
      "coverage": "partial",
      "limit": "Claim check covers listed paths and returned file lists only.",
      "locator": "evidence:pair-credit-r2-claim",
      "evidence": "Seven open path overlaps.",
      "matchCount": 7,
      "matches": [
        {
          "ref": "#4909",
          "decision": "set-aside",
          "reason": "Respect independent failed-head admission on rebase."
        },
        {
          "ref": "#4907",
          "decision": "set-aside",
          "reason": "Keep disk checks."
        },
        {
          "ref": "#4442",
          "decision": "set-aside",
          "reason": "Commit warnings are separate."
        },
        {
          "ref": "#4379",
          "decision": "set-aside",
          "reason": "Preserve cleanup freshness."
        },
        {
          "ref": "#4142",
          "decision": "set-aside",
          "reason": "Keep offer timing rules."
        },
        {
          "ref": "#4007",
          "decision": "set-aside",
          "reason": "Main cadence remains separate."
        },
        {
          "ref": "#3893",
          "decision": "set-aside",
          "reason": "Keep fragment admission."
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "limit": "Claim check covers listed paths and returned file lists only.",
      "locator": "evidence:pair-credit-r2-claim",
      "evidence": "Four merged path overlaps.",
      "matchCount": 4,
      "matches": [
        {
          "ref": "#4906",
          "decision": "reuse",
          "reason": "Keep overlap records after refreshing base."
        },
        {
          "ref": "#4890",
          "decision": "reuse",
          "reason": "Retain release reasons."
        },
        {
          "ref": "#4874",
          "decision": "reuse",
          "reason": "Keep attempt history."
        },
        {
          "ref": "#4863",
          "decision": "reuse",
          "reason": "Respect confirmation capacity."
        }
      ]
    }
  }
}
```

At b9199c53, LocalVerifyService.planFollowingEntry already predicts two independent heads. The dispatcher persists each request before its own send. peerSlots requires a fresh slot view. The peer repeats the merge, pins its request and signs its result. stackFinish keeps only a green child provisional. stackMergedProof rechecks both trees under the merge hold. Keep those paths. Existing stacked starts, the release bridge outside this trial, ordinary peer placement, main verification, the test selector, retries and the merge watcher retain their contracts.

## Proposed design

1. Opt in on one coordinator and one nominated peer only. Bind an explicit activation identifier, coordinator identity, worker identity, lease epoch, verifier and policy to the activation. Both machines must have the reviewed install and matching two-slot configuration. Require ordinary preferred-peer reservation. Keep unrestricted prediction off. Before activation require documented delegation to Operations through existing installation configuration authority. The trial review is recorded in evidence:pair-credit-authorization. It cannot grant wider authority. Scope the permission and append-only journal to the coordinator's private agent state. Expose only a blocked reason through existing authenticated operator visibility. Keep request proofs private to that owner and use existing signed team access for any shared report. No new sharing grant. The bound cannot be renewed by a server restart, resume, lost reply or lease movement.
2. At an ordinary opening, choose the normal first entry. It may run alone in all cases. Mark it eligible to lead a pair only when both slots were empty and healthy, the coordinator held the lease, no drain or hold applied, and the head was a fresh ordinary change. No repair, rerun or unsettled fallback may open a pair. The first request still uses the ordinary queue marker, persisted before its send. The simultaneous empty-slot observation and original permission generation belong to the admission call and are deliberately volatile. A restart loses this evidence. A later vacancy reading cannot recreate the original opening, even after the first attempt reconciles. Keep the first job ordinary.
3. Before prediction and at final dispatch require a readable active permission and unchanged generation, no unresolved opening or stop, and remaining budget. After acceptance, consider only the next waiting change in the existing queue order. Do not skip a waiting repair, fronted change, change waiting for capacity, rerun or ineligible head to find a later candidate. Refuse any repeated attempt or exact head still owing a single run. An ordinary first change that later acquires repair priority loses its pairing opportunity. Keep the existing independence, prediction and worker safety checks. At the second send re-read both eligible heads and labels, protected main and peer slots, then recheck the same accepted parent attempt, free second slot, lease, activation, order, holds, drains, health and fit. Refusal leaves the first running ordinarily.
4. Operations judges which announced faults have already cost a run. The repair signal records each waiting repair in durable state before fronting. It immediately pauses new second sends. Remove each entry only on observed ordinary acceptance or explicit withdrawal. A later announcement cannot be cleared by an older resume. There is no authoritative repair field. A merge-throughput label participates in ordinary priority. Recompute order if a label changes. A label by itself cannot identify or clear a repair. The eligible rate is unknown. Within this activation a repair pause or unreadable permission excludes all new second changes, including already planned, explicit stacked, local and ordinary parallel paths. No accepted attempt is interrupted. A prepared unsent child goes back to ordinary admission. First starts, including fronted repairs, and ordinary main checks remain possible.
5. Immediately before reserving the child, consume one of three durable entries on the coordinator. Record the ordered heads, original main, predicted trees, lease, version, policy, worker, slots, both attempt IDs, request digests and reservation time. Persist the ordinary remote marker with the same pins before sending. Never send on a failed write. A spent reservation is final even on refusal, timeout, crash or failed verification. Never replace a missed result. A fourth child cannot start. A reservation alone grants no credit. Use exclusive, synced reservation records. A crash before the send marker consumes the reservation and cannot redispatch the child. Bind the send marker to the reservation durably before transport. Stop on torn or contradictory evidence. Use the existing signed attempt protocol.
6. Reconcile both remote markers separately after restart or a lost reply. Do not resend an uncertain request or start an overlapping replacement. Keep the reservation through uncertainty. Before returning a disputed entry for ordinary work, require a terminal result or confirmed cancellation and positive vacancy for its exact slot. An unavailable worker or unreadable evidence keeps the affected entry visibly unsettled. Restored, unsent or refused trial children cannot run as a second attempt locally or on another peer. A new lease cannot use old evidence for a promotion. Override abandonment on silence, unknown status and timeout for these attempts. Preserve their pins before cancellation. The existing cancellation client ignores the reply and the worker reports whether a run existed even on a failed tombstone write. Require an authenticated exact terminal or affirmative durable cancellation covering delayed arrivals for the entire request lifetime, plus exact slot vacancy. If positive cancellation cannot be established, remain blocked. Neither a vacant snapshot nor a boolean suffices. Poll only at normal bounded reconciliation cadence and coalesce repeated blocked reasons.
7. An authenticated ordinary failure of the parent remains a failure. Retire its exact dependent, waiting for confirmed exit. A child failure on a predicted base cannot identify the guilty change. Preserve the failure and timing in the audit, discard the speculation and run that child singly through ordinary admission after rechecking independence. A true ordinary failure stands. Never convert a speculative failure into a pass or a charge against a different tree. Keep an independent durable record for each exact head until its ordinary fallback settles or that head becomes obsolete. Queue eviction, retry exhaustion, replacement, a restart or a held result from another stack cannot discharge it. Reconcile replacement against the live head and show blocked debt even when it is outside the queue. Require actual terminal ordinary evidence on the same head to settle a rerun. The restriction ends when the debt settles. Previously accepted ordinary results retain the ordinary duplicate and failed-head checks. A spent opportunity alone creates no permanent exclusion on a parent whose ordinary attempt settled.
8. Even a passing child remains provisional. Recheck signed full-suite evidence, both exact heads and attempts, complete lanes, policy, verifier, current key, parent landing at live main, parent tree, exact child preview with both parents and exact tested tree under the merge hold. Recheck the lease and main after the reads. No release bridge or unequal preview for these pairs. Missing landing, moved head, expired proof or differing tree voids the child credit and initiates the existing bounded single fallback for an eligible child. Persist both original signed records and compare their attempt IDs, request digests and identities with the reservation at promotion under the hold. Never substitute a later identical tree from another attempt, a stale preview computation, a cached success or a handoff missing trial identity. Preserve those pins through the final merge check or require an ordinary run. Never infer a landing from a green record.
9. Keep one pair active at a time. Report every opening in durable order, including refusals, failures, fallback, discards and both landing outcomes. Compare first worker start to later worker finish with 34 minutes 32 seconds. Report elapsed through landing separately. Missing evidence remains unknown. The historical serial sum was 2,072.462 seconds across different builds. The decision uses the stricter whole-second bound of 2,072 seconds. The observer has no credit authority. Block new pairs until execution, credit dispositions, applicable fallback, timings and exclusive holds settle for the opening. The first landing remains mandatory for dependent credit. A delayed report of the second landing alone cannot block a new pair after all proof and merge holds clear. Record the eventual landing or lack of it independently. Missing or conflicting readings keep new pairs paused while the ordinary reconciliation loop can recover authoritative evidence. Resume only on complete reconciled evidence with no outstanding blockers. Timeout never clears a pause. Stop durably on unsafe evidence, conclusively unrecoverable final timing or measured elapsed time at least 2,072,000 milliseconds without rounding. Scaling reports the stop through Operations. A pause release cannot clear a stop. The third reservation exhausts this authorization. At that point review actual landings, discarded minutes and fallback cost against serial throughput. A review cannot grant a fourth opening. A separate owner decision and reviewed activation would be needed to continue.

## Outcome history

Extend the existing verification throughput review with a private chronological table for each review window and a cumulative row for this activation. The monitoring owner compares the serial baseline with worker span, real landings per elapsed hour including gaps, retries, fallback minutes, invalidations, known repair delays and unresolved observations. Carry incomplete rows across reviews and show unknowns as gaps. The comparison continues during fallback and at the next review after settlement to expose regressions. Reuse the existing peer-slot ladder tracking, signed evidence and review cadence. No separate notification channel or additional status writer.

## Examples

With a first start at minute zero and second at minute one, the second finishes at minute seventeen and stays provisional. The first passes at eighteen and lands at nineteen. The exact live preview and both signed attempts still match at twenty, before the release changes main. Both can count. If instead the second finishes at twenty-two after a release changed the preview tree at twenty-one, discard its provisional result and give it an ordinary turn. A fast discarded run proves no saving.

## Decision points touched

| Decision | Classification | Basis | Evidence |
|---|---|---|---|
| Identify a known fault and withdraw a repair | judgment-candidate | Operations weighs the failure receipt and current queue | The label alone cannot identify the cause. |
| Prevent competing second starts during a repair pause | invariant | basis: external-constraint | evidence: The front-of-queue repair order in evidence:pair-credit-priority covers every new dispatch path. One bypass would occupy the reserved slot. |
| Admit ordinary heads with observed initial vacancy | invariant | basis: external-constraint | evidence: The peer review in evidence:pair-credit-priority and ordinaryTrainEntry in trainDispatch.ts require fresh ordinary work. A later status cannot establish the opening conditions. |
| Spend three openings at most and stop at the serial cutoff | invariant | basis: external-constraint | evidence: The trial decision and its correction in evidence:pair-credit-authorization grant three reservations and require a strict improvement over 34 minutes 32 seconds. A fourth opening needs fresh authority. |
| Bind each send and each proof to the reserved attempts | invariant | basis: irreversible-consequence | evidence: Duplicate sends occupy both slots and a substituted proof can land untested code. |
| Require positive exit before fallback and keep the failed prediction single | invariant | basis: external-constraint | evidence: The recovery in evidence:pair-credit-fallback gives the same head an ordinary turn. A second speculative run would bypass this and obscure a real failure. |
| Decide a later deployment | judgment-candidate | Recurring model review weighs observed costs and eligibility within delegated scope | No projection establishes a useful rate. |

## Multi-machine posture

On one machine all existing local verification and ordinary credit remain available. This measurement specifically tests peer dispatch, lost replies and physical slot behavior. Local substitution cannot supply that evidence. The existing coordinator is the sole writer of the trial budget for its nominated peer. The worker and coordinator already exchange signed attempts and results. The measurement report joins those records. No other machine can create or consume this activation after a lease move. The local evidence identifies physical slots on the designated pair and must not become a fresh grant on another host.

machine-local-justification: hardware-bound-resource

## Maturation plan

- **test-agent-live:** Exercise isolated coordinator and worker agents through production routes before release. Require the successful path and every negative control to pass through installed wiring, including lost replies and invalid predictions.
- **dev-agent-live:** After coordinated installation and activation review, use only ordinary eligible changes on the designated two-slot worker. Require exact binding on every credited result, zero displaced repairs and zero duplicate dispatches. Stop automatically on a failed safety or timing criterion.
- **fleet:** After both stages, advancement review and any required scope grant, ship the protective checks on by default for every eligible installation. Peer slot capacity still defaults to one. Only an explicit grant can spend a second slot. A fleet upgrade cannot copy or create a grant.
- **graduation criterion:** Review every opening, including rejected predictions, missing measurements and costs of ordinary recovery. Require no unresolved evidence or safety violations for advancement. The existing recurring model review decides advancement within authorized scope. It weighs observed net landed changes per hour, elapsed time versus the serial baseline, invalidations and lost time. A discarded child contributes zero paired credit. The count of perfect pairs alone cannot decide deployment.
- **dark-window:** Review at the third opening or seven days after installation, whichever comes first. Send the evidence to the existing recurring review even with zero traffic. The owner controls any wider grant separately. If there are too few openings, report the observed count and causes. The deadline schedules review and cannot renew or enlarge the trial.
- **ladder:** localVerify.peerSlots

## Acceptance and rollback

Offline controls must exercise both sides of the three-opening bound, duplicate attempts and heads, malformed evidence, restart at each send boundary, lost replies, first failure before and after child completion, a failed child followed by ordinary red, differing and equal trees, pause during prediction and final reads, precedence of repairs, no concurrent bypass and no partial green. Include a crash between reservation and send marker, a delayed send after cancellation, failed tombstone persistence, a vacant slot with unknown status, equal trees from different attempts, late cache handoff, fallback after eviction, two overlapping repairs, a pause on the final send, an eligible labelled second change, a fronted repair, a repair during prediction or after first acceptance, loss of the original vacancy proof, independent landing-report delay without a hold, stale ordinary evidence for another head, key rotation, the early and late examples, elapsed times just below and exactly at cutoff, and missing or reversed timings. Exercise the actual coordinator and worker integration and start from production wiring with the feature off and on. Operations reviews the change and coordinated install before activation. To stop, disable new second sends, let accepted work settle and retain the reservations. Restore serial placement before removing trial configuration or reverting. Never roll back an in-flight attempt by removing its files.

## Open questions

*(none)*
