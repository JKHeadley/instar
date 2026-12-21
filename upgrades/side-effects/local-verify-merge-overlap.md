# Side-Effects Review — Measuring Starts During a Merge

**Version / slug:** local-verify-merge-overlap

**Date:** 2026-12-21

**Author:** Throughput

**Second-pass reviewer:** Scaling the Test Line (non-author)

**Change class:** correction — corrects: observed: five lost verification attempts lacked a shared identity linking each start to an active merge and its eventual result — surface: Local Verify diagnostics

## Summary of the change

Local Verify records when another check starts while a merge is underway, so operators can investigate repeated work.

## 1. Over-block

Operators see the new entries at first contact with the local verification log. No one waits for the observation window to end. More entries can rotate the log sooner.

## 2. Under-block

The watcher cannot see an outside writer. A missing result remains uncertain. A confirmed merge can still need separate evidence of the exact landing time and parent.

## 3. Level-of-abstraction fit

The coordinator records a merge attempt and its result. For the first 45 seconds it also records ordinary local starts and peer reservations that could overlap that merge. A verified main revision takes precedence over pull request metadata. Missing or conflicting metadata stays visible for later investigation.

## 4. Signal vs authority compliance

Observation cannot reserve a slot, issue a merge, change queue order or grant verification credit. Existing safety checks still decide every action.

## 4b. Judgment-point check (Judgment Within Floors standard)

Existing operator holds and repair checks remain in force. No timeout bypasses a hold.

## 5. Interactions

Only the coordinator records a peer reservation. The peer runs normally. The log uses the existing public attempt reference for a local process. It never includes the process token.

## 6. External surfaces

No new setting, endpoint, status or notification.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

Operators see the new entries at first contact with the local verification log. No one waits for the observation window to end. More entries can rotate the log sooner.

## 7. Multi-machine posture (Cross-Machine Coherence)

Only the coordinator records a peer reservation. The peer runs normally. The log uses the existing public attempt reference for a local process. It never includes the process token.

## 8. Rollback cost

Revert this diagnostic change and install matching verifier builds. Existing log rows can remain until ordinary rotation.

## Migration parity

There are no new settings, guide sections or operator actions. The existing local log receives the observations after installation.

## Unverified, stated plainly

The checks cover both merge paths, local starts, peer reservations, lease changes, the 45-second boundary and failures while writing the log. A peer reservation alone does not establish that a test ran.

## Seen before

- **Searched:** The local verification audit and merge watcher on the original base.
- **Found:** On 2026-12-19 the logs recorded verification starts and merge attempts separately.
- **Differs:** The coordinator now links them by writer and attempt with a fixed deadline.

## Second-pass review

**Reviewer:** Scaling the Test Line reviewed the refreshed source and replayed the observation boundaries. Count each queued head once and verify landings independently. A peer reservation does not prove acceptance or completion.

## Class-Closure Declaration

- **unbounded-self-action** — closure `guard`, enforced by `src/localVerify/mergeStartObserver.ts#start`. A single active window expires after 45 seconds. It cannot create work or schedule a retry. tests/unit/localVerify/mergeStartObserver.test.ts checks both boundaries and lease loss.
