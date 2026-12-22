---
title: "A slower final check for a completed peer run"
slug: local-verify-completion-open
author: echo
tier: 2
parent-principle: "Verify the State, Not Its Symbol"
parent-spec: docs/specs/local-verify-peer-result-trust.md
eli16-overview: docs/specs/local-verify-completion-open.eli16.md
review-convergence: "2026-12-21T21:27:41.464Z"
review-iterations: 4
approved: true
approved-by: "Echo Chief of Staff (session echo-chief-of-staff), 2026-12-21 23:28:52 PT"
review-completed-at: "2026-12-21T21:27:41.464Z"
review-report: "docs/specs/reports/local-verify-completion-open-convergence.md"
related-work-review-sha256: 87880d5ec09be511a1cbc8c9a981d65999edc94d4fddd722492272a97e1e6a37
cross-model-review: "degraded-all-rounds"
cross-model-review-reason: "Codex CLI and Claude Code timed out in all four rounds."
single-run-completable: true
frontloaded-decisions: 0
cheap-to-change-tags: 0
contested-then-cleared: 0
---

# A slower final check for a completed peer run

## Problem statement

A peer had finished testing change #4917. The coordinator gave GitHub six seconds to confirm that the pull request was still open. It missed 29 times. The first completion timeout preceded import by 14 minutes and 35 seconds. The time a longer wait could save is unknown.

The earlier review covers the original design. Change #4945 has since raised the deadline to 30 seconds. This revision releases the shared poll after six seconds and allows the last read another 15 seconds beyond the current deadline. Independent review of this revision is pending.

## Proposed design

Keep one owner for each ordinary remote marker in LocalVerifyService.pollPeers. A second tick skips that marker while the original poll is active. A real answer ends the silence interval. For a finished ordinary main-bound pull request, use the same isPrOpen reader with an explicit completion purpose. Its command and the coordinator each have a 45-second limit. GitHub reads took 22 to 38 seconds on the observed slow link. The extra seven seconds are a scheduling allowance with no guarantee of success. Earlier checks retain their existing budgets.

After six seconds of this read the shared poll can continue. The original continuation retains the marker until finally cleanup, including on error. At expiry it records the attempt and phase, returns unknown and permits another ordinary poll. The expired response has no path to import. There is no immediate retry loop. Keep a separate command reservation per pull request in the running service. Acquire it before invoking the adapter. Even a replacement attempt cannot issue another completion command for that number until the command adapter settles. Only the owning promise releases its reservation, on success or error. The production adapter requests SIGKILL for its direct completion child at 45 seconds. The peer-base-timeout event identifies the affected attempt. The production command adapter requires both output and direct child exit to return an answer. If the child exits without an output callback, expiry releases the reservation automatically with an unknown result. If expiry comes first, wait for confirmed exit and discard any output. A failed spawn without a process also releases the reservation. An unconfirmed exit or an injected reader that never settles holds that number for the service lifetime. Other numbers remain independent. No worker vacancy is inferred from a timeout. Subsequent polls use the ordinary scheduler with no inline retries.

Capture the configured peer used for the result request before awaiting it. Compare its machine and URL with current configuration after the state read, including for legacy assignments without a digest. Modern assignments also require the pinned endpoint digest. Read number and state through the existing adapter. A positive response still needs the original queue entry, marker, attempt, slot, configured endpoint, current lease with unchanged holder and epoch, policy, verifier, local pull request revision and observed main revision. Retain existing adoption rules and the signed result checks. A changed observation discards the answer. GitHub's reported pull request base can lag main and is not used as a freshness signal. Preserve the existing closed or merged retirement path and keep unreadable results uncredited. A stopped or restoring service cannot use the answer. The existing check excludes a still-stacked child, a trial and an entry awaiting adoption. Its ordinary parent can use this path.

## Decision points touched

| Decision | Classification | Basis | Evidence |
| --- | --- | --- | --- |
| Release the tick after six seconds | invariant | basis: external-constraint | evidence: preserve the prior upper wait for this phase so other workers progress. |
| Bound the wait and discard expired answers | invariant | basis: irreversible-consequence | evidence: a late reply could be used for a replacement. The 45-second budget is an engineering choice based on the range above. Evaluate it against observed completion latencies and timeouts. |
| Admit one command per number for eligible ordinary completions | invariant | basis: irreversible-consequence | evidence: duplicated commands can exhaust capacity and other assignment kinds have distinct trust rules. |
| Reject a stale assignment or missing evidence | invariant | basis: irreversible-consequence | evidence: misattributing a successful result could authorize untested files. |
| Accept only signed results | invariant | basis: irreversible-consequence | evidence: open state alone proves no test execution. |

