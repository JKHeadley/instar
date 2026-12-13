<!-- bump: patch -->
## What Changed
Tests only, no product change. The correction-learning end-to-end test builds five test servers and never stopped them; each test phase removed its server's folder while that server's background work could still be running. Each phase's cleanup now stops its server(s) first, then removes the folder.

## What to Tell Your User
Nothing changes for you.

## Summary of New Capabilities
None.

## Evidence
On the Studio main check of 370643e4 (12 Dec 2026, 18:51 PT), tests/e2e/correction-learning-lifecycle.test.ts failed its first pass with all 6 of its tests passed. The cause is inferred, not proven: a late write into an already-removed folder surfacing as an unhandled error after the last test. The failure cause lines change (car 809) will record the error text on the next such failure; that is the check.
