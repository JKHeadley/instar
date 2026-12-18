## What Changed

The landing report (`scripts/landing-preflight.mjs`) now checks two rules on the trial merge of a PR with current main: the Stage-B certified code check and the fixed-wait ratchet for tests. A branch cut before main gained one of these rules passed its own checks and failed only in the full run, which tests the merged result; the report now refuses such a PR before the run is booked and names the files. An unreadable input is reported as could-not-run, and a merge that cannot be made locally is a warning. The fixed-wait counter and the Stage-B fingerprint code moved into `scripts/lib/fixed-wait-count.mjs` and `scripts/lib/stage-b-closure.mjs`, shared by the report, the ratchet test and the certification script. A new advisory row, `landing-ownership`, says who can land the PR after a green full run (the auto-merger, GitHub automatic merge, or the repository owner); it reads no commits and never refuses.

## What to Tell Your User

None — internal change (no user-facing surface).

## Summary of New Capabilities

None — internal change (no user-facing surface).

## Evidence

#3536 failed its full run on a fixed wait that main's ratchet refuses; on the same trial merge the new row refuses it in seconds. Read-only runs against open PRs on main 35bcb73b and 339ebaaf matched the full-run outcomes (#3536 fixed-wait refuse; #3861 and #4310 Stage-B refuse; #4733, #4750 and #4481 pass). The combined tree d55ff98f (before the records and the test cleanup) passed 83 of 83 focused unit cases and the type check on the Mini.
