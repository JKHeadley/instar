# Test process numbers that can never be the test's own (plain-English overview)

**Change class:** correction — corrects: observed: on 2026-12-16 the gate-4 case of tests/unit/host-test-runner-semaphore.test.ts found no holder row in a Mini focused screen (nxMs), the outcome gate 1 gives when the fixture pid 40705 equals the test worker's own pid; the worker pid was not recorded, so the historic cause stays unproven — surface: fixture process ids and failure diagnostics in one unit test file

The test-runner lock has a safety rule: it never sends a stop signal to its own process. Its tests used made-up process numbers like 40705. On a busy machine, the test itself can happen to get that number, and then the safety rule kicks in and the test fails for no real reason.

Now:
- every made-up process number in those tests is checked against the test's own number and changed if they match;
- a new test shows the failure we saw is exactly what happens when the numbers match;
- if the check fails again, it prints a short summary that says which path was taken.

## Seen before

- **Searched:** fixed process numbers in the test-runner lock tests, and the code that compares with the test's own process number.
- **Found:** (searched 2026-12-16) 86 lines using fixed numbers, none checked against the test's own number; the code refuses its own number at signal gate 1.
- **Differs:** every fixed number is now checked.
