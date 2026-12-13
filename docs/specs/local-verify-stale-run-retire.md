---
title: "Retire stale local pull request runs and let the owner cancel an exact run"
slug: "local-verify-stale-run-retire"
author: "echo"
tier: 2
eli16-overview: "upgrades/eli16/local-pr-stale-base-retire.md"
approved: true
approved-by: "Chief of Staff, 2026-12-12 17:21 PT"
review-convergence: "2026-12-13T01:21:18Z"
review-iterations: 1
---

# Retire stale local pull request runs and let the owner cancel an exact run

When protected main advances, compare the tested base tree of an ordinary active local pull request run with the new main tree. Retire only on a proven difference. An equal tree, unavailable evidence, a completed result, or an operator hold keeps the run. Exclude main checks, peer runs, stacked runs, replay runs, and trials. Revalidate the exact attempt, observed main head, and continuous lease after the lookups.

Persist a single replacement before signalling the child. Preserve queue age and priority, return the spent attempt, and release the replacement to normal placement only after the child exits. A newer pull request head supersedes the queued replacement. Late results from the retired attempt cannot be imported or offered for merge. The merge hand-off continues to require exact tree proof.

Allow the owner to cancel an exact active local pull request run through the existing verified operator session boundary. Bind the request to the pull request and an opaque attempt reference. Audit the owner authority, target, and bounded reason. Use existing child cleanup. Manual cancellation does not replay the run or modify GitHub.

Verification covers eligibility and stale evidence at unit level, owner authentication and attempt binding over HTTP, and cancellation and replacement across the production lifecycle.

## Review and approval

One Decision Card independently reviewed the implementation and confirmed that this specification matched it. The Chief approved the exact specification text in tree 24ac33e6 for the commit trace. The Mini screen supplies runtime evidence separately.
