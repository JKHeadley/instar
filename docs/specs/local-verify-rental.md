---
title: "A second verification while the Studio checks main"
slug: local-verify-rental
author: echo
tier: 2
parent-principle: "Verify the State, Not Its Symbol"
parent-spec: docs/specs/local-verify-ordered-peers.md
eli16-overview: docs/specs/local-verify-rental.eli16.md
review-convergence: "2026-12-22T07:19:11Z"
review-iterations: 1
approved: true
approved-by: "Echo Chief of Staff (session echo-chief-of-staff), 2026-12-21 23:23:43 PT"
related-work-review-sha256: 031ae0e7d67efa0b6c68295e03a343758d2a808572ca1d624298d92cb520fcbb
---

# A second verification while the Studio checks main

## Problem statement

During the day ending at 14:13 Pacific on December 21, only one Studio main check finished on a current head with no successor queued. That opportunity lasted 10 minutes and 46 seconds. A helper that waits for the Studio's local execution slot would inherit that limit. The M5 can test the first change while the Mini and a rented Linux guest test the predicted successor. The Studio can keep checking main at its existing priority.

## Proposed design

### Scheduling

An explicit version 2 activation names the M5, the separate Mini, one predecessor, the lease, policy, verifier, window and opening allowance. The existing permission must agree with the activation. Opening a second time needs another unspent allowance and a fresh Mini booking. Version 1 retains its single local opening. The older local helper retains its own main receipt requirement.

The M5 and Mini each expose one execution slot and distinct signing identities. The Mini advertises only its booking generation, expiry and digest. A busy worker, a screen, a spent generation or an unavailable booking prevents a new rental. The first change may still run on its ordinary worker. The Mini must never take an ordinary change just because a second slot has become visible.

The Studio orders the two changes and predicts the child's tree using both revisions and the observed main. Before requesting the child it persists the reservation and arms the send. It rechecks both peer identities, current capacity, lease, queue order, main health and permissions. A local check of main consumes no remote capacity. A real failure, a health hold or an invalidated plan still prevents credit. The opening budget is 65 minutes from the first dispatch.

### One assignment

The Mini reads its private controller path and file list from the booking. It spends the generation in an immediate SQLite transaction before requesting the guest key. A crash before key pinning leaves the claim spent. A newer file cannot displace an outstanding reservation. A request for the original attempt follows the existing peer replay path. A distinct attempt must obtain a new booking.

The controller receives the exact assignment, predicted train and partitions. Linux receives the public sources and a fresh signing key generated on the guest. The Studio owns the provider allocation and its deletion timers. No provider key or Studio SSH key moves to the Mini. The controller binds the allocation to the assignment and never repeats a create operation. Preserve the deployment record when the controller stops. If its copied binding is missing, read the authoritative decision. If no binding was ever made, require the separately stored booking and independent cleanup observation before making a terminal decision that prevents any later bind.

Both portions use the same tree and dependency lock. The worker joins their reports against the complete inventory and requires an unambiguous partition. Status and settlement reads may be retried. Each signed fetch has a 60 second budget and recovery waits 30 seconds after a completed poll. Claim ownership suppresses settlement requests during active work. Failed polls keep the claim outstanding. The companion service currently has no alert for sustained failure. Track unresolved claims in the trial review and preserve the independent deletion deadlines. Each signed grant covers one execution. A second execution would conflict with the stored assignment and cannot silently replace a failure. The coordinator retains ordinary verification when a speculative attempt is unusable. The Mini verifies the guest signature, stores the evidence and applies the ordinary run evaluation including build and lint. The Mini signs the aggregate. The Studio checks the outer signature, guest receipt, booking and predicted child. Only the Studio publishes.

### Execution and expiry

The execution deadline is the earlier of the booking end and the remaining lane budget. The runner aborts both portions at that deadline. The command supervisor stops local processes and escalates to a forced stop after its grace period. Lease, grant and allocation checks can disqualify the work earlier. Reject expired evidence during transfer, before finishing the claim and at the live publication check. A durable publication can be reconciled after restart without repeating it. A late packet cannot create a new completion.

