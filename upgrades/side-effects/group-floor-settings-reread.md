# Side-Effects Review — Group: a GitHub settings read that failed on transport alone is read once more

**Version / slug:** `group-floor-settings-reread`

**Change class:** correction — corrects: observed: on 18 Dec the merge floor held every admission and landing 28 times, 52 min 12 s in all, because GitHub settings reads failed on the network — surface: Local Verify floor gate: a settings read that failed on transport alone is read once more inside the same 30 s budget, so a brief network delay no longer holds admissions and landings

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| The merge floor reads a GitHub settings read once more when it failed on transport alone, inside the same 30 s budget, and holds from the first failed read until the new evaluation is published | floor-settings-reread.md | fr1c on c4f61308: unit 1498/1498 (25 files), integration 47/47 (5 files), end-to-end 71/71 (18 files), type check rc 0 |

The member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** screened on main c4f61308 (release v1.3.2233); issued on current main by a clean merge, with the screen's freshness checked against that main first.
- **Before READY:** the Mini focused route ran the code commit 1a1ddeab (tree 5940ba3f) once, with no retry: GREEN-FOCUSED, nothing deferred to the full run, no real Chrome. These records are added on top of that commit and change no code or test file.

## Self-action
unbounded-self-action: none; none added: at most one extra read per failed read per pass, inside the same 30 s budget.

## Signal vs authority
No authority added: the floor's decisions are unchanged; a failed transport read is read once more before them.

## Multi-machine posture
Machine-local: each machine's floor reads GitHub for itself.

## Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the local-verify floor settings records
- **Found:** 2026-12-11 (floor-settings-say-why), a settings-unreadable hold records which read failed and why
- **Differs:** this reads a transport failure once more, so a brief network delay no longer holds

## Second-pass review

**Reviewer:** Scaling the Test Line (non-author), 18 Dec 2026. CONCUR on fr1c (c7e94b43) after holds on fr1 and fr1b were fixed. Ladder Operations concurred on the screen inputs and readiness.
