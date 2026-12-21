# Side-Effects Review — Group: Measuring Starts During a Merge

**Version / slug:** group-local-verify-merge-overlap

**Date:** 2026-12-21

**Author:** Throughput

**Second-pass reviewer:** Scaling the Test Line (non-author)

**Change class:** correction — corrects: observed: five lost verification attempts lacked a shared identity linking each start to an active merge and its eventual result — surface: Local Verify diagnostics

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Measuring Starts During a Merge | local-verify-merge-overlap.md | Focused checks and mock Pi required |

## Decision points

The coordinator records a merge attempt and its result. For the first 45 seconds it also records ordinary local starts and peer reservations that could overlap that merge. A verified main revision takes precedence over pull request metadata. Missing or conflicting metadata stays visible for later investigation.

## Signal vs authority

Observation cannot reserve a slot, issue a merge, change queue order or grant verification credit. Existing safety checks still decide every action.

## Multi-machine posture

Only the coordinator records a peer reservation. The peer runs normally. The log uses the existing public attempt reference for a local process. It never includes the process token.

## Rollback cost

Revert this diagnostic change and install matching verifier builds. Existing log rows can remain until ordinary rotation.

## Seen before

- **Searched:** The local verification audit and merge watcher on the original base.
- **Found:** On 2026-12-19 the logs recorded verification starts and merge attempts separately.
- **Differs:** The coordinator now links them by writer and attempt with a fixed deadline.

## Second-pass review

**Reviewer:** Scaling the Test Line reviewed the refreshed source and replayed the observation boundaries. Count each queued head once and verify landings independently. A peer reservation does not prove acceptance or completion.

## Class-Closure Declaration

- **unbounded-self-action** — closure `guard`, enforced by `src/localVerify/mergeStartObserver.ts#start`. A single active window expires after 45 seconds. It cannot create work or schedule a retry. tests/unit/localVerify/mergeStartObserver.test.ts checks both boundaries and lease loss.