The foreground closes the ownership database after both portions settle. A blocked foreground can outlive cooperative cancellation. Before activation, require a separate supervisor to stop a stalled foreground at its execution limit plus cleanup grace and verify exit. Never force the database lock open. The recovery service can reconcile only after ownership is released. Test expiry during execution and transfer, a stalled foreground, and restart during publication before granting credit.

## Settlement and recovery

A clean controller exit with a verified response and stored join closes the spending claim. A lost controller leaves it outstanding. For that case the authenticated Studio statement must match the assignment digest and generation and name the manifest and server. The Studio verifies timer completion, a fresh provider reading showing zero servers and ledger reconciliation. The Mini proxy verifies the response identity and nonce before submitting it. This settles the resource only. It cannot manufacture a test result or authorize another use of that generation.

Credit requires the predecessor's actual landing and a current proof of the prospective tree. The Studio claims publication before appending the journal record. Startup checks both original signatures before accepting a record. If the signed proof append was interrupted, restore just the proof for the unique matching journal entry. A conflict stops publication. After a restart with no matching journal entry, reconcileLocalPublication calls pairs.finish with fallback and interrupted-credit-claim. The old exclusive claim remains spent and cannot append again. The ordinary attempt uses its own identity and can finish the fallback as ordinary-complete. Repeated restarts observe the disposition and do nothing. A failed reconciliation instead fences publication. This reuses the existing single active coordinator and lease boundary. Do not start another coordinator while the old one is alive. Replaying recovery must never publish the answer twice.

### Source eligibility

Use only a public checkout that the guest can fetch without repository credentials. The Studio sends the assignment and public revision identifiers. It never uploads a private checkout or a filtered substitute. In the deployed wrapper worker.py the guest fetches the public main and pull references, verifies main ancestry and each expected head, then reconstructs every predicted prefix. Reject the run unless the resulting tree and lock match. A private revision, inaccessible reference or different merge falls back to ordinary verification.

### Custody of the guest key

The transport uploads five pinned runner files plus a binding and prepare message to an owner-only directory. The detached runner process in worker.mjs creates the signer in memory and writes only the public key. worker.py invokes the repository workload under the distinct instar-tests account with a separate environment. The runner assembles the returned reports, checks identity, assignment and process exit, then signs the packet. The test account never receives the signing key or the private controller directory. Verify these permissions on the rehearsal guest. The tests themselves still produce the raw results. A signature cannot make untrusted tests honest. Limit the trial to the same trusted changes as ordinary CI and inspect the serialized binding and assignment for nonpublic fields before sending.

### Unbound recovery

A crash after the Mini writes its claim but before prepare can leave no Studio binding. The paired Mini sends the stored assignment solely for settlement. The Studio recomputes its request digest and matches generation, booking digest and expiry against its independent booking. Machine Stewardship owns the lifecycle decision and reconciliation. Its unboundZero transition checks the manifest, server, completed deletion timers, dedicated inventory and closed ledger. It writes a terminal decision in the same exclusive decision location used by bind. A late bind cannot succeed after that decision. A missing copy of a durable bound decision instead uses readBinding. Both terminal paths return a nonce-bound signed response naming generation, request digest, manifest digest, decimal server ID and provider-zero reason. Neither supplies a result. Tests cover an interrupted binder, a missing copy, an unmatched observation and two reopens after settlement.

## Decision points touched

The coordinator chooses the first worker using ordinary scheduling. It reserves a successor only with a current version 2 authorization. The separate worker must reject spent generations during advertisement and admission while returning existing attempts before that check. It obtains exclusive ownership and spends the generation before requesting a guest key. The immediate spend transaction on rental.sqlite commits before any external call. A different connection holds BEGIN IMMEDIATE on rental-owner.sqlite. Process death rolls back only that ownership lock once spending is committed. Death before spending cannot launch a guest and consumes no claim. It holds the ownership transaction until the complete join is durable or the foreground closes. Recovery checks ownership both before requesting a statement and when conditionally recording it. A lost process releases ownership without removing the durable claim.

