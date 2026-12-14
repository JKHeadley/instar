<!-- bump: patch -->
<!-- internal-only -->
Change class: no-behaviour-change — Two regression cases exercise the existing pre-push smoke runner with a synthetic report.
Side effects: upgrades/side-effects/pre-push-execution-report-tests.md

## What Changed

A failed test run can leave an incomplete report. One new test checks that the push still fails even when a retry would have succeeded. The other checks that two entries for the same failed file cause one retry of that file alone. The retry result decides whether the push can continue.

## Evidence

The fixture starts the real smoke script with private stand-ins for Git and the test runner. The tests check every call and exit code. A missing closing brace leaves the original exit code of 7. A repeated failed row produces one retry with exit code 3. The passing file stays out of that retry.
