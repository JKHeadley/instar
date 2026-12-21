# Convergence Report — Reusing proof of a main check

## ⚠ Cross-model review: DEGRADED — ALL ROUNDS (degraded-all-rounds)

Codex CLI and Claude Code each timed out in all four rounds. Neither returned an assessment. The internal reviews and the independent source checks by Operations are separate evidence.

## ELI10 Overview

A computer may have already checked what went into a release. It can reuse that result if it proves the connection. Restarting the computer does not give it more uses or more time.

## Original vs Converged

The initial design separated the release from its landing only in memory. The final design keeps both identities, checks both release edges when necessary and stores the original completion time and spent count. The decision to admit a helper uses present evidence.

## Iteration Summary

| Iteration | Reviewers who flagged | Design findings | Left behind | Spec changes |
| --- | --- | --- | --- | --- |
| 1 | Standards and source review | 3 | 0 | Explain limits, partial history and independent verification. |
| 2 | Integration and recovery review | 3 | 0 | Separate time of completion from processing, preserve the release identity and separate recovered capacity from proof. |
| 3 | Security, adversarial, integration, scalability, decisions and lessons | 4 | 0 | Serialize writers, guard failed debits, preserve negative evidence and identify the approved changes to the parent rule. |
| 4 | Integration and adversarial reviewers | 0 | 1 | Keep the terminal review date. Correct a missed invalidation in implementation. |

1. Standards-Conformance Gate: ran (4 flags). Review cc730f1f checked 111 standards.
2. Standards-Conformance Gate: timed out. No verdict is attributed to that request.
3. Standards-Conformance Gate: ran (5 flags). Review 0bff32ad checked 111 standards.
4. Standards-Conformance Gate: ran (5 flags). Review 3ba9fcac checked 111 standards.

## Proportion

Tier 2 covers the coordinator, the trust receipt, the budget, its state registry and tests at three levels. The design review used four rounds.

## Left behind

Historical replay cannot show which live reads would have finished in time or how many other changes would have landed. Count actual openings separately. The external reviewers returned no findings because they timed out.

## Full Findings Catalog

### Round 1

The checker questioned the inherited limits, the one-release scope, treating repeat filenames as a signal and allowing partial histories. Chief's December 21 decision retains five uses, the 24-hour deadline and known repeats. Each following release needs a certified edge. This change handles one after a landing and another underneath it. Longer chains use the full check.

### Round 2

A delayed completion must use the recorded finish time everywhere. Recovery cannot add time, silently refund a use or certify a new release from a landing receipt alone. The original landing remains in the receipt and the release carries its own head, tree and delta. Only a fresh proof activates the receipt.

### Round 3

Independent reviewers found a shared pending file race and mismatched balances at startup. Use a single local writer lock and check the count again before accepting proof. Preserve known retry hits through partial writes. Recheck the owner at publication. The explicit change to the parent rule came from decision dd95fb8b. It allows unknown retry history when positive evidence qualifies and retains recorded repeats. The maturation review requested a terminal decision for missing samples.

### Round 4

The checker confirmed the parent principle. The same three fixed boundaries and incomplete history were challenged again. The inherited limits and scope remain as specified above. Missing history can conceal a repeat and cannot prove a clean origin. Day 14 is a reporting boundary. An inconclusive result confers no permission to expand. A subsequent observation can be evaluated on its own evidence.

The security and integration reviews identified a failure to invalidate when a writer holds the lock. The service now persists the separate retry veto on that path. It records the debit before health publication. The decisions and lessons review confirmed the explicit exceptions and bounded assessment. Operations independently reviewed the final eight changed source, registry and test files in f9881b74. The service tests include contention, lost evidence, the following release and reproof after restart.

## Convergence verdict

The design converged at round 4. The remaining implementation finding was corrected and reviewed. The replay is conditional. This review grants no live activation.

related-work-review-sha256: 94719c2d86117d72fb383a9bef622662cdce0f79f155dd1724860d592829050e
