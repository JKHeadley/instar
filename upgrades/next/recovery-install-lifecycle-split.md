<!-- bump: patch -->
## What Changed
Tests only. recovery-installation-lifecycle builds a full recovery runtime slot (a copy of the bundle, Node and native storage, then a cold smoke start and hashing) about 11 times across its 8 tests, roughly 15 seconds each, all in one file. Its tests are now split across two files with no change to any test: three stay, and five move to recovery-installation-control-lifecycle.test.ts with the identical fixture, as this suite already does with its update-lifecycle sibling. The test line can now run the halves in parallel parts.

## What to Tell Your User
Nothing changes for you. Full test runs can finish a little sooner.

## Summary of New Capabilities
None.

## Evidence
Ladder Compass table of the 30 slowest files across 22 Studio full runs on 11 Dec 2026: recovery-installation-lifecycle median 173 s (77 to 372 s). All 8 test names are unchanged and appear once across the two files; the fixture lines are byte-identical apart from the two-line header comment.
