# Upgrade Guide — Session tests wait for the state they check

<!-- bump: patch -->

## What Changed

Six test files that drive real tmux sessions used fixed sleeps (200 ms to 3 s) and then asserted on the session. On a loaded machine the session was not ready yet, the assertion failed, and a full test run went red for a change that never touched sessions. Those sleeps now wait for the exact state the next assertion checks (session alive, session gone, prompt shown, output captured, file written, pane exited) through the shared waitFor helper, whose deadline already stretches with the test load scale. One sleep that proves something did not happen stays a fixed wait, now stretched by the same load scale. No assertion, product code or test timeout changed.

## What to Tell Your User

Nothing changes for you. Fewer test runs fail by accident when a build machine is busy, so fixes reach you sooner.

## Summary of New Capabilities

None. Test reliability only.

## Evidence

tests/integration/session-lifecycle.test.ts failed at 23:13 on the M5 under memory pressure and passed 6 of 6 times when run alone; its four fixed sleeps are among the 25 replaced here.
