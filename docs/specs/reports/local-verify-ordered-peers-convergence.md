# Convergence Report — Ordered Verification

## ⚠ Cross-model review: DEGRADED — ALL ROUNDS (degraded-all-rounds)

The external and same-family command-line reviewers timed out in all three rounds. Neither supplied an opinion. The internal reviewers and the standards inspector provided the findings below.

## ELI10 Overview

One computer guesses what four changes will look like together. The other checks the first three in order. A wrong guess means we check the fourth one again. A restart must never turn the same guess into two passes.

## Original vs Converged

The review changed what happens if the experiment loses permission during a restart. The coordinator preserves the original reservation to recover ownership. Even an accurate prediction cannot receive new credit without permission. A result that already reached the journal stays recorded once.

## Iteration Summary

| Round | Standards | Internal review | Disposition |
| --- | --- | --- | --- |
| 1, fcd9fd79 | 111 checked, 5 flags | Recovery and authorization were coupled. Evidence, main coverage and fallback needed explicit boundaries. | Revised recovery and decision rules. |
| 2, 59093550 | 111 checked, 4 flags | No deadline when there was no traffic. | Added review at seven days and a 30 day decision. |
| 3, 9610372d | 111 checked, 7 flags | Both readers accepted the scope and the crash boundary correction. No design findings. | Clarified the role of the owner and the historical comparison. |

## Proportion

The work extends the same reservation ledger and landing proof as the two-slot design. It uses the existing peer routes and a local supervisor. The one-opening decision applies to this experiment alone.

## Left behind

The evidence threshold for a wider experiment is advisory. There are no measurements for a credited rolling opening. No throughput estimate is an installation promise.

## Full Findings Catalog

The first review covered signed result and exit binding, concurrent invalidation, the oldest uncovered main change, the absent grant and single fallback. Reservation and exit checks are independent of permission to start. Recovery retains a fence for unknown exits. The coordinator checks current eligibility and refuses to skip work on uncertain ancestry. A failed guess produces one ordinary obligation with normal retry rules.

The second review found a missing review deadline when no worker qualified. The proposed schedule now covers zero observations. The bounds on depth, helper identity and elapsed time come from the approved experiment. Other machine configurations require their own review.

The final review confirmed the ledger distinction between a provisional receipt and a published success. The standards inspector also raised visibility, delegated authority, pending questions and maturation. The final design records the comparison in the existing history, limits access to team roles and leaves no open operator question. Three comparable observations are a recommendation. No expansion or further observation is granted.

## Convergence verdict

The final internal review identified no further design change within the single authorized trial. The two command-line reviews supplied no evidence. Activation and deployment require independent review of built artifacts.

related-work-review-sha256: f29f9d8b489c3b4f6fe3d5b2500a12cfd3a29177dd603aae579e65efc905686c
