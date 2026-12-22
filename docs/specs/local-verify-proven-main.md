---
title: "Reusing a proven main check after a release or restart"
slug: local-verify-proven-main
author: echo
tier: 2
parent-principle: "Verify the State, Not Its Symbol"
parent-spec: docs/specs/local-verify-squash-main-credit.md
eli16-overview: docs/specs/local-verify-proven-main.eli16.md
review-convergence: "2026-12-21T22:56:40.641Z"
review-iterations: 4
approved: true
approved-by: "Echo after four review rounds, the recorded retry policy decision and independent source review by Operations. Both external reviewers timed out. Approval covers the design only."
review-completed-at: "2026-12-21T22:56:40.641Z"
review-report: "docs/specs/reports/local-verify-proven-main-convergence.md"
related-work-review-sha256: 94719c2d86117d72fb383a9bef622662cdce0f79f155dd1724860d592829050e
cross-model-review: "degraded-all-rounds"
cross-model-review-reason: "Codex CLI and Claude Code timed out in all four rounds."
single-run-completable: true
frontloaded-decisions: 0
cheap-to-change-tags: 0
contested-then-cleared: 0
---

# Reusing a proven main check after a release or restart

## Problem statement

The Studio started 25 checks of main in the 24 hours ending December 21, 2026 at 14:13 Pacific. Twelve started on a newer commit than the one originally queued. Of 15 successful checks examined for missed reuse, 14 ran on release commits. The investigation found saved signed results for all 15 underlying changes. Those records alone cannot tell us how many checks could safely have been avoided.

A release can arrive between polls. GitHub associates the pull request with the commit where it landed, while the coordinator now sees the release. A restart can also leave the coordinator unsure when it last ran a full independent check, how many results it has reused or whether a test needed a second retry. Each question needs its own evidence.

## Proposed design

### Prove the landing and update the live head

Use the existing main verification decision in `LocalVerifyService` at observation, when a queued check switches to a newer head at start, and when an earlier local check finishes. Keep the existing start deadline, queue ownership, mandatory rerun and pinned failure checks. A skipped landing can support one immediately following release. Require a single parent, a valid tree, the certified release digest and the existing check of every changed file. Reject an uncertified release, a second release in place of the parent, or an unavailable parent. Keep the existing separate proof for changes that landed on top of releases. When a release also intervened before landing, independently reproduce the tested merge tree and the prospective landing tree across that earlier certified delta. Check the final release separately. Both proofs must succeed and the landing costs one credit.

Look up the pull request on the actual landing. Verify its source revision and base, the exact tested tree, the retained local run or qualified signed import, all required passing lanes, verifier, policy and Node version. Exclude borrowed and shortened runs. Check the squash audit inputs against the landing. The release must remain the observed and protected head. Recheck the lease holder, epoch, generation, healthy main, absence of a red head, pending parent work and the caller's continued ownership. A required check on the landing or release takes priority. Concurrent observations can share a pending write for the release.

Write health only for the current release. Keep the receipt under the actual landing and its tested tree. Log both identities and the certified delta in the main credit audit. When the parent had already qualified, the existing release path can carry its verdict forward without another charge. A qualifying late independent result can restore a missing baseline at its recorded finish time after the ownership and evidence checks. The coordinator must still prove the intervening landing before crediting a newer release.

### Keep the count across restarts

A baseline is the time of a qualifying independent check. Allow at most five credits before another independent check and require a fresh baseline at 24 hours. Preserve the existing rule that a clean, complete local run of the identical landed tree can itself establish the baseline at its finish time. A signed import consumes a credit. A newly accepted full parent result that establishes a baseline for a child starts the count with that child's credit. Inheriting a release adds no further charge and does not restart the clock.

Store the baseline time and count in `state/local-verify/main-credit-budget.json` under the agent state directory. Include the format version, write time, lease epoch, a digest of repository and runtime identity, and a checksum. The checksum detects damaged data. Only the current coordinator may write. Serialize comparisons and writes with an immediate SQLite transaction on main-credit-budget.lock.sqlite. The lock file remembers prior use so a deleted balance cannot mimic an older installation. Process exit releases the lock. Contention leaves the full check available. Claim the pending file exclusively for a debit, compare the saved state again, recheck ownership and time, flush the file, rename it and flush the directory. Debit at the end of the health write guard. A later failure cannot refund that debit. A new qualifying baseline or explicit invalidation can supersede an interrupted write.

