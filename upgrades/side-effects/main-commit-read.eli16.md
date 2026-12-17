# Retry a temporary failure when reading a new main commit

**Change class:** correction — corrects: observed: release 1.3.2222 started a full check after the first commit lookup returned no usable metadata — surface: local verification of a new main head

A release can reuse an earlier check only if the verifier proves what changed. If a connection drops while it asks for the commit details, it can ask once more before the original deadline. It stops using that answer if the branch moves or a different machine takes over.

If the details are still missing, the usual full check remains available. The journal records how long the lookup took and what kind of error occurred. It leaves out the command output.

## Seen before


- **Searched:** Main verification journal, release commit objects and the command adapter.
- **Found:** On 2026-12-16 the release at 64311b97 had no usable commit information at the decision. Both saved file layouts passed offline classification. The original command error is unknown.
- **Differs:** Only a recognized temporary failure can trigger another lookup. The release rules stay in place.