Rebuild the inventory on the predicted tree. The two-server broadcast test needs a private network address and belongs on the Mac only. The integration runner sets LOCAL_VERIFY_REQUIRE_LAN. The test requires two assertions and marks the case title. A missing, skipped, ordinary or duplicate title cannot prove execution. A failed case stays failed. Do not loosen the Linux network policy. Compare the nine files whose names or counts varied in the original Linux trial and retain the two source reports with the joined evidence. File totals alone cannot establish case identity. The initial rehearsal has no credit. Compare every required file against an ordinary report for the same predicted tree, lock and policy, checking the sorted multiset of full case names and outcomes, including repeats, skips and todos. Missing, extra, substituted and changed cases all require reconciliation.

Preserve the raw comparison unchanged. In a separate review record, reconcile only the exact suffix ` (LAN required)` on the broadcast case in `tests/integration/mesh-failover-2server.test.ts`. Require exactly one ordinary occurrence and one guarded occurrence in their respective reports, identical full names apart from that suffix, and two passing outcomes. Independently verify that the booked runner enabled the guard and the test executed both assertions on that predicted tree. An ordinary pass alone can hide an early return. Keep every other discrepancy open until independently resolved.

Permit no unexplained platform differences. A missing reference prevents graduation. The production split verifies signed assignment and file coverage. It does not independently discover every possible case in arbitrary test code. This remains the same trust in test authors and the runner as ordinary verification.

## Multi-machine posture

The Studio alone stores provider credentials and its independent timers. The Mini uses its own paired identity and the signed machine route POST /local-verify/rental/v1. Verify the response against the paired Studio, nonce and exact request. A configured listener accepts one message over a private local socket. Missing configuration denies access. Only a prebooked allocation can be used. A boot must not create an allocation. The runner account, pinned host connection and noninteractive setup rights must exist before installing the isolated test account. Keep private keys and machine-local databases off the guest.

## Verification and rollback

Report booking opportunities, accepted attempts, matched predecessor landings, useful completions, failures, repeat work and charged server time separately. Compare with the M5 alone using observed timings. Stop new openings by withdrawing permission, keep the original records for settling in-flight work, and retain guest deletion timers independently. No installation activates a booking or creates a machine.

## Maturation plan

Screen the private changes on the Mini before preparing a candidate on the landed parent. Require the three ordinary test tiers and a fresh type check of the actual merge. Exercise both crash paths, foreground ownership during slow Mac completion, duplicate delivery and restart after settlement. Before any credit, run the deployed controller on a separately authorized booking, verify the guarded title through the real runner environment, test active inventory observation and confirm removal independently. Keep the feature disabled when these prerequisites are missing.

### Scope and graduation

A grant is valid only when maxElapsedMs is exactly 65 minutes and the outer authorization window is at least that long. Changing this contract requires a versioned grant. The first evaluation is limited to the three named development machines. The existing ordered trial already fixes 65 minutes in its grant format. This is the outer lifetime of a speculative opening. Expiry of the actual booking, authorization, lease or allocation wins sooner. The measured Linux dispatch took 22 minutes 50 seconds and the Mac portion took 13 minutes 34 seconds separately. Neither measurement authorizes a longer lease. One worker slot is the only slot represented by the signed assignment and the single outstanding generation in this trial. A second concurrent guest would need a separate accounting record and resource measurements. Ordinary work remains independent.

This rehearsal uses a dedicated inventory with one allocation at most. An unrelated active server is outside that contract and requires reconciliation before use. Never remove another server to satisfy this check. Finishing the test claim frees no spending allowance. After both success and loss the allocation owner must verify provider zero and reconcile charges before closing the allocation ledger. Keep the deadline jobs active until that happens. A normal success establishes the test result and leaves cleanup tracking separate. Loss additionally requires that independent cleanup evidence before releasing the pending claim.

### Team posture

The existing spending allowance applies. Machine Stewardship records the allocation against the remaining budget before provisioning. The assigned booking agent handles the operational steps within that permission. The coordinator alone publishes a verified result. Reviewers may inspect retained evidence on authorized machines. Share only approved totals and failures with recipients authorized by the owner. Keep credentials, machine configuration and raw reports private. Neither a paired machine nor a test author receives spending authority.

