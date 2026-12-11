<!-- bump: patch -->
## What Changed
The npm package smoke test now keeps the reason when npm fails. The test asks npm for the list of files that would be published, and it has failed now and then on 21, 25 and 27 November and again on 10 December, each time with no reason kept: the error kept only the first part of npm's error output and none of its normal output, and the verifier's short record of the error is cut at 400 characters. The error now starts with npm's exit status, the signal that stopped it (if any), the system error code (if any) and npm's first error line, and then carries the last 4000 characters of npm's error output and of its normal output. Values that look like tokens or passwords are masked, and the environment is never included. Only test code changed.

## What to Tell Your User
One of the test checks that sometimes failed without saying why will now record the reason the next time it fails, so it can be fixed properly instead of being set aside. Nothing changes in how your agent works, and you do not need to do anything.

## Summary of New Capabilities
No new capability. A test helper now keeps a bounded, masked copy of npm's output when npm fails.

## Evidence
The quarantine ledger shows the smoke test re-run-passed on 2026-11-21, 2026-11-25 and 2026-11-27 (escalated 2026-11-27) with no failure text recorded, and the coordinator reports a further failure on 2026-12-10 on the M5 Pro. The only kept run log that names the file (6d6fdebbcdecab689941d35565fb4309.log) lists it in a plan, with no failure line. New tests in the npm pack helper test check the order of the message, the 4000-character bounds, a kill by signal with no output, and the masking.

Change class: correction — corrects: a failing npm pack in the smoke test's setup kept no cause — surface: the error text a failed npm pack produces in tests
