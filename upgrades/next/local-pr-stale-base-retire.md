# Retire a local pull-request run when main moves under it, and let the owner cancel one run

<!-- internal-only -->

## What Changed

When protected main moves while a local pull-request verify is running, the coordinator compares the tree of the base the run is testing with the tree of the new main. If the trees differ, the result could never be handed to the merge line (the hand-off requires the tested base tree to match), so the run is retired: one replacement entry is written to the durable queue first, then the exact child is stopped, and the replacement starts on a freshly read base only after the old child's exit is handled. The replacement keeps the change's queue age, priority, interruptions and backoff, and the restart is not counted as a failed attempt. Equal or unreadable trees, a run that already wrote its result, an operator-held change, a lease change during the check, a `main` check, a stacked start, a peer's attempt, a preflight replay and a trial run all keep running. A newer pull-request head or an operator hold placed meanwhile wins over the replacement.

The owner can also cancel one exact local pull-request run with `POST /local-verify/queue/cancel-run` (`pr`, `attemptRef`, `by`, `reason`). It needs the owner's verified console session (`X-Instar-Operator-Session`); the server credential and the `by` label alone are refused. `attemptRef` is a non-secret name for the run shown in `GET /local-verify` under `inFlight.attemptRef`, so a stale page cannot cancel a newer attempt. A cancelled run is not run again by itself; the change can be asked for again. GitHub hold and merge state are untouched. The route sits with the other queue controls (on only with `monitoring.localVerify.queueControls`).

## Evidence

Tier-1 fixtures cover differing, equal and unreadable trees; completion during the tree read and a result already on disk; repeated advances (one check per head, superseded checks stand down, one replacement); a lease change during the read; holds before and after retirement; a newer head and a same-head request while the replacement waits; a crash between persistence and the exit (the boot reaper ends the old child, exactly one run follows, no error record) and a clean stop; and the owner cancel for the exact attempt, stale references, another PR, a main check, a remote run and a lost lease. Tier-2 drives the route through the real router (401 without the owner session, 503 without the session seam, 409 stale, 400 bad body, 404 with controls off). Tier-3 drives both through the production build path.
