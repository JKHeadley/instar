# Side-Effects Review — Group: a stopped run's lane temp folders are removed at the next run

**Version / slug:** `group-local-verify-run-named-temp-folders`

**Change class:** capability — ladder: not applicable: no config flag, the change only shortens how long a stopped run's own temp folders wait before the existing sweep removes them

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Lane temp folders are named after the run's attempt token, and the orphan sweep removes a run-named folder of this agent's, at any age, only when no process carries that token and none uses the folder | local-verify-run-named-temp-folders.md | screened on the Mini on main 5ac5911d; the receipt is named in the description |

The member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** cut on main 5ac5911d (release v1.3.2240), the commit's only parent. Main changed orchestrator.ts once since then (#4768, shard limits only, away from the sweep); the type check on the merge with live main covers it.
- **Before READY:** the Mini runs the change once, with no retry.

## Self-action
unbounded-self-action: none; none added: the sweep is still called only from its existing call site in sweepOrphanVerifyRuns, which this change does not touch. The change only decides when a run-named folder is removable; it adds no loop, timer or retry, and removes only this agent's own temp folders through the existing scoped removal seam.

## Signal vs authority
No authority added: cleanup of this agent's own temporary folders only. No verify result, credit or merge decision changes.

## Multi-machine posture
Verifier change: orchestrator.ts, orchestratorSeams.ts, runTempName.ts and runVerifyMain.ts are in the hashed verifier import graph, so it ships as a paired install, the Studio first and then the peers.

## Rollback cost
Revert the commit with a paired install. Folders named under this change still match `lv-tmp-` and fall back to the 4-hour age rule.

## Seen before

- **Searched:** upgrades/side-effects for lane temp folder and sweep reviews
- **Found:** 2026-12-10 (lv-tmp-orphan-sweep, #4560) and 2026-12-15 (local-verify-attempt-sweep, #4729)
- **Differs:** those built the orphan sweep and its 4-hour age rule; this one removes a stopped run's own folders as soon as the run is confirmed gone

## Second-pass review

**Reviewer:** Scaling the Test Line (non-author), 18 Dec 2026, approved by the Chief (8e62aa85). HOLD ba2285ed on lvt1, fixed in lvt1c; CONCUR 17620be6 on lvt1c 7be4a866.
