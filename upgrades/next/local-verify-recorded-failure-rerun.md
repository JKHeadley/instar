# One explicit full rerun of a recorded pull request failure

<!-- internal-only -->

## What Changed

A recorded pull request failure on the Local Verify line is still answered, never re-run by itself, but the answer now carries the failure's `failureRef` and whether its one rerun is spent. `POST /local-verify/queue/rerun-failure` (`pr`, `headSha`, `failureRef`, `by`, `reason`, and exactly two `readers`, each `{ name, verdict: "unrelated", rationale }`) admits one full rerun of that exact head through the existing queue-control boundary. By convention, the admission session submits the request. The route audits the supplied reader names and verdicts as labels and does not verify the caller session. After its reads it rechecks the live head, that the named failure is still the current record, the lease, and any run of the head already queued or running. The spend is durable per repository, pull request and head (`state/local-verify/failure-reruns.json`) and is written before the queue entry exists. A capacity refusal spends nothing, a repeat returns the existing admission or `rerun-spent`, and a second red closes the route for that head. The rerun is an ordinary full verify with the normal merge hand-off, linked to the failure and counted as a first-pass rerun, never a first-pass green. The original failure line survives journal compaction. `GET /local-verify` lists the newest spends under `failureReruns`.

## Evidence

Tier-1 covers the recorded answer, opt-in, sequential and concurrent duplicates, a capacity refusal, a changed head, a wrong reference, a lease change, restart including a lost queue write, and compaction. Tier-2 runs the route behind the real Bearer middleware (401, 404 with controls off, 400 for a bad body or `force`, 409 head moved or spent). Tier-3 runs the lifecycle through the production build path, across a restart.
