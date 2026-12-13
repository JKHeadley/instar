<!-- bump: patch -->
## What Changed
Tests only. recovery-installation-update-lifecycle builds a full recovery runtime slot 12 times across its tests (about 15 seconds each), all in one file: the second-slowest test file in the full runs. Its tests are now split across two files with no change to any test: the update, refresh and rollback tests stay; the refusal and authority tests move to recovery-installation-refusal-lifecycle.test.ts with the identical fixture, as the suite's sibling files already do. Six slot builds land in each file, so the test line can run the halves in parallel parts.

## What to Tell Your User
Nothing changes for you. Full test runs can finish a little sooner.

## Summary of New Capabilities
None.

## Evidence
Ladder Compass table of the 30 slowest files across 22 Studio full runs on 11 Dec 2026: recovery-installation-update-lifecycle median 195 s (78 to 402 s). Every test line appears once across the two files; the fixture is byte-identical apart from the two-line header comment, and the 90 s slot smoke limit from #4591 is kept in both.
