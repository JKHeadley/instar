# Remove the unused agent connector

## What Changed

Instar never called AgentConnector, so we removed it. The public component list now omits it.

## What to Tell Your User

You can still use instar join with a Git address. You do not need to reconnect any computer.

## Summary of New Capabilities

None. An unused helper is removed.

## Evidence

No production call sites appeared in the source search. The removed test file contained 440 lines for this helper alone. The join command calls joinMesh and resolves its directory through joinDir. Both files are unchanged. The registry has lost only the obsolete adapter entry.
