# Round 7: adversarial review of scope-coherence-per-session

**Verdict: MINOR ISSUES** (no design findings; five precision findings)

Grounded against origin/main source in this checkout.

## Round-6 findings

| Round 6 | Status |
|---|---|
| R6-1, the 200-file cap evicted long sessions | Resolved. The sweep works per session, aged by the newer of the pair and removed as a unit, against a 1,000-session target with a measured basis. See P1 for one stale sentence. |
| R6-2, a reset created files | Resolved. Files are created only by a first counted change or a first shown checkpoint (item 1). |
| R6-3, git-sync exposure | Resolved. The spec adds `FileClassifier` exclusions, a full story `{per-machine-path, onSharedGitSyncedPath: true}` with `git-sync-excluded`, a direct-write entry, and a `refusedClassifications` test. |
| R6-4, "one writer" | Resolved. `GET /check` is now read-only, and the spec names the server's `record` and `reset` as the only other writers. |

## New findings

**P1 (PRECISION): a stale sentence contradicts the new basis (item 6, Bounds).** It still says "More than 200 sessions active within 48 hours on one machine would be unusual", next to the 836-transcript measurement and the 1,000 target. Delete it or restate it as 1,000.

**P2 (PRECISION): what a reset does to an existing file is unspecified (items 1, 3).**
- "Clears whichever of the two already exist" could mean rewriting or deleting.
- The late-write guard compares `sessionStart`. If a reset deletes the file, the collector's re-read finds nothing, and its late write recreates the old count.
- Resolution: a reset rewrites each existing file with zeroed fields and a fresh `sessionStart`; it never deletes. The paused-collector test should cover that case.
- Note: with the hook `session_id` first, a reset on `startup` or `clear` almost always targets a fresh id that has no file (Claude's `/clear` issues a new `session_id`). So the reset, and the race it guards against, matter only on the `INSTAR_SESSION_ID` fallback. Saying so would let a reader weigh the guard correctly.

**P3 (PRECISION): headless sessions use up the session budget for nothing.** The checkpoint skips headless sessions (`INSTAR_SESSION_ID` set with no `TERM_PROGRAM`), but the collector still creates files for them. On a busy agent, most of the 836 measured sessions are probably headless jobs and nested runs. That pushes interactive sessions toward capacity eviction. Have the collector skip the sessions the checkpoint skips, using the same rule from the shared module.

**P4 (PRECISION): the new justification could become a loophole (Multi-machine posture).** The registry test checks only that an `ephemeral-session-scratch` entry is sync-excluded, not that losing it is harmless. A later writer could label real shared state as "scratch" to get past the hardware-bound rule. Require a `note` on such entries, and keep a fixed list of allowed paths in the test so each new use is a reviewed diff.

**P5 (PRECISION): the checkpoint file has no late-write guard.** A checkpoint write that lands after a reset can restore an old `lastCheckpointPrompt`. That only suppresses a nudge for up to 30 minutes, which is the safe direction. Apply the same `sessionStart` comparison, or state that it is accepted.
