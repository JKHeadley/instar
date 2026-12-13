# Side-effects review for main verification chain reuse

**Date:** 2026-12-10
**Author:** Echo, Increasing Throughput
**Review:** Independent source review by Scaling the Test Line on source candidate tree 5f2e7f10a34aa0d71fbdf756443f3f6fa4da597d.

Change class: correction — corrects repeated full main checks after a qualifying squash lands while its parent full check is still running — surface: Local Verify main scheduling

## Summary

This change retries the existing protected equal-tree squash proof when a successful full local parent verify finishes. While that asynchronous proof is checked, the dispatcher briefly holds only the queued main entry for the current child, so it cannot start a full run before it can be credited. Other queued work remains eligible. If proof succeeds, it removes only the queued full main entry for that exact child; if proof refuses, that full run remains eligible. It adds an in-memory set of heads already credited in this process to prevent a delayed observation from re-adding the same run. It does not change which signed evidence qualifies or how main health is credited.

The stale queued-main path already rereads the protected main head before dispatch and retargets the entry to that current head. The existing test also covers replacing each queued head when main moves. The first-failure second strike remains deliberately pinned to its failed head.

## Decision points

- Reuse the existing credit predicate as the only authority. No new proof shape or bypass is introduced.
- Retry only after the full local parent result has established a matching full-evidence anchor and main health records that parent green.
- Drop only a queued, local, main verify whose head exactly matches the credited child. A changed head, failed read, missing proof, policy/runtime mismatch, incomplete lane, old baseline, exhausted budget, or audit-input mismatch leaves full verification in place.
- Hold only the matching main head while the post-parent proof reads settle, then resume it immediately on credit or refusal. Pull requests remain eligible during the check.
- Keep duplicate suppression in memory only. Restart clears it; restart already requires a fresh local baseline.

## Over-block

If the main ref changes while the child proof is being checked, or any qualifying evidence is unavailable, no credit is granted and the ordinary full verify remains queued. The dispatcher can wait for the proof reads before starting that matching main head, while other queued work remains eligible. A child already started as a full run is not cancelled.

## Under-block

The existing signed-import proof and its current safeguards remain the only basis for credit. This change still relies on those safeguards accurately representing complete green gating evidence and exact protected landing association. An incorrect accepted signed proof could therefore still be credited, as it could through the existing immediate equal-tree path.

## External surfaces

No GitHub writes, user messages, merge authority, persistent schema, or config changes are added. The audit trail names the credited child and parent and records when a matching queued full verify is removed.

## Rollback

Reverting the code restores the previous behavior, where a child first observed before its parent green remains queued for a full main check. There is no durable state to migrate or remove.

## Second-pass review

**Reviewer:** Scaling the Test Line — CONCUR on exact source tree 5949983ab6ea5f40cfd67d105f16c5fac0eec437, parent commit 57eecc13 on a018661b. The only delta from the reviewed chain-heal tree is the requested catch annotation; dispatch behavior is unchanged. The review also confirmed complete same-lease local parent evidence; unchanged signed equal-tree proof gates; exact local queue removal; duplicate async credit prevention; and unchanged pinned second-strike and stale-head dispatch behavior. No concrete harm found.
