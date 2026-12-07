# Side-Effects Review — member-loss planning probes peers inside the one-at-a-time lane

**Version / slug:** `graph-member-loss-probe-in-lane`
**Date:** `2026-12-07`
**Author:** `Echo (Small Failures)`
**Second-pass reviewer:** `independent subagent (see Second-pass review)`

## Summary of the change

`ConversationGraphDefault.assertMemberLossPlanningFresh` now runs its peer frontier probe (`synchronizeFrontiers`), and the foreign-negative-evidence check that reads it, inside `serialized()`. That is the same one-at-a-time owner lane the 10-second background upkeep uses for its own probe. The step is named `member-loss planning probe` for the slow-step log. The decisions made on the probe's outcomes (route-not-allowed, target-unprobed) are unchanged and still run after it.

Why (CMT-2786, Chief order eee69438): the member-loss planning check probed every peer outside the lane. An upkeep probe already in flight to the same peer (it has called `beginProbe` and awaits the `frontier` answer) is overtaken by the planning probe's `beginProbe`, which replaces the challenge. The first answer then fails verification, and the frontier writes a durable unverified-peer row for a peer that is healthy. The cause was proven in a test on the Mac Mini on 5 Dec 00:07 (`gdp-publish`), where the test-only fix was to stop background upkeep. This change removes the same overlap in production.

## Decision-point inventory

- No decision changes. Only the timing changes: the planning probe now waits for owner work already holding the lane, and work queued after it waits for it.

## 1. Over-block
None: nothing new is refused. A closed manager already refused owner work. Planning on a closed manager now fails with `graph-default-closed` before probing, instead of probing peers during shutdown.

## 2. Under-block
None.

## 3. Level-of-abstraction fit
The lane is the manager's existing mechanism for keeping owner steps apart, and the upkeep's probe already runs inside it. The planning probe joins the same lane rather than adding a second lock. This removes the overlap between planning and upkeep; the peer-forward path above is the one remaining source.

## 4. Signal vs authority compliance
No authority involved: the probe's verdict and the refusals built on it are unchanged.

## 5. Interactions
- **Latency:** a member-loss prepare, confirm or execute call now waits behind any owner step in progress (a save, the upkeep). Member loss usually happens while a peer is asleep or gone. One upkeep pass against such a peer can hold the lane for 10 s or more, since each peer call has a 5 s limit. The slow-step log names any step over the threshold.
- **Route timeout:** prepare and confirm await planning before answering, and they fell under the default 30 s request timeout. This change gives the four routes (`/conversation-graph/member-loss/{prepare,confirm}` and their `/mobile/` twins) a 90 s budget (`GRAPH_MEMBER_LOSS_ROUTE_TIMEOUT_MS`). Without it, the owner could get a 408 while the handler kept running. Execute runs in the background and has no route timeout.
- **Remaining overlap (not fixed here):** the peer `forward` handler runs `distribute` and then `compose` outside the lane, so its probe can still overlap upkeep or planning. It is not wrapped here, because holding the lane while answering a peer could make two machines wait on each other until their 5 s peer limits expire. Tracked as a follow-up under CMT-2786.
- **Deadlock check:** nothing inside the lane calls `assertMemberLossPlanningFresh`. Its only caller is `GraphOwnerMemberLossPlanning.context`, reached from the action service and from `GraphOwnerMemberLossExecution.run`, none of which runs inside `serialized()`. `installCompletedMemberLoss` is serialized but is called after planning returns, not around it.
- **Reads:** owner reads answered without waiting for the lane are unaffected.

## 6. Rollback
Revert the commit. No state or config migration.

## Second-pass review

**Reviewer:** independent general-purpose subagent (Claude Opus 5.5), one round, 2026-12-07, read-only (no tests run). Verdict: concurred with nits.

Its findings:
- No deadlock: the only caller, `GraphOwnerMemberLossPlanning.context`, is never reached from inside the lane.
- Upkeep's probe is inside the lane.
- The order test would fail on the old code.
- No other test fake or spy breaks.

Taken:
- The 30 s route timeout on prepare and confirm. It now has a 90 s override, with a test.
- The wording "can no longer collide" was too strong. It is narrowed, and the peer-forward path is named as the remaining overlap.
- The upgrade note now says the wait can be tens of seconds.

Not taken: wrapping the peer-forward handler in the lane. Holding the lane while answering a peer risks two machines waiting on each other; it is filed as a follow-up.
