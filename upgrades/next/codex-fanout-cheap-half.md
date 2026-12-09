<!-- bump: patch -->
## What Changed
The outbound response review uses far fewer model calls while it only watches. The link check no longer calls the model when a reply contains no link (every rule it applies is about a link). While the review is in observe-only mode, the checks that still need the model share one call instead of making one each; each check keeps its own instructions and reads its own part of the answer. Under enforcement every check keeps its own call, a check given the recent conversation keeps its own call, and `responseReview.combineObserveOnlyReviewers: false` turns the shared call off.

## What to Tell Your User
A background review that only watches your agent's replies was spending a lot of model calls, including checking links in replies that had none. It now spends about a third as many. Nothing it does changes, and you do not need to do anything.

## Summary of New Capabilities
No new capability. One setting, `responseReview.combineObserveOnlyReviewers` (default on), controls the shared call.

## Evidence
Studio, 7 Dec 16:26-16:56 PT: 204 of 559 Codex calls came from three observe-only reviewers (three per Codex turn end); all 68 url-validity calls judged an empty URL list. New unit tests cover both sides of each boundary (no-URL skip vs a URL still reviewed; one combined call in observe-only vs separate calls under enforcement or with the setting off; a missing section abstains).
