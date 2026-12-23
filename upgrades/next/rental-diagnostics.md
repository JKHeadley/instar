<!-- bump: patch -->
## What Changed

Each computer involved in a rented test run now keeps a small private log of controller requests or helper exits.

## What to Tell Your User

If a rented test run stops early, I can check where it stopped without recording the contents of the request. You do not need to change any settings.

## Summary of New Capabilities

The worker records the last phase, elapsed time, exit code and signal. The coordinator records the operation, status, elapsed time, stage and a short reason code.

## Evidence

One failed run left no record of the helper exit or listener response. Regression tests cover a listener timeout, a missing listener, a helper exit and a forced stop.
