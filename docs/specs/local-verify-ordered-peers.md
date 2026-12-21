---
title: "Checking changes in order on two machines"
slug: local-verify-ordered-peers
author: echo
parent-principle: "Verify the State, Not Its Symbol"
eli16-overview: docs/specs/local-verify-ordered-peers.eli16.md
review-convergence: "2026-12-21T17:20:32.868Z"
review-iterations: 3
approved: true
approved-by: "Echo, after reviewing all three rounds and accepting the external review timeouts for a disabled private draft. Deployment and activation remain separate."
review-completed-at: "2026-12-21T17:20:32.868Z"
review-report: "docs/specs/reports/local-verify-ordered-peers-convergence.md"
related-work-review-sha256: f29f9d8b489c3b4f6fe3d5b2500a12cfd3a29177dd603aae579e65efc905686c
cross-model-review: "degraded-all-rounds"
cross-model-review-reason: "Both command-line reviewers timed out in every round. The internal and standards reviews completed."
single-run-completable: true
frontloaded-decisions: 5
cheap-to-change-tags: 0
contested-then-cleared: 0
---
# 🚆 Ordered Verification Across Two Machines

The first deployment uses the coordinator's own suite slot alongside one trusted remote worker. It ships disabled. The remote worker takes the first three changes in order and the coordinator tests the fourth on the predicted result of those three. The two-remote variant remains a test fixture.

## The single opening

At startup the coordinator reads a private activation file under state/local-verify/ordered-credit. A matching permission must bind both machines, the generation, lease, verifier and policy. The grant covers one opening lasting at most 65 minutes from the first dispatch. An independent green check of current main must precede it. Only an intact holder snapshot can establish a free suite slot. A live or uncertain earlier attempt keeps its claim. A restart never refunds an opening.

The local supervisor authenticates the full result outside the worker. It separately records exit after reaping, checking the process group and confirming slot release. Preserve the request, result, signatures and journal on restart. Revocation or expiry retires speculative credit. It never frees a slot by itself.

Main checks queue normally. The latest pending main runs first when the local worker exits. No landing is scheduled to wait for main. At 19 minutes 22 seconds per landing, three changes can share one check at minute 65. The first waits 45 minutes 38 seconds and the third waits 6 minutes 54 seconds for that check to start. At minute 50 the first two can share one check and the third may need another. Measure actual delays, blocked landings, polling, idle time, fallback, helper occupancy and credit. Compare landings inside 65 minutes with the modelled 2.69 solo landings at a 20 percent failure rate. Count later landings separately.

## How work moves

The coordinator takes the normal front change on the fast peer. Once accepted, it can reserve one helper on the coordinator or, in fixtures, another authenticated peer for the change after three consecutive eligible heads in production. The queue must have the full requested depth. A planned repair, different priority, stale lease, unavailable slot, drain, different verifier or policy, or uncertain identity stops speculative admission. A changed prediction cannot skip the intervening change. Existing accepted work keeps its owner.

The reservation pins the original main, ordered change numbers and heads, every synthetic commit and tree, permission generation, lease, worker identities and attempts. Persist the helper before transport. Each worker reconstructs the tree it tests from the pinned inputs. The helper fetches every head. The fast machine takes the next ordinary predecessor only after its preceding attempt exits and the actual landing is proven. Each advance belongs to the same reservation. A signed terminal result and positive exit are required for reuse. Silence and a vacant slot alone prove neither.

## When a result counts

A helper result stays provisional until the actual first-parent chain back to the original main proves every exact head landed in order with its expected tree. Check each full signed result against its dispatch. Require the live preview of the remaining unchanged head to match both parents and the tested tree. Recheck eligibility, ownership, permission and normal landing checks. A release cannot bridge a different tree.

If the leader catches the helper, the helper retains ownership. The fast machine can do work independently eligible under ordinary rules. When none is eligible count the idle interval. Retire a speculative claim durably before takeover, reject late credit, and keep the helper slot occupied until confirmed exit. A failure or displacement invalidates the dependent result. An ordinary failure stands. One fresh solo check on current main handles a speculative failure, even when invalidation coincides. Preserve both receipts. Classify matching failed file sets, different sets, a clean repeat, changed inputs and unknown evidence separately. File names alone cannot establish identical assertions.

