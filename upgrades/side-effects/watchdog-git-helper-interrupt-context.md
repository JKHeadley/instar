# Side-Effects Review — watchdog records the push context of a Git helper it interrupts

**Version / slug:** `watchdog-git-helper-interrupt-context`
**Date:** `2026-12-06`
**Author:** `Echo (Small Failures)`
**Second-pass reviewer:** `independent subagent, concurred with nits (see Second-pass review)`

## Summary of the change

`src/monitoring/SessionWatchdog.ts`: when the stuck process chosen for interruption is Git's HTTPS helper, the escalation state and the intervention event carry a new optional `gitTransport` block. It holds:
- `underPush`: the helper's parent is `git push`, directly or through `git remote-https`;
- `prePushHook`: whether a pre-push hook was a live sibling in the snapshot used for the decision;
- `lastHookCpu`: the hook's CPU verdict at the last poll that saw a hook beside this helper;
- `msSinceHookSeen`: how long ago that was.

A new private map `transportHookSeen` (helper PID -> {at, cpu}) is written inside `activePushWaits`, right after the hook's CPU verdict is computed and before that verdict is used. It is pruned with the other per-PID maps when the PID exits.

Why: CMT-2810. From 24 Nov to 5 Dec the watchdog interrupted Git's helper 12 times on Echo (21 rows in `.instar/watchdog-interventions.jsonl`; most interruptions are written twice), two of them after fix #3776. The existing records hold only the helper's age, so they cannot show whether a case was an idle hook, a hook that had just finished, or a plain fetch. A behaviour change was proposed and deliberately NOT made: #3776's tests assert the current verdicts on purpose (a flat-CPU hook returns the helper to the judge; protection does not stick after the hook exits), and one unclassified case is not enough evidence to reverse that. This records the evidence first.

## Decision-point inventory

None changed. `activePushWaits` returns the same set as before; the map write has no effect on any verdict. `describeGitTransport` is called only after the interruption decision and `liveTransportWait` recheck, and its result is only stored.

## 1. Over-block
None: no verdict changes.

## 2. Under-block
None: no verdict changes.

## 3. Level-of-abstraction fit
The context is computed where the live process snapshot is in hand (the same place `stuckCommandKind` is decided), and stored on the existing event, beside `stuckElapsedMs`.

## 4. Signal vs authority compliance
Pure signal: recorded, never consulted.

## 5. Interactions
- `transportHookSeen` adds one map entry per Git helper seen beside a hook, removed when the helper exits. Bounded by live processes.
- The JSONL row (`watchdog-interventions.jsonl`) gains an optional key. Existing readers of that file read named fields, so an extra optional key changes nothing for them.
- `observeTestRunnerProgress` is not called any extra time.

## 6. Rollback
Revert the commit. Rows already written keep the extra key harmlessly.

## Second-pass review

**Reviewer:** independent general-purpose subagent (Claude Opus 5.5), one round, 2026-12-06, read-only (no tests run), concurred with nits.

Its findings:
- No verdict changes. The map write reuses the CPU verdict already computed, so `observeTestRunnerProgress` is not called an extra time. `describeGitTransport` is read only after `liveTransportWait`, and only stored.
- The map is bounded and pruned. The prune runs only on polls that do not escalate, like the other per-PID maps.
- `gitTransportPush` matches `prePushHookForTransport`, including the `git remote-https` intermediate parent.
- The block carries through every escalation level. It is frozen at the first SIGINT, so later rows repeat that `msSinceHookSeen`. That was accepted: a later level is the same episode.
- It traced all five new tests as passing, with no existing test affected.

Nits, all taken:
- The field comments now say which snapshot `prePushHook` comes from, and that `lastHookCpu` may come from the fresher pre-interrupt read.
- The upgrade note lists the "unreadable" CPU state.
- The date is corrected.
- It had not verified the "21 interruptions" figure. On recount, 21 is log rows and the distinct interruptions number 12; both notes are corrected.
