<!-- bump: patch -->
## What Changed
Tests only. The standards coverage ratchet test rebuilt its fixture repository before each of its 39 tests, launching the coverage script four times each time: about 156 node launches before any test body ran, and a setup step that could pass vitest's 10 s default hook limit on a busy machine. The fixture is now built once (with a 120 s limit) and copied into a fresh folder before each test, so every test still starts from its own copy of the same bytes. No test or assertion changes.

## What to Tell Your User
Nothing changes for you. Full test runs can finish a little sooner and fail less often for no reason.

## Summary of New Capabilities
None.

## Evidence
Studio full runs after 14:32 PT on 11 Dec 2026: standards-coverage-ratchet median 83 s; the file is in the flaky history. The fixture's files hold only relative references, content hashes and fixed timestamps, and its one generated report is never read back by the script; symlinks are created inside individual tests, after the copy.
