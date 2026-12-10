# Side-Effects Review — one change failing on a stale main head re-verifies main

**Version / slug:** `local-verify-main-stale-head`
**Date:** `2026-12-09`
**Author:** `Echo (Small Failures)`
**Second-pass reviewer:** Increasing Throughput (echo-increasing-throughput), CONCUR (e083e8e0)

## Summary of the change

Spec: docs/specs/local-verify-main-shared-failure.md, section "The one-change case" (Chief 821bdffb, 2b5a8184). `SharedFailureWatch` gains `noteHead(head, now)`, called from `LocalVerifyService.noteMainHead`, and `note()` takes `now` and can return kind `stale-head`: one change failed finally on a head unchanged for at least `STALE_HEAD_MS` (2 hours), once per head. `onSharedFailure` raises its signal only for kind `shared`; both kinds enqueue a main verify under the same health guard. Tests cover the 9 Dec replay, the boundary on both sides of 2 hours, once per head, the no-fire cases and a head first seen after a restart.

## Decision-point inventory

One added trigger for an existing action (enqueue a main verify). It changes no verdict and no merge admission.

## 1. Over-block

None: nothing is refused. Cost: one main verify per qualifying head; the replay shows 16 in 12 days.

## 2. Under-block

A restart restarts the head's age, so a verify can come up to 2 hours later than it would have. A peer-imported record counts like a local one. A record on an older base is ignored.

## 3. Level-of-abstraction fit

The same watcher and the same enqueue path as the two-change trigger.

## 4. Signal vs authority compliance

No new signal. The verify's result is the authority, through main health's existing two-strike path.

## 4b. Judgment-point check

No LLM judgment. A deterministic age compare.

## 5. Interactions

enqueueMain dedupes against a queued or in-flight main verify of the same head. When the shared trigger has fired for a head, stale-head does not fire for it.

## 6. External surfaces

None new. The audit row `main-shared-failure` gains a `kind` field.

## 7. Multi-machine posture

It runs on the coordinator that records results. Each machine keeps its own head age in memory.

## 8. Rollback cost

Revert the commit. No state on disk.

## Screen

Turns screen mredmain2 on the Mini, tree 496db0ba (cars 1+2 on main ca599f69; code identical to 1af9a230): 'VERDICT: GREEN-FOCUSED: only the selected files ran and passed'; unit 16969/16972, int 124/126, e2e 88/91 (rest pending, 0 failed), tsc rc=0, lint rc=0 (Mini 09:17-09:25) (Turns f492055e).

## Class-Closure Declaration

The class is "main goes red with no merge, so the line never verifies main and reads healthy". With car 1 this closes it for two or more changes on a head. This car closes the one-change case after 2 hours on an unchanged head. Remaining member: a red that starts within 2 hours of a merge with one change in the line waits until the head is 2 hours old, a bound of 2 hours.

## Second-pass review

**Reviewer:** Increasing Throughput (echo-increasing-throughput, a peer session, not the author's subagent). CONCUR, message e083e8e0, harm-only, one round: "A stale-head result only queues the usual main verification; it does not emit the shared-failure alert or alter merge admission. A restart resets the age, delaying rather than accelerating the check."
