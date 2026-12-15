# Review of repeated framework name counts

**Change class:** no-behaviour-change — only the framework name test reuses source counts within one suite.

## Decision-point inventory

The four assertions in tests/unit/framework-id-ratchet.test.ts retain the frozen ceiling, independent comparison, production check and baseline comparison. The independent command still runs separately.

## 1. Over-block

Filtered tests compute whichever counts they use. No test must run first. If a counter throws, the assignment never completes and the error reaches the test.

## 2. Under-block

The two counters read the checkout independently. They never share a result with each other. Reuse assumes a fixed source tree for the duration of the suite. The checks only read the counts. A future test that edits source files would need its own fresh count.

## 3. Level-of-abstraction fit

Only the suite for the frozen baseline needs repeated counts. Its local variables retain counts by file without retaining the source text or syntax trees.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md the tests only observe the existing rule. The baseline and enforcement code stay unchanged.

## 5. Interactions

The command test, synthetic examples and independent counter implementation stay intact. Nothing changes the timeouts or worker settings.

## 6. External surfaces

The change adds no network use or persistent writes.

## 7. Multi-machine posture

No count passes between workers, machines or runs.

## 8. Rollback cost

Revert the test and its records. No saved state needs repair.

## Seen before

- **Searched:** the Group 59 Studio unit report and the real source scans in the framework name test.
- **Found:** on 14 Dec 2026 the four checks took 15.6 seconds together. They ran the reference counter twice and the production counter three times.
- **Differs:** each counter now runs once across these checks. A separate command still exercises the shipped script.

## Self-action

The inputs are finite and the change adds no automatic retries.

## Second-pass review

**Reviewer:** Small Failures (non-author), 14 Dec 2026, CONCUR on test.patch 60b84dba139d0f60 against edb4e3ef. The static review confirmed separate counters, read-only consumers and independent filtered tests on a fixed checkout.