## Measurement and deployment

Use the coordinator clock from dispatch through the latest observed authenticated terminal result and exit, including retries and polling. Record each landing separately. Do not compare timestamps across machines. Neither the single-machine cutoff nor its opening budget applies here. Production limits are fixed at one opening and three predecessors. Production activation requires independent review, coordinated installation, matching live fingerprints, explicit separate limits and a matching grant after activation review. Never erase reservations to restart a budget.

At one failure in five, fixed batches model 2.48 landings per hour alone and 1.81 with a dedicated Studio. Rolling estimates of 2.83 at 50 minutes and 3.11 at 35 minutes assume a free Studio, deep queue and low overhead. The two equally fast workers model 3.92 with solo repeats. These are scenarios. No live measurement supports a promised rate.

## Single-slot deployment

The remote worker has one unnumbered slot. Neither endpoint requests a second slot. On entry and between attempts the worker must affirm suite vacancy from a valid holder snapshot, report no active attempt, and report no busy or draining state. While a predecessor runs, the reported attempt and change must match its accepted reservation. Verify its signed result and confirm exit before advancing. A missing vacancy field on an older worker prevents the experiment. Ordinary work retains its normal admission rules.

Operations judges identity, trust and the decision to activate. The coordinator enforces the exact grant and one-opening limit. Only the local coordinator writes the journal. Disable permission to stop new admissions, preserve the spent reservation and reconcile all active attempts before coordinated rollback. Never copy this machine-bound state between peers.

## Recovery and decision boundaries

The coordinator must have no due local work, unresolved older pair, competing grant or unverified main at entry. Reserve atomically before spawning. Both authenticated documents bind the same supervisor identity and generation, machine, slot, attempt, lease, request digest, full suite, tested heads and trees, build, policy, result and times. The exit proof binds the result digest and includes the reaped group identity. Unknown worker status, missing exit or an unreadable holder snapshot keeps the slot fenced even after restart. A damaged journal stops dispatch and signals Operations. Preserve all records for reconciliation. Neither a vacant process list nor a clock reading proves exit.

A missing permission at restart retires an armed claim once. A restored file cannot revive it. The recorded limits permit recovery when activation is removed, with no authority for further speculation. Time uncertainty precludes credit. At the deadline retire the claim even when the worker has yet to answer. Every displacement, failed prediction, revocation or expiry creates the same durable fallback for the exact head. Start that one solo obligation after confirmed exit and fresh eligibility. Ordinary infrastructure retries still apply. Keep the obligation until an ordinary terminal result or proven obsolescence. Record changed inputs separately.

Preserve mandatory main requests and the oldest uncovered time across coalescing and restart. Unknown independence permits neither bypass nor idle credit. Shorter predictive prefixes and two remote machines are confined to private testing.

| Decision | Owner | Basis |
| --- | --- | --- |
| One opening, three predecessors and a 65 minute ceiling | Operations and Chief of Staff | The first opening is a single authorized experiment. It expires without renewal. |
| One linked ordinary fallback | Operations | No matched speculative failures justified treating a prediction as a definitive failure. |
| Missing ownership, signature, exact tree or positive exit | Coordinator | These are required proofs for credit and slot reuse. No discretionary override is available. |

## Maturation and rollback

The change starts disabled. Private test agents must pass the single-slot lifecycle, restart, signature and negative admission cases before development deployment. The development machines require full verification, an independently reviewed matching installation and an explicit grant. Review the opening within one day of its end. Report actual coverage lag, throughput against the 2.69 baseline, invalidations and every wait. Any wrong credit, duplicate attempt or premature slot release stops promotion. Even if all safety checks pass and the opening beats the baseline, the Chief must decide whether to authorize additional observations. Review every authorized observation on the same schedule. No automatic expansion to the fleet is authorized. A broader deployment needs repeatable gains across comparable windows, zero safety violations and an independent review of each new trust boundary.

### Review schedule and scope

