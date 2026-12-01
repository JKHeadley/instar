# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

Instar pull requests that change something that ships now carry one `Change class:` line, and safe-merge checks it at merge time (docs/specs/fix-classification.md). A fix to something the user already sees is a `correction` and still ships straight away, but it may not add or switch on a switched-off feature; a new capability is a `capability` and names its ladder route. Anyone with triage access can challenge a "fix" with the `class-challenged` label, after which it merges only as a capability behind a measured `dark:` key. The merge commit records the decision in `Change-Class-*` and `Switched-Off-*` trailers. The green-PR merger passes a refused PR's turn to the next one, re-reads it every 15 minutes (sooner when its head or labels change), backs off transient refusals from 5 minutes to an hour, and waits out a GitHub rate limit until its reset. The feedback executor, the PR template and the instar-dev skill now write the line.

## What to Tell Your User

Nothing changes in what you see. Behind the scenes, a change that calls itself a fix can no longer quietly switch a hidden feature on, and anyone can question a fix so it takes the careful path instead.

## Summary of New Capabilities

- `safe-merge --check-only` judges a PR's change class without merging; `safe-merge --capabilities` reports a `changeClass` key.
- New outcomes: `refused:change-class-policy`, `refused:change-class-transient`, `deferred:rate-limited`.

## Evidence

Unit tests cover the declaration line, evidence forms, routes, the exact registry marker, the class rule, the order of outcomes, the trailers, the GitHub reads (label-event page cap, Supersedes chain, rate limits including GraphQL RATE_LIMITED in an HTTP 200), the merger's outcomes and the producer migration. Integration tests run the real safe-merge with a fake gh and assert the merge carries the decision record.