## Multi-machine posture

The existing coordinator lease and signed results unify authority. A running timer lives only for the current poll and confers no durable right. Restart reuses the saved assignment and polls again under current ownership. No wire, configuration, replication or user notification surface changes.

## Verification and rollback

Exercise both orders of exit and deadline with a missing output callback, delayed callbacks across repeated polls, a changed endpoint during either read, and both clocks at 38 and 45 seconds, late resolution during a fresh poll, unknown and closed answers, supersession, stopped service, signature refusal and unrelated work. Test the real adapter replacement and the lifecycle cases for stacked starts, planned restart and adoption. Record timeout events separately from observed imports. Compare elapsed time per attempt without counting active testing as delay. Restore matching prior builds after draining outstanding checks to reverse this change.

## Maturation plan

- **test-agent-live:** Require both focused unit files and all three restart and stacked lifecycle files to pass on the candidate.
- **dev-agent-live:** Review the new screen, issued merge types and complete verification before the normal release. Check the completion audit against the import journal for the same attempt.
- **fleet:** Use the existing upgrade path on installations with peer verification. Preserve every existing eligibility and signature requirement.
- **graduation criterion:** Require zero stale imports, duplicate commands and credits without evidence. Compare completion timeouts and elapsed import times on matching attempts. Report sample size and avoid attributing all waiting time to this read.
- **dark-window:** Review the first week of completion records. If there are no applicable attempts, record the empty sample and repeat at the next weekly review without claiming savings.
- **ladder:** not applicable: the existing peer verification path supplies the eligibility rules. This repair introduces no setting.

## Open questions

*(none)*

## Related work

```related-work-json
{
  "observedAt": "2026-12-22T07:09:49Z",
  "paths": [
    "src/localVerify/LocalVerifyService.ts",
    "src/localVerify/serviceSeams.ts",
    "src/localVerify/peer.ts"
  ],
  "keywords": [
    "completion-open",
    "peer result"
  ],
  "mergedLookbackHours": 48,
  "sources": {
    "open-projects": {
      "coverage": "partial",
      "limit": "Scoped to the available repository and coordination records for the peer verifier.",
      "locator": "evidence:verification-throughput",
      "evidence": "Reviewed the current work allocation for verification.",
      "matchCount": 1,
      "matches": [
        {
          "ref": "Verification throughput",
          "decision": "extend",
          "reason": "Keep the existing schedule and limit the change to completion."
        }
      ]
    },
    "project-registry": {
      "coverage": "partial",
      "limit": "Scoped to the available repository and coordination records for the peer verifier.",
      "locator": "evidence:pair-credit-r2-registry",
      "evidence": "Checked the existing registry review for this deployment.",
      "matchCount": 1,
      "matches": [
        {
          "ref": "Local agent",
          "decision": "reuse",
          "reason": "Keep the coordinator and worker identities."
        }
      ]
    },
    "open-specs": {
      "coverage": "partial",
      "limit": "Scoped to the available repository and coordination records for the peer verifier.",
      "locator": "repo:docs/specs/local-verify-peer-result-trust.md",
      "evidence": "Checked the peer trust and silent worker designs.",
      "matchCount": 1,
      "matches": [
        {
          "ref": "local-verify-peer-result-trust",
          "decision": "extend",
          "reason": "Retain signed import after the final check."
        }
      ]
    },
    "open-prs": {
      "coverage": "partial",
      "limit": "Scoped to the available repository and coordination records for the peer verifier.",
      "locator": "evidence:ordered-verification-4932",
      "evidence": "Compared the issued ordered worker patch to the ordinary completion branch.",
      "matchCount": 1,
      "matches": [
        {
          "ref": "#4932",
          "decision": "reuse",
          "reason": "Leave the ordered retirement and slot checks in place."
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "limit": "Scoped to the available repository and coordination records for the peer verifier.",
      "locator": "repo:src/localVerify/LocalVerifyService.ts",
      "evidence": "Compared the service, adapter and peer limits on release 17b5859d.",
      "matchCount": 3,
      "matches": [
        {
          "ref": "#4921",
          "decision": "set-aside",
          "reason": "Release handoff and a delayed completion response have separate causes."
        },
        {
          "ref": "#4945",
          "decision": "extend",
          "reason": "Keep the shared completion deadline and extend it from 30 to 45 seconds."
        },
        {
          "ref": "#4940",
          "decision": "reuse",
          "reason": "Preserve replay and circuit breaker handling."
        }
      ]
    }
  }
}
```
