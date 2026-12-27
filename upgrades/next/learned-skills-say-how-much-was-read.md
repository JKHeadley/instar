# The list of learned skills says how many requests were really read

## What Changed

GET /skills/learned has counts.read beside counts.requests: every kept request that was judged, also when it is not repeatable.

## What to Tell Your User

If you ask your agent what it has learned and the answer is "nothing yet", it can now tell whether it has read your requests at all.

## Summary of New Capabilities

None. This is a correction.

## Evidence

In the new test five requests are read and none is repeatable: the list says read 5 and requests 0, before and after the ledger is opened anew. Nothing there: read 0. Six requests waiting: read 0. Five of them judged and none repeatable: read 5, requests 0, one still waiting. The ledger closed and opened again: the same. A ledger that is not open: the field is missing.
