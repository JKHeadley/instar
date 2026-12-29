# The database repair leaves another agent's program alone

## What Changed

The automatic healer of the database part no longer changes the private program copy of another agent.

## What to Tell Your User

If a second server is started from another agent's program copy with the wrong Node, it now says which Node it needs. Before, it changed that copy.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Two runs of npm in the copy of a running agent on 28 December 2026. Without the repair three of the seven new cases fail.