On boot and lease acquisition, restore accounting only when startup reuse is permitted and main is healthy. Reject missing, malformed, pending, future, expired or incompatible state. Only a genuinely absent file permits a first debit from a separately established live balance. Do not reduce a recovered count to match an older receipt or move the baseline forward on replay. A saved balance grants no verdict on a commit. Recheck the landing evidence before restoring a credited head. Retain the following release head, tree and delta with its landing receipt. Verify the live release, its single parent and the parent’s original proof again on restart. Keep recovered capacity separate from the active local baseline until the new proof passes. An invalid receipt leaves the main check queued.

The five-credit ceiling, 24-hour deadline and repeated-file check remain the coordinator’s existing scheduling rules. Each limits automated reuse. The receipt carries one following release because its parent must be a landing with a pull request. A longer sequence needs a separate proof for each edge. Missing retry history permits a signed success because it proves that attempt, while an actual repeat forces independent verification. Incomplete history cannot establish a clean origin or grant a retry to a worker.

### Use incomplete retry history conservatively

The December 21 decision dd95fb8b revises the parent specification for partial retry history and coordinator changes. A successful signed change or complete late parent may include a retry when earlier history is unknown. Any recorded repeat still refuses. A complete independent parent can establish the original clock even if its child's release proof fails. That grants no credit to the child. A lease change may preserve age and count without preserving authority to publish. Ordinary review and activation still apply.

Recover known file retries from the last 24 hours even if the full history cannot be restored. A recorded repeat still blocks reuse, invalidates the baseline and signals the file. Failure to persist retry history also invalidates the balance. Unknown history alone no longer rejects an otherwise qualified signed result or prevents an eligible successful local parent from supporting proof of its child. A local change run with a retry still needs known history. Preserve the stricter rules for establishing an ordinary independent baseline. Missing observations can hide a repeat. Keep retried files visible in the audit and check the rate of repeated failures after rollout.

### Decide whether the Studio may help

The Studio can consider a second ordered check after a successful landing credit or successful startup verification of the receipt. Require the same receipt object held by the coordinator, a matching credited head or its certified release, the same credit count, current runtime and lease, a valid independent anchor or qualifying local result, and both freshness limits. A deliberate rerun voids the linked receipt. A saved file, release alias or recovered count alone cannot open a worker. Preserve queue priority, slot availability, signer checks and the existing limits on ordered work.

## Decision points touched

| Decision | Classification | Basis | Evidence |
| --- | --- | --- | --- |
| Use one certified release after an exact landing | invariant | basis: enumerable-domain | evidence: The parent identifies the pull request. The release digest and changed files establish the only permitted difference. |
| Debit before publishing health | invariant | basis: irreversible-consequence | evidence: A crash between publication and counting could otherwise return a spent credit. |
| Retain the five-credit and 24-hour limits | invariant | basis: external-constraint | evidence: The parent specification records the independent verification schedule in Chief handoff a1dcc381. |
| Reject a recorded repeat even with incomplete history | invariant | basis: enumerable-domain | evidence: A timestamped hit for the same file within the window proves a repeat. Missing history cannot prove a clean run. |
| Require current evidence before using the Studio | invariant | basis: irreversible-consequence | evidence: An old receipt could occupy the only local slot while main needs a mandatory check. |

## Multi-machine posture

The coordinator owns the local balance. Match repository, machine, verifier, policy and Node version. A numbered epoch may stay equal or advance on the same machine. An unnumbered local lease must remain unnumbered. An unreadable fleet lease, foreign holding or regressed epoch cannot supply a balance. The existing trust and startup checks remain responsible for continuity of receipts. The worker protocol, publication authority and machine configuration stay unchanged.

## Verification and rollback

Test exact and mismatched trees, a missing landing, a second release, an uncertified file, changed audit inputs and a protected head that moves during the read. Exercise the same paths at retarget and after a late result. Check red and suspect main, a mandatory check arriving during proof, and transfer of the lease. Test the fifth and sixth credits, the 24-hour boundary, a stale receipt, duplicate writers, interrupted replacement and a failed write. Compare a signed retry, a local retry and a recorded repeat with incomplete history. Confirm that only verified, fresh receipts can open the Studio.

