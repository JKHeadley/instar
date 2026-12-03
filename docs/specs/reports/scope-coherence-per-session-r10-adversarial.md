# Round 10: adversarial review of scope-coherence-per-session

**Verdict: MINOR ISSUES** (no design findings; three precision findings)

Grounded against origin/main source in this checkout. I also read this machine's `.instar/machine/identity.json`; its `machineId` has the form `m_` followed by 32 hex characters.

## Round-9 findings

| Round 9 | Status |
|---|---|
| P1, where `machineId` comes from | Resolved. One resolver reads `.instar/machine/identity.json`, which is sync-excluded at `FileClassifier.ts:222` and read the same way at `PostUpdateMigrator.ts:4222`. It falls back to `local/`. |
| P2, orphan checkpoints across machines | Resolved. Ownership is the directory, and orphan cleanup runs only in the local one. |
| P3, unreadable files never swept | Resolved: they are removed after 48 hours and counted. |
| P4, a peer-stamped file | Resolved. A moved session has no file in the new machine's directory and starts from zero. There is no 409 path left. |
| New: exclusive temporary files, the pool read | Sound. A peer that doesn't answer shows as unknown, never zero, which is the right degradation. |

## New findings

**P1 (PRECISION): the machine id goes into a path without validation (item 1, Multi-machine posture).**
- Session ids are hashed before they become file names. `machineId` is used as a directory name as read.
- A corrupted or hand-edited `identity.json` (`"../x"`, `"/"`, or an empty string) would send writes, and worse the sweep's deletions, outside `scope-coherence/`.
- Resolution: accept only `^m_[0-9a-f]{8,64}$`, or a similarly strict pattern; anything else resolves to `local`. Add a test with a traversal-shaped id.

**P2 (PRECISION): "another machine's directory is never written" conflicts with the 7-day peer sweep (Multi-machine posture, Tests).**
- Deleting a peer's files is a write, and on a synced install the delete propagates.
- The case that reaches a live session: a laptop offline for more than 7 days, with a session still open. When it reconnects, git-sync brings in the deletes while that session is rewriting its file. That is the modify/delete conflict R8-1 was about, narrowed to one rare case.
- Resolution: reword to "never written, except that files unchanged for 7 days are removed". Either accept the offline-over-7-days case explicitly, or leave peer directories to the owning machine plus a "machine left the pool" signal. Bounded and rare, so precision.

**P3 (PRECISION): the unreadable-file rule's scope is ambiguous.** The 48-hour removal of unparseable files sits in the "sync" bullet. The spec should say whether it applies only to this machine's directory, or to peer directories too. If peer directories are included, it is a second cross-machine delete with a shorter clock than the 7-day rule. Limit it to the local directory; peer debris is covered by the 7-day rule.
