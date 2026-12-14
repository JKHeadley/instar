<!-- bump: patch -->

## What Changed

The watchdog now runs its repairs (restoring a missing install, re-pointing a broken node link) with the agent's own node, or the node it last saw the agent working with, before trying the machine's system nodes.

## What to Tell Your User

Nothing changes for you. Automatic repairs are a little more likely to succeed on machines with several Node versions installed.

## Summary of New Capabilities

None.

## Evidence

src/templates/scripts/instar-watchdog.sh (agent_node, record_last_good_node) and tests/unit/watchdog-agent-node.test.ts.