For rollback, drain outstanding checks and restore compatible prior verifier builds. Preserve the accounting files and audit records. Earlier versions cannot maintain the new count. Require a fresh independent check before relying on reuse again after a rollback.

## Maturation plan

- **test-agent-live:** Exercise the budget and service fixtures, the protected main route and a production initialization lifecycle across restart and lease change.
- **dev-agent-live:** Compare the recorded release parent, signed attempt, tested tree, protected head and final count for the first eligible release. Join every verdict to its timed head read, durable debit, health update and helper decision. Match refusals to queued work or a full start. Escalate an unmatched verdict at the next review and require an independent check before resuming reuse.
- **fleet:** Use the normal verifier upgrade path. Check each coordinator independently after the version change.
- **graduation criterion:** Require zero credits without evidence, duplicate debits for one verdict, refunded spends or displaced mandatory checks. Compare full starts and elapsed time for matched cases and report the sample size.
- **dark-window:** Inspect the first week of records. If no eligible release or restart occurred, record the missing sample. At the end of day 14, close the evaluation as inconclusive if either sample is absent. Do not expand the rollout on missing data.
- **ladder:** localVerify.mainAgeDurable

## Open questions

*(none)*

## Related work

```related-work-json
{
  "observedAt": "2026-12-21T22:35:44Z",
  "paths": ["src/localVerify/LocalVerifyService.ts", "src/localVerify/mainCreditBudget.ts", "docs/specs/local-verify-squash-main-credit.md"],
  "keywords": ["main verification", "certified release", "retry history", "independent baseline"],
  "mergedLookbackHours": 720,
  "sources": {
    "open-projects": {
      "coverage": "partial",
      "limit": "Only the available scaling handoff and its main-start audit were inspected.",
      "locator": "evidence:main-credit-20261221/fifteen.md",
      "evidence": "The investigation distinguishes fifteen completed checks from the original queue decisions.",
      "matchCount": 1,
      "matches": [{"ref": "Scaling the Test Line", "decision": "extend", "reason": "Use the observed release and restart cases to test reuse."}]
    },
    "project-registry": {
      "coverage": "partial",
      "limit": "The available registry evidence is the prior ordered-worker specification.",
      "locator": "repo:docs/specs/local-verify-ordered-peers.md",
      "evidence": "The ordered-worker specification records the local registry lookup for this coordinator.",
      "matchCount": 1,
      "matches": [{"ref": "Local agent", "decision": "reuse", "reason": "Keep the serving coordinator responsible for its own balance."}]
    },
    "open-specs": {
      "coverage": "partial",
      "limit": "Scoped to the available main and ordered verification specifications.",
      "locator": "repo:docs/specs/local-verify-squash-main-credit.md",
      "evidence": "The existing specification defines exact evidence, the independent schedule and restart receipts.",
      "matchCount": 1,
      "matches": [{"ref": "local-verify-squash-main-credit", "decision": "extend", "reason": "Recover accounting separately and prove a missed release parent."}]
    },
    "open-prs": {
      "coverage": "partial",
      "limit": "The handoff contains the issued worker code. Live pull request status was outside this inspection.",
      "locator": "repo:src/localVerify/LocalVerifyService.ts",
      "evidence": "The Studio opening check is part of the supplied local worker implementation.",
      "matchCount": 1,
      "matches": [{"ref": "#4932", "decision": "extend", "reason": "Permit a proven current credit at the existing Studio admission check."}]
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "limit": "Scoped to the recorded history of the three main verification rules.",
      "locator": "evidence:main-credit-20261221/history-34ed650e",
      "evidence": "Service history at 34ed650e identifies c73101eba5, 4dc0b2f029 and f7fe89c695 as the relevant changes.",
      "matchCount": 3,
      "matches": [
        {"ref": "#4435", "decision": "reuse", "reason": "Keep the exact association and independent verification schedule."},
        {"ref": "#4615", "decision": "extend", "reason": "Carry the release proof through retarget and distinguish a recorded repeat from missing history."},
        {"ref": "#4563", "decision": "extend", "reason": "Allow a completed independent parent to supply accounting while a later release proves its own landing."}
      ]
    }
  }
}
```
