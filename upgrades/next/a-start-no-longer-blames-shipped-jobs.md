# A server start no longer blames shipped jobs

## What Changed

At every start the server warned about missing settings in jobs that ship with the product. Nobody at the agent can change those. The warning now names only jobs that the agent or its owner has made.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One agent on 25 December 2026: 20 warnings since midnight UTC. The last one named 125 jobs: 8 shipped, 117 made by the agent itself. The 117 are still named. One test loads a new shipped job and expects no warning. Another one loads an own job with the name of a shipped one and expects the warning.
