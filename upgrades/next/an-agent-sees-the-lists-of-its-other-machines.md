# An agent sees the lists of its other machines

## What Changed

The lists of learnings and actions also show what the other machines of the agent hold, and name the machines that are missing. The list of knowledge sources has an address of its own.

## What to Tell Your User

If your agent runs on more than one computer, it now also knows what it learned on the others and what is still open there. If a computer is missing, it says so instead of telling you that there is nothing.

## Summary of New Capabilities

The answers of `GET /evolution/learnings` and `GET /evolution/actions` carry `otherMachines`: what the other machines of the same agent hold, and which machines are missing. `GET /knowledge/catalog` lists the knowledge sources in the same way.

## Evidence

To be looked at after the installation: ask for the open actions on two machines and compare which machines are named in `missing`. Counts only, no text. The cases run two assembled homes of one invented agent with the real journal between them. They cover an entry of the other machine, an action finished there, a deleted one, a revoked and a removed machine, a machine that never sent anything, a damaged copy, a file that is replaced while it is read, more entries than fit, and a reading that fails: the own list always goes out whole. A phone of a team member is refused on all three addresses, as before.
