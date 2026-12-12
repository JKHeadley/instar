<!-- bump: patch -->
## What Changed
Local Verify's import-related re-run can now use file-level main evidence. Before, a failed test in a file that imports changed code was only re-run if main had failed that same test by name. Now a failed test without its own main record can rest on a recent main failure of another test in the same file, as long as the file's test names are unchanged. The file is still re-run alone three times, and every failed test must pass by name each time. A file main has never failed still gets no re-run. A peer's clear is accepted when the coordinator offered that file with at least one test name.

## What to Tell Your User
Fewer whole test runs are lost to one flaky test. When a known-flaky test file fails in a change that only imports changed code, the line now retries that one file in place instead of failing the whole run.

## Summary of New Capabilities
None. This widens the evidence an existing rule accepts.

## Evidence
PR 4429 (8 December) lost a 53-minute run to `graph-owned-controller-framing`, which passed alone three times out of three; main had failed another test in the same file that morning. Unit tests in `tests/unit/localVerify/orchestrator.test.ts` (eligible on file evidence, refused on a changed test set, refused with no usable record) and `tests/unit/localVerify/peerVerifier.test.ts` (file-level clear accepted; a file offered with no names refused).
