# Round 9: adversarial review of scope-coherence-per-session

**Verdict: MINOR ISSUES** (no design findings; four precision findings)

Grounded against origin/main source in this checkout.

## Round-8 findings

| Round 8 | Status |
|---|---|
| R8-1, cross-machine sweep deletes | Resolved. Files are stamped with `machineId`; the sweep, `record` and `reset` act only on this machine's files; a peer-stamped file gets 409; there is a test. |
| R8-2, headless-skip claim | Resolved. The budget claim is removed; the existing guard is listed as unchanged. |
| R8-3, the early nudge | Resolved. It is now named as at most once per eviction. |
| New: `resetAt` | Sound. A reset sets `sessionStart: null` and a fresh `resetAt`, and the guard compares `resetAt`. This removes the dependence on `sessionStart` that P2 raised. |

## New findings

**P1 (PRECISION): the spec doesn't say where the hooks get `machineId`, or what happens without one (items 1 and 6, Multi-machine posture).**
- The hooks are standalone scripts, and the spec doesn't name their source.
- The per-machine source is `.instar/machine/identity.json`, which `FileClassifier.ts:222` excludes from sync. A source on a synced path would give two machines the same id and undo R8-1.
- Resolution: name `.instar/machine/identity.json` as the one source, through the shared module. With no identity file (an unpaired install that can't be synced), stamp a fixed value such as `"local"`, and test that case.

**P2 (PRECISION): the orphan-checkpoint cleanup can cross machines (item 6).**
- Only the collector file is stamped. An orphan checkpoint older than one hour with no collector file is removed whoever wrote it.
- On a synced install, a peer's sweep interrupted between its two deletes syncs over exactly such an orphan, and the local sweep would delete a peer's file.
- The impact is small, since it is already an orphan. Still, stamp `machineId` in the checkpoint file too, and apply the same own-machine rule.

**P3 (PRECISION): unreadable or unstamped files are never swept.** If a collector file can't be parsed, or has no `machineId`, the "own machine only" rule leaves it in place for ever.
- That can't be a live peer's file: writers always rename a complete JSON file into place, so a bad file is an abandoned partial write or the result of tampering.
- Resolution: delete an unreadable or unstamped file once it is 48 hours old by modification time, and count those deletions separately.

**P4 (PRECISION): hook behaviour on a peer-stamped file is unspecified.**
- The routes return 409, but the spec doesn't say what the collector and checkpoint hooks do when they find a file stamped by another machine.
- That happens when a session with the same `session_id` resumes on another machine of a synced install.
- "Starts from zero there" implies the collector writes a fresh file stamped with the new machine. That re-stamps the file and transfers ownership, and the spec should say so. If the hooks skip instead, the moved session is never counted.
- Resolution: specify that the hooks re-stamp the file to the local machine starting from zero, or that they skip it, and add a test for the choice.
