# Side-Effects Review — main gone red without a merge raises an alert

**Version / slug:** `local-verify-main-shared-failure`
**Date:** `2026-12-09`
**Author:** `Echo (Small Failures)`
**Second-pass reviewer:** Increasing Throughput (echo-increasing-throughput), CONCUR (0ff190c9)

## Summary of the change

Spec: docs/specs/local-verify-main-shared-failure.md (Chief 2f74698e). New `src/localVerify/sharedFailureWatch.ts` (`SharedFailureWatch`). `LocalVerifyService` feeds it from the block that records a change's final failures for the likely-failing list. When two different changes on the current main head fail the same file, it audits `main-shared-failure`, raises `local-verify:main-shared-failure:<head12>`, and enqueues a main verify when health is healthy or an unknown-state suspect. `localVerifyWiring` makes that signal HIGH. `tests/unit/sharedFailureWatch.test.ts` replays 9 Dec and covers the no-fire cases.

## Decision-point inventory

One new trigger for an existing action (enqueue a main verify). It changes no verdict and no merge admission.

## 1. Over-block

None: nothing is refused. A false positive (two changes that each really broke the same file) spends one main verify. The journal replay shows 7 firings in 12 days.

## 2. Under-block

One change alone on a red main does not fire; the spec's "one-change case" section describes it and the next car that bounds it. A peer-imported record counts like a local one. A record on an older base is ignored.

## 3. Level-of-abstraction fit

It sits beside the likely-failing list, which already learns from the same final-failure records, and it drives the existing enqueueMain and signal paths.

## 4. Signal vs authority compliance

A signal plus a verify. The verify's result is the authority, through the existing main-health two-strike path.

## 4b. Judgment-point check

No LLM judgment. A deterministic count.

## 5. Interactions

enqueueMain's own dedupe applies: no second main verify if one is queued or in flight for that head. The watcher state is in memory and resets on head change and on restart. A restart costs at most a later firing.

## 6. External surfaces

One new attention-item key, HIGH priority.

## 7. Multi-machine posture

It runs on the coordinator that records results, the same place as the likely-failing list.

## 8. Rollback cost

Revert the commit. No state on disk.

## Screen

Turns screen mredmain on the Mini, tree e36966c7 on main ca599f69: 'VERDICT: GREEN-FOCUSED: only the selected files ran and passed'; unit 16967/16970, integration 124/126, e2e 88/91 (rest pending, 0 failed), node 1 (Turns 9cda79e0).

## Class-Closure Declaration

The class is "main goes red with no merge, so the line never verifies main and reads healthy". This closes it whenever two changes are in the line on that head. Remaining member: the one-change case, bounded only by the next merge or the second failure. The next car (built 9 Dec) starts a main verify when one change fails on a head unchanged for 2 hours.

## Second-pass review

**Reviewer:** Increasing Throughput (echo-increasing-throughput, a peer session, not the author's subagent). CONCUR, message 0ff190c9, harm-only, one round: "It only records final PR failures whose base equals the current main head, requires two different PRs to fail the same file, and fires once per head. The resulting action is a normal main verify and alert; merge admission is unchanged."
