<!-- bump: patch -->
## What Changed
Four recovery-installation test files prepared the same recovery runtime slot again for every test: a full copy, a cold start of the copied Node and two hashing passes each time, 23 builds for 9 distinct slots. They now build each distinct slot once per file and give every later test its own copy, which the product's own full-content verification checks before use. Each test still has its own writable slot and every distinct slot is still really built and smoke-started. A source file the real builder would refuse (wrong owner, or writable by group or others) is never served a copy: it goes to the real builder, so the refusal stays real. When a package could have come from more than one folder (the same package at the top level and nested under another), the real builder is always asked. The tests also record how long slot work took in setup and in the test body. No product code changes.

## What to Tell Your User
Nothing changes for you. Four slow recovery tests do less repeated work, so test runs should finish sooner.

## Summary of New Capabilities
No new capability. A test-only helper that reuses a built recovery slot for identical inputs, with a test proving that tests stay isolated from each other.

## Evidence
Studio run 9ef2bd8039d0fb5e81f3776aba7479a7 (finished 2026-12-12 00:13 PST): these four files took 259.8 s, 189.0 s, 154.3 s and 97.8 s. The saving is not measured yet; the booked before-and-after check reads setup, body and slot times from the test report.