Before any live credit, complete the private test-agent checks and a separately approved development rehearsal. At the first review after the rehearsal, record whether the matched result, cleanup and cost justify a bounded development trial. At the end of that grant, compare credited landings and cost against ordinary runs and explicitly withdraw or renew the trial. If the development trial succeeds, submit deployment evidence and migration tests for review. After approval, distribute the installed capability through ordinary fleet updates. All eligible agents can use it when paired and authorized. Without a booking there is no assignment to execute. Provisioning always requires its own spending permission. No grant renews automatically.

## Open questions

The owner reserves decisions on spending beyond the authorized cap and on broader sharing. No new spending is requested here. The measured Linux trial had a network failure. The split with that file moved still needs a complete signed result on the predicted tree. The cost and benefit of keeping a guest ready remain outside this change. Installation grants no spending authority.

The scoped search of local verification source and verification specifications at 7a932844 for transactional outbox, fencing token and lease reconciliation found no exact terms. Inspection of pairCredit.ts and LocalVerifyService.ts did locate a durable claim and startup reconciliation. Extend those functions and keep one publication queue.

## Related work

```related-work-json
{
  "observedAt": "2026-12-22T00:21:04.811Z",
  "paths": [
    "src/localVerify/orderedDispatch.ts",
    "src/localVerify/rentalEvidence.ts",
    "src/localVerify/LocalVerifyService.ts"
  ],
  "keywords": [
    "ordered verification",
    "split evidence",
    "booking",
    "guest settlement",
    "ephemeral runner lifecycle",
    "orphan reconciliation",
    "speculative merge queues"
  ],
  "mergedLookbackHours": 720,
  "sources": {
    "open-projects": {
      "coverage": "partial",
      "limit": "Scoped to the named verification records and their direct dependencies.",
      "locator": "evidence:rental-credit-20261221/reservation-design.md",
      "evidence": "The reservation design and combined controller 8a06897b split ownership between the coordinator and the existing lifecycle implementation.",
      "matchCount": 2,
      "matches": [
        {
          "ref": "Scaling the Test Line",
          "decision": "extend",
          "reason": "Use independent capacity while main runs."
        },
        {
          "ref": "Machine Stewardship",
          "decision": "reuse",
          "reason": "Use lifecycle.readBinding and unboundZero from its rental-controller-20261221 package."
        }
      ]
    },
    "project-registry": {
      "coverage": "partial",
      "limit": "Scoped to the named verification records and their direct dependencies.",
      "locator": "repo:docs/specs/local-verify-ordered-peers.md",
      "evidence": "The existing ordered worker specification identifies the coordinator.",
      "matchCount": 1,
      "matches": [
        {
          "ref": "Local agent",
          "decision": "reuse",
          "reason": "Use the existing ordered coordinator."
        }
      ]
    },
    "open-specs": {
      "coverage": "partial",
      "limit": "Scoped to the named verification records and their direct dependencies.",
      "locator": "repo:docs/specs/local-verify-pair-credit.md",
      "evidence": "The child needs its actual parent to land.",
      "matchCount": 1,
      "matches": [
        {
          "ref": "local-verify-pair-credit",
          "decision": "reuse",
          "reason": "Preserve exact proof and the sole publisher."
        }
      ]
    },
    "open-prs": {
      "coverage": "partial",
      "limit": "Scoped to the named verification records and their direct dependencies.",
      "locator": "evidence:main-credit-20261221/source-v4.patch",
      "evidence": "Publication 4ad335c6 was confirmed in S385. The prediction merge reproduced c8473dd4 on 7a932844. Final landing remains unconfirmed.",
      "matchCount": 1,
      "matches": [
        {
          "ref": "#4938",
          "decision": "reuse",
          "reason": "Wait for the parent to land before rebasing."
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "limit": "Scoped to the named verification records and their direct dependencies.",
      "locator": "repo:src/localVerify/orderedDispatch.ts",
      "evidence": "63356daffe adds local successor dispatch in orderedDispatch.ts. f57303a65e adds split practice checks in splitEvidence.ts.",
      "matchCount": 2,
      "matches": [
        {
          "ref": "#4932",
          "decision": "extend",
          "reason": "Retain the original local option."
        },
        {
          "ref": "#4719",
          "decision": "reuse",
          "reason": "Apply the existing split inventory checks."
        }
      ]
    }
  }
}
```
