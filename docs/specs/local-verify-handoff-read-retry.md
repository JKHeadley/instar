---
title: "Local Verify: one retry for a current-main merge hand-off that failed on a read"
slug: "local-verify-handoff-read-retry"
author: "echo"
parent-principle: "A Safeguard Must Leave a Benefit"
eli16-overview: "docs/specs/local-verify-handoff-read-retry.eli16.md"
tier: 2
supervision: tier0
status: "draft: written after the build (r1); not converged, not approved"
---
# One retry for a current-main merge hand-off that failed on a read

Status, stated plainly: this spec was written for revision r1, after the first build (preserved
commit 4ccdb83c), so that the change's trace names the spec it implements. It has NOT been through
spec convergence and carries no approval. The independent (non-author) verdict is pending.

## Problem

On 12 Dec 2026 #4661 was verified green on current main. Its merge hand-off failed on a GitHub read
(the live main read, while GitHub's branch settings reads were also failing). The watcher answered
`stacked-base-unreadable`, nothing was attempted, and the green waited for an ordinary watcher pass
that could not see the change. Settings recovered 82 seconds later. Separately, the service turned an
unreadable live main into "stale base" and asked for a whole new test run.

The first build kept such a green for one retry, but the retry waited while ANY verify was running,
starting or being dispatched. On 13 Dec a local main confirmation ran from 00:13:50 PT past 00:29:54,
so the kept green would have expired unoffered.

## Rules

1. **What is kept.** A current-main hand-off that failed before any merge attempt for one of these
   reasons keeps its green for one retry: `handoff-read-failed`, `current-base-pr-unreadable`,
   `current-base-main-unreadable`, `handoff-held:settings-unreadable`, `current-base-pins-changed`
   (the recheck read the same main, but main health or the credit generation changed). Nothing else
   is kept: a timeout, a thrown hand-off, anything after a spawn, every `refused:*`, a verified absent
   or ineligible PR, a moved base, and every policy or review hold.
2. **No new test run for a read error.** An unreadable main is never a moved main.
3. **Only a proven changed base follows stale-base repair.** If the merge hold, the lease or the
   service itself goes away while main is being read (initial read, stability read, or the
   pre-hand-off recheck), nothing about main is proven: the outcome is ownership loss
   (`merge-handoff-ownership-lost` / `current-base-ownership-lost`), no fresh verification is
   requested, no retry is kept, and only this hand-off's own hold is released (another owner's hold
   is never cleared). A watcher-reported `current-base-moved` (a valid main that differs) now asks
   for a fresh verification; before this change the same case came back as `stacked-base-moved`
   and nothing was requested. Ownership (running service, this hand-off's own hold, the same lease
   holder and epoch) is sampled after the final await of each step, immediately before acting, never
   before an await. Lost ownership wins over an unreadable, unchanged or moved main. The stacked
   hand-off follows the same rule (`stacked-ownership-lost`, no stacked repair) and otherwise keeps its
   own policy.
4. **Wake.** The next successful status reconciliation of that head (settings readable, no local-floor
   hold, success status) wakes it, if its reads began after the green was kept. Every such pass wakes
   it, so a recovery that raced the failure waits one pass at most.
5. **Concurrent verification.** A verify that is running, starting or being dispatched does not delay
   the retry, exactly as it does not delay the ordinary hand-off. The merge hold the re-offer opens
   keeps the next start behind the merge; the running check is never cancelled or delayed. A merge
   hold owned by another hand-off, a queue or verifier hold, an unhealthy main, an operator hold, a
   restore or a switched-off merge line still defers it (one audit line per reason).
6. **Budget and lifetime.** One extra attempt per PR and head across every transient cause, shared
   with the CI-context retry. Arming spends it, even if the kept green later expires, is evicted or is
   invalidated; nothing turns an ended entry into a second attempt. At most 16 wait, each for at most
   10 minutes. In memory only: a restart drops them.
7. **Visible endings.** Expiry, eviction, invalidation and exhaustion are audited with
   `outcome: left-for-watcher`, `dependsOn: complete-watcher-paging`, `budgetSpent: true`, and counted
   in `mergeLine.readRetryEnded` on GET /local-verify. After an ending, only the ordinary watcher can
   merge the green, and it can see it only once watcher discovery pages through every open PR (a
   separate change).
8. **Settings hold sampling.** The merge line samples the local-floor hold reason before and after
   each asynchronous read (status pass, status post, watcher). It names the outcome
   `handoff-held:settings-unreadable` only if some sample was `settings-unreadable` and the last one is
   still that or clear, and only for a pending or absent status or a `floor-actions` answer. A last
   sample naming another hold, a posted failure, and every review or policy refusal keep their own
   answers.
9. **Re-proof.** The retry re-offers through the ordinary hand-off: fresh live-main proof, lease,
   health, status read-back and every watcher and safe-merge gate.

## Not in scope

Watcher paging (a separate change). No public route, override or global tick.

## Tests

Unit (store, service replay of the 13 Dec timeline with a real parked main confirmation, competing
holds, start and dispatch races, ownership loss in each main read, endings), wiring (hold sampling),
status reconciler (wake rules), HTTP integration (kept retry and exhaustion over GET) and lifecycle
(production builders, HTTP 200, endings visible). r2 adds ownership races during each main read
(epoch or holder replaced while the read is pending, on an unchanged and a moved main, with an
unchanged-lease control), stacked ownership races, a moved-main replay that moves main and the PR
view together, and an unreadable-main case kept apart from the proven-stale table. Written; not yet run.

## Related work

[Exact merge hand-off](merge-line-exact-handoff.md) describes how the watcher selects the verified pull request. A retry uses that same path and shares the one-retry budget with unverifiable checks.
