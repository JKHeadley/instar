# Side-Effects Review — Group: Keeping the Main Branch Verified

**Version / slug:** group-local-verify-main-window

**Date:** 2026-12-19

**Author:** Throughput

**Second-pass reviewer:** Scaling the Test Line (non-author)

**Change class:** correction — corrects: observed: the coordinator started a replacement change with nine minutes left before main was due and merging later paused for overdue verification — surface: Local Verify scheduling

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Keeping the Main Branch Verified | local-verify-main-window.md | Studio focused checks and mock Pi |

## Decision points

While main is healthy, a ready main check gets the next free local slot when the older coverage clock reaches 45 minutes, when its age is unknown, or when an independent baseline is due. Competing local work gets a 65-minute estimate because the test selection is decided after startup. Even a change that may be quick can therefore wait behind main. A running check keeps its slot.

## Signal vs authority

Only normal verification and merge checks can accept a change. The scheduling decision grants no credit and changes no trust or merge rule.

## Multi-machine posture

Only the coordinator advances its independent coverage clock. A trusted full main pass from a peer can still advance pool coverage. A due local main check stays off peers. The machines must agree on verifier version and policy before sharing work.

## Rollback cost

To undo only this change, revert it and install matching verifier builds. Turning off the existing reservation also changes where ordinary work runs. Drain active dispatches before changing that policy.

## Seen before

- **Searched:** The routine main dispatch and preferred peer reviews in upgrades/side-effects.
- **Found:** On 2026-12-12, studio-routine-main-dispatch.md documented the five-minute grace and 65-minute budget. On 2026-12-19, local-verify-reserved-peer.md described how the coordinator assigns ordinary changes.
- **Differs:** This change protects the next local main start before optional waits and resumed changes.

## Second-pass review

**Reviewer:** Scaling the Test Line independently reviewed 1dce79d3 in message 788517b2. All 32 checks of the compiled scheduler with simulated inputs passed. The review confirmed the safety filters, both optional waits, resumed work, peer eligibility and the absence of preemption. Under sustained landings, a local-only retry may wait behind a ready main check because the 65-minute estimate exceeds the 45-minute target. This is source review only.

## Class-Closure Declaration

- **unbounded-self-action** — closure `guard`, enforced by `src/localVerify/LocalVerifyService.ts#reserveLocalMain`. The decision only selects an existing ready entry. The single local slot and existing remote exclusion prevent duplicates. It creates no timer, retries or child of its own. With no ready main entry it has no effect. tests/unit/localVerify/LocalVerifyService.test.ts covers resumed work, backoff and an active peer.
