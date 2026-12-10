<!-- bump: patch -->
## What Changed
Local Verify now notices when main itself has gone red without a merge. When two different changes verified on the current main head fail finally on the same test file, it raises one HIGH attention item (local-verify:main-shared-failure:<head>) and starts a verify of main at once. Before this, main was verified only when its head changed, on a re-run, or after three hours unverified, so a test that broke with time (a fixed date running out) left main reading healthy while every change failed. Merge admission is unchanged: the triggered verify takes the usual two-strike path to main-red.

## What to Tell Your User
If the shared code breaks on its own, for example when a test's fixed date passes, your agent now notices from the failing changes and checks main right away, instead of reporting everything as healthy.

## Summary of New Capabilities
- Local Verify raises local-verify:main-shared-failure:<head> and verifies main when two changes on the current main head fail the same test file.

## Evidence
Replaying the verify journal (27 Nov-9 Dec, 526 records), the rule fires on 9 Dec at 07:47:22Z, during the 86-minute red window, 29 minutes before the fix merged; it fires 7 times in 12 days.
