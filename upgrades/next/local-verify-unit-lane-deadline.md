<!-- bump: patch -->

## What Changed

Local Verify now allows the unit-test lane up to 60 minutes before treating it as hung. A measured two-worker run took about 43 minutes and was previously stopped at 40 minutes after completing most of its tests. The 60-minute value remains a fixed timeout, not a target duration.

## What to Tell Your User

Long unit-test runs now have up to an hour to finish before they time out. A stuck run is still bounded and will not hold the verifier forever.

## Summary of New Capabilities

The unit-test lane has a 60-minute hang limit, allowing measured healthy runs to finish while keeping a fixed timeout.

## Evidence

A focused unit test fixes the unit-lane deadline at 60 minutes. The existing orchestrator timeout test still uses the configured deadline and reports a timeout after it is exceeded.