The Chief of Staff selected the local coordinator as the helper in a7e205ca and authorized a single opening conditionally in f780107e. Operations recorded the boundaries in 011538b2 and the written trial review of December 21. Machine choice, depth, budget and deadline are external constraints for this trial. Activation is an Operations judgment within those limits. At elapsed time greater than or equal to 3,900,000 milliseconds since first dispatch, including polling, outstanding speculation expires.

As a proposed review schedule, within seven days of installation, even with zero openings, Scaling and Operations review eligibility refusals, main coverage, the queue and the solo baseline. If there is no usable opening, record zero observations and retire the unused opportunity at its expiry. Revisit the model weekly while an authorized evaluation is active. At 30 days after installation choose retirement or a separately approved next stage. A default-on proposal for eligible installations requires repeatable gains in at least three comparable authorized observations, complete receipts, no incorrect credits or duplicate launches, and no premature slot reuse. It must preserve the identity, proof and recovery checks, pass development and fleet review and define new limits. This schedule grants no additional opening.

## Recovering a publication

A claimed result has two possible histories. Before the coordinator appends the exact verified record, an interrupted claim goes to one ordinary check. After the append, the coordinator reconciles the recorded success once, even if permission has disappeared. It never calls publication again. Authenticate the supervisor evidence before reading the journal and compare the full recorded result with its signed digest. A damaged or contradictory record keeps the fence. Restore key lookup before recovery and attach the transport after boot.

## Decision points touched

| Decision | Classification | Basis or arbiter | Evidence or floor |
| --- | --- | --- | --- |
| Authorize an opening | judgment-candidate | Operations evaluates eligibility within the owner's team permissions | The Chief's approval and matching deployments are necessary. |
| Fix the trial scope | invariant | basis: external-constraint | evidence: Operations 011538b2 and Chief f780107e permit a single 65 minute opening at depth three with a local helper. |
| Consume a success once | invariant | basis: irreversible-consequence | evidence: Reusing a receipt after the head or tree changes would publish untested files. |
| Retire a failed prediction | invariant | basis: external-constraint | evidence: Operations 333bf89c requires one ordinary verification after exit and permits normal retries within it. |
| Review expansion | judgment-candidate | The owner and Operations assess the measured history and unresolved risks | The experiment cannot renew itself. |

## Multi-machine posture

One coordinator holds the journal. The remote machine signs its own results. Keep both machines on matching builds. Restrict access to the existing authenticated team roles. Only the designated installation owner can provision a grant under the approved team policy. A machine without a peer keeps its ordinary verification path.

machine-local-justification: hardware-bound-resource

## Maturation plan

- **test-agent-live:** Require every private lifecycle and recovery check to pass with isolated agents and real HTTP routes.
- **dev-agent-live:** Require matching deployments and independent review before one granted opening. Observe all exits and at least three landings inside the trial to beat the modelled baseline. A positive result licenses review alone.
- **fleet:** After independent approval, the slot and evidence safeguards apply by default on eligible installations. Every grant still needs explicit authority. Experimental dispatch stays disabled elsewhere.
- **graduation criterion:** Review measured landings against comparable solo intervals in the existing weekly history. Chart sample size, idle time, failures and main delay alongside throughput. Zero duplicate starts, wrong credits or premature releases are mandatory. Three observations are a suggested minimum for a broader evaluation.
- **dark-window:** Review at seven days with zero traffic, then weekly through a decision at 30 days. Record retirement or a separately approved stage.
- **ladder:** localVerify.peerSlots

## Open questions

None.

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
      "limit": "Only visible work projects. Snapshot taken during the paired feature review. No later activity inferred.",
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
      "limit": "Other installations are outside scope. Snapshot taken during the paired feature review. No later activity inferred.",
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
      "limit": "First 2048 bytes of top-level Markdown only. Snapshot taken during the paired feature review. No later activity inferred.",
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
      "limit": "Claim check covers listed paths and returned file lists only. Snapshot taken during the paired feature review. No later activity inferred.",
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
      "limit": "Claim check covers listed paths and returned file lists only. Snapshot taken during the paired feature review. No later activity inferred.",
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
  },
  "semanticScope": "The paired and rolling features share admission, durable attempts, recovery, and the normal landing checks. These are the earlier claim checks on the same paths. The later base includes the release and guard repairs."
}
```
