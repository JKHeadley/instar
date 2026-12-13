<!-- bump: patch -->
## What Changed
When a large custody transfer between graph peers is sent before this machine is ready, the error now says which part was not ready: the frame cache, the replication runtime, or the custody authority, which waits on the peer's publication. Before, all three gave one shared error, so a failure could not be traced to its cause.

## What to Tell Your User
Nothing changes for you. When this rare failure happens, its cause can now be found.

## Summary of New Capabilities
No new capability. Three named failure codes replace one shared code at a single check.

## Evidence
Studio main check on 5d0d5fc2, 12 Dec 2026 14:50 PT: graph-owned-controller-framing failed its first pass with graph-control-framing-not-initialized and passed alone. The check covers three fields, so the record could not say which one was missing.
