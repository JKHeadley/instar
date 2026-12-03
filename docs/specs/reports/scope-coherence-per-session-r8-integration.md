# Round 8 — Integration reviewer — scope-coherence-per-session

Checkout: origin/main 8a913a6197 plus the rewritten spec (162 lines).

**Verdict: SERIOUS ISSUES** (one design finding: the posture label changed but the state did not)

## Round-7 findings
- R7-1 (new taxonomy key / no marker): **the original defect is gone** (no key is widened, and no machine-local marker is needed). The replacement claim fails review; see finding 1.
- R7-P1 (disk-steward story precedent): **resolved, moot.** No registry entry is added.
- R7-P2 (leftover "200 sessions" sentence): **resolved.** Item 6 now says 1,000 is a target held at each sweep. 200 survives only as the summary cap, with its basis given.
- R7-P3 (internalOnly events still reaching feedback): **resolved.** Sweep errors and evictions now go only to the log and a counter.

## New findings
1. **DESIGN — "unified by construction" is a relabel, not a posture.**
   - `docs/STANDARDS-REGISTRY.md` (~528) defines `unified` as state that "rides the One Memory / stateSync machinery".
   - These files ride none of it. On a standard install `.instar/state/` is gitignored (`init.ts:1250`), so they never leave the machine. A session resumed on another machine starts from zero, exactly as the round-7 text admitted.
   - Disjoint keys prevent *conflicts*. They don't make the state *available* anywhere else. The substance is still machine-local, and under Standard A a mislabelled posture is a finding in both directions.
   - Contested the other way: on an install that does git-sync `.instar/state/`, "one writer machine each" is false.
     - Every machine's sweep deletes files by its *local* mtime and its local 1,000 count, which includes sessions synced in from peers.
     - Git-sync then commits those deletions back, so machine A evicts machine B's live sessions.
     - Each tool call that changes a value rewrites a tracked file, so hourly git-sync commits can carry hundreds of changed files, against one file today. "Sync like the shared file does today" understates that churn.
   - Fix, choose one honestly:
     - (a) Declare `machine-local` with `machine-local-justification: operator-ratified-exception` and an existence-checkable ref. That is one owner decision.
     - (b) Declare `proxied-on-read` (this is operational state, so it qualifies), naming the remote read. For example, the unscoped `GET /scope-coherence` with a `scope=pool` merge, while the hooks read locally because the reader is always on the writer's machine.
   - Under either, add a `machineId` field to each file and have the sweep delete only its own machine's files. That closes the cross-machine eviction if a sync path exists.

## Precision
- P1: `sessionStart` is "the first counted action", but a reset "rewrites whichever of the two already exist with … a fresh `sessionStart`". So after a `clear` it is the reset time, not the next counted action. Pick one definition (for example, a reset clears `sessionStart` to null and the late-write guard compares a separate `resetAt`).
- P2: the eviction and error counter on `GET /scope-coherence` is in memory, so a server restart zeroes it. Say so.

Everything else in my lens still holds: migration, rollback, auth on the reset, Codex going quiet as stated, the sweep's limits, and no operator notices.
