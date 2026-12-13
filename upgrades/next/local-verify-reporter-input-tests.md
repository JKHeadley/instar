<!-- bump: patch -->
<!-- internal-only -->
Change class: no-behaviour-change — Seven unit cases cover the private summary and raw copy for valid and unusable reporter inputs. Only tests and records change.
Side effects: upgrades/side-effects/local-verify-reporter-input-tests.md

## What Changed

The private summary of a failed check shows an unexpected error count only when a valid report gives a positive number. Seven new tests check what happens when a report is missing, unreadable, malformed, unsupported, invalid or valid. They also check that readable reports retain their original bytes, including a confirmed zero.

## Evidence

The unit cases call captureProcessExit, serialize and keepRawReports with synthetic data. They check the recorded exit, count, message, copied contents and skip reason.
