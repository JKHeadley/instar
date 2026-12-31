---
title: "Deferred role restart after a self-lapse, plus lease-lapse attribution: Spec"
slug: "lease-lapse-deferred-role-restart"
author: "echo"
parent-principle: "Cross-Machine Coherence — One Agent, Robust Under Degraded Conditions"
eli16-overview: "lease-lapse-deferred-role-restart.eli16.md"
status: "converged"
approved: true
approved-by: "echo, after reading the convergence report, under Approval Only Where Required (no constitution or protected-list amendment); the fix itself was approved by the Chief of Staff on 2026-11-28 (messages e28792e5 and f55571b8: \"approved as the fix to build. Defer the role restart while no other machine holds the lease.\" and \"make the poller gate a hard precondition\")"
tier: 2
parent-spec: "docs/specs/lease-takeover-role-restart.md; related: docs/specs/role-restart-withdrawn (eli16), docs/specs/planned-restart-keeps-lead.md, docs/specs/lease-freshness-lapse-retry.md"
lessons-engaged:
  - "P20 Verify the State, Not Its Symbol: holdVerdict() answers why this machine is fenced (first check wins); it is not a classifier of who holds the lease. Takeover evidence is read separately (round-1 finding)."
  - "P14 / Close the Loop: the report readers that must consume lease-lapse.jsonl are handed off with an owner and a completion item (section 7)."
  - "P19 No Unbounded Loops: the deferral is bounded by the grace; the attribution writer keeps one episode open until 5 quiet minutes of holding, so a flap is one episode with counts, not a line every renew interval."
  - "incident 2026-06-02 (pull-loop demotion DoS): the pull loop still never demotes a solo holder; this spec does not touch that guard."
  - "role-restart-withdrawn (2026-11-20): this spec covers the case that withdraw cannot reach, a request consumed before the lease returns."
review-convergence: "2026-11-29T04:25:18.794Z"
review-iterations: 6
review-completed-at: "2026-11-29T04:25:18.794Z"
review-report: "docs/specs/reports/lease-lapse-deferred-role-restart-convergence.md"
cross-model-review: "codex-cli:gpt-6.2-astra"
single-run-completable: true
frontloaded-decisions: 7
cheap-to-change-tags: 0
contested-then-cleared: 11
amendment-2026-12-29: "The implementation update retires the extra wait and preserves lease diagnostics. The November review and approval cover only the original proposal. The December amendment has a separate review in the side-effects record."
related-work-review-sha256: 1aac3fba15f6a089cb2e208cf2e64ab632fe7c75ad6081cd6ba3b0d79ca0156d
---

# Deferred role restart after a self-lapse, plus lease-lapse attribution

## Implementation update for December 29, 2026

This revision retires the extra wait after a machine loses its own lease. The scheduler pauses on loss of authority. The ordinary role check can request a restart, subject to the existing fifteen-minute limit. That limit controls frequency. It does not cap the total number of restarts during a prolonged outage. A return to the original role cancels a waiting request.

The local lease log remains useful for diagnosis. Its size limit means that the available history varies with activity. The server logs a warning if it cannot append an entry. Losing a record never grants authority to run jobs or write data.

**Historical proposal.** The numbered sections below describe the November design. Its waiting periods, activation switch, health field, rollout criteria and retention estimates are historical. For current behavior, see the [overview](lease-lapse-deferred-role-restart.eli16.md).

## 1. Problem

### 1.1 How a lapse becomes restarts today

The serving lease has a 60 s TTL and renews every 30 s. A renewal counts only once a peer confirms it over the tunnel medium. Two paths turn a lapse into a demote:

- `tickLease` (every 120 s, `HEARTBEAT_CHECK_INTERVAL_MS`) calls `renew()`. If no renewal was confirmed for more than the TTL on the monotonic clock, `renew()` sets `suspended` (src/core/LeaseCoordinator.ts, the "self-suspended: renewal-confirmation lapse" branch; this is the only writer of `suspended`). `tickLease` then calls `reconcileRoleToLease('lease-tick')`, which sets standby. `holdVerdict()` then reports `suspended`. This is the path when peer confirmations fail.
- When the 30 s renew timer finds the lease already lapsed, it skips renewing ("lease renew skipped ... lapsed"). The next `tickLease` sees `holdsLease()` false, tries `acquireIfEligible()` (which clears `suspended`), and reconciles. If the acquire did not succeed, the role goes to standby with verdict `renewal-lapsed` or `not-current-holder`. This is the typical path after a long event-loop stall.

The roleChange handler pauses the scheduler. `reconcileRole` (src/commands/server.ts) then requests a planned role restart, because the role differs from the boot role. Its only gate is the 15-minute throttle (`ROLE_RESTART_MIN_INTERVAL_MS`). Nothing asks whether another machine holds the lease.

With no competitor, the next `tickLease`, up to 120 s later, re-acquires, or a late confirmation of the timed-out renewal lifts the suspension (`adoptLateRenewal`). The 5 s pull loop does not re-acquire a self-lapsed lease: its acquisition nudge depends on `peerTakeoverEligible()`, which returns false whenever the view's lease names this machine (src/core/LeaseCoordinator.ts). (lease-freshness-lapse-retry's "holds again on its 5 s pull tick" refers to that nudge on a peer-held lease.) The 2026-11-20 change (role-restart-withdrawn) withdraws a role restart that is still waiting by then, for example behind a running Local Verify. When nothing holds the request, the supervisor runs it within seconds, so the restart has already happened. The process then boots standby, re-acquires, and needs a second "took the lease" role restart, which the 15-minute throttle can hold.

### 1.2 What the evidence shows, and what it does not

Pipeline Strategy's table (lease-holds.py over the Studio's local-verify.jsonl, 22 to 28 Nov 2026) has 16 re-acquisition rows. 12 have a logged loss time. 14 rows had a foreign holder, and every named foreign holder was the Mini. Separately, the same script counts 10 main-hold episodes that began with a lease cause, totalling 1,165 minutes, against 915 minutes for real main failures.

Those 14 foreign-holder rows were real takeovers. This change still restarts for them, correctly. Applied to that week, it would have changed at most the 2 rows with no foreign holder. Its value is the regime since 18:11 PT on 2026-11-28: the Mini is observe-only, no machine can take over, and every lapse is a pure self-lapse that today costs a demote restart plus a reclaim restart for nothing. Expected effect in that regime (a projection from the code paths in section 1.1, not a measurement, since the regime has no baseline yet): 0 role-change restarts per self-lapse that re-acquires within the grace, against 1 to 2 today.

Attribution: only the 17:58 PT loss on 2026-11-28 has server-level evidence. Confirmation calls to the Mini and the M5 failed for about 70 s, the Studio's log was silent for 74 s, and the renew timer then logged "last confirmed renewal 69752ms ago". These are observations. They do not establish an event-loop stall as the cause. The other 11 logged losses cannot be attributed, because their server logs rotated away and nothing durable recorded the circumstances. That gap is the second problem this spec closes.

A candidate cause of the roughly 15-minute time away, the throttled reclaim restart, is being verified separately in the Post-Mortem cause write-up. It is not in scope here.

## 2. Design

### 2.1 Which demotes may defer

`reconcileRole` considers a deferral only when all of the following hold. Otherwise it behaves exactly as today:

1. The transition is awake (boot role) to standby, and its reason is `lease-tick`, the only reason `reconcileRoleToLease` gives for a demote caused by this machine's own fence. The coordinator passes the reason along with `roleChange` as an extra argument, which existing listeners ignore. Every other demote reason restarts as today: `lease-pull` (the pull loop demotes only on a superseding peer lease, which is takeover evidence), `lease-tick-observe-only`, `lease-tick-defer-preferred`, `handoff-yield`, `contested-relinquish`, and the heartbeat takeover path (`demoteToStandby`). Boot-time reasons (`lease-init*`) never produce a transition away from the boot role.
2. **Self-lapse with no takeover evidence**, decided from three separate reads taken from one `effectiveView()` sample by a new read-only `MultiMachineCoordinator.leaseLapseState()`:
   - `ownVerifiedLeaseAtEpoch`: the view's lease names this machine at the view epoch, is not the subject of a deliberate relinquish (neither `lease.released` nor a `relinquishGeneration` change since the last confirmed renewal, read through a new read-only accessor; on a `GitLeaseStore` with a remote, `forceLocalExpiry` does not change the view, so `lease.released` alone is not enough; the identity-not-provisioned branch of `acquireIfEligible` and a zombie relinquish must never defer), and its signature verifies (`fl.verifyLease`). Wall-clock expiry does not matter here, because a lapsed own lease is exactly the case being classified.
   - `foreignVerifiedHolder`: a verified lease naming another machine, either the view's selected lease or a live, unexpired same-epoch peer lease exposed by `observedByPeer()`, which the selected view can mask (planned-restart-keeps-lead section 2 step 4). Null when neither exists.
   - `higherEpochEvidence`: `higherEpochEvidence() > view.epoch`.

   It is a self-lapse when `ownVerifiedLeaseAtEpoch` is true, `foreignVerifiedHolder` is null, and `higherEpochEvidence` is false. The verdict (`suspended` from a renewal lapse, or `renewal-lapsed`) is recorded for attribution. It is not the decision input, because `holdVerdict()` reports the first fence check that answers and can hide higher-epoch evidence behind `suspended` or `renewal-lapsed`.
3. **No ungated actor built at an awake boot.** Some components are constructed only at an awake boot and have no live role gate. The hazard covers any such actor, inbound or outbound (pollers, timers, pushers, senders), not only ingress. The known one is Telegram server polling (`resolveTelegramStartupTopology` mode `server-polling`; `TelegramAdapter.poll()` has no role check). If any such component is active, deferring would leave a second inbound actor running beside a new holder, so the demote restarts as today. The set is an explicit allowlist in code (`AWAKE_BOOT_INGRESS_GATED`), naming each awake-boot component and its live gate. Telegram in lifeline-owned mode counts as gated only when `multiMachine.pollFollowsLease` resolves live (enabled through `resolveDevAgentGate` and not `dryRun`), evaluated by one shared helper, `resolvePollFollowsLeaseLive(config)`, which the existing handback chokepoint in server.ts also uses so the two cannot drift, because only then does the lifeline act on the standby poll intent that `reconcileRoleToLease` publishes on every reconcile; lease-takeover-role-restart requires the same. Otherwise lifeline-owned polling is treated as ungated and blocks deferral. The Threadline bridge is gated live by its `isOwner` check (src/threadline/TelegramBridge.ts). Slack, WhatsApp and iMessage must each be audited in the build and either listed with their gate or treated as ungated, which blocks deferral. Each listed gate also gets a behavioural unit test showing the component refuses to consume inbound work when this machine is not the owner, so an allowlist entry cannot outlive the gate it names. The allowlist test is a source scan over the boot scope of src/commands/server.ts. Every construction site gated on `coordinator.isAwake`, the derived `bootAwake`, a derived input such as `coordinatorAwake`, or a boot-time `coordinator.holdsLease()` read must carry an `// awake-boot-ingress: <entry>` marker naming an allowlist entry, or a `// awake-boot-ingress: none` marker for a component that is not an actor; each `none` entry in the allowlist file must state either its live role gate or why it is inert while fenced (for example, read-only or local-only), so a mislabel is a reviewed diff, not a silent comment. Adding an unmarked site fails the test.
4. `multiMachine.deferRoleRestartOnSelfLapse` resolves on (section 5). It is read at each deferral decision and each re-check, so turning it off ends a running deferral at the next re-check with a restart request, and needs no restart to take effect.
5. **Not holding at decision time.** `holdsLease()` is false in the same snapshot. If a late confirmation has already restored holding, there is nothing to defer: the controller reconciles the live role and applies today's restart decision to the result.

The ingress check reads the Telegram topology through a late-bound holder, because the topology is resolved later in boot than `reconcileRole` is defined. Until the holder is set, the check fails toward restart.

**Where the logic lives.** The eligibility rules, the re-check table and the grace timer go into a `RoleRestartDeferral` controller in src/core/roleFollowRestart.ts. The coordinator, scheduler, `requestRoleRestart`, the ingress-gate reader and the clock are all injected. `reconcileRole` in src/commands/server.ts delegates to it on every run. The coordinator exposes the controller's state to `getSyncStatus()` through an attach-provider, the same way `attachRopeHealthProvider` does. That gives the logic one testable home outside the `startServer` closure.

### 2.2 During a deferral

A deferral writes no restart request and no throttle stamp. It records `epochAtDefer` and starts its monotonic pause clock. The grace is a budget of paused time per episode: each deferral's paused duration is added to the episode's `pausedMsTotal`, and a re-lapse inside the same open episode continues spending the same budget instead of starting a fresh grace. A flapping lease therefore cannot keep the scheduler paused for longer than one grace in total without the restart path running, while two separate stalls a few minutes apart, each re-acquired at the next tick, both keep their no-restart outcome. The demote's own effects stay as they are today: role standby, read-only state, scheduler paused, heartbeat writer stopped, poll intent published as standby. The Threadline bridge is gated live by its `isOwner` check. The fence itself, a monotonic gap since the last confirmed renewal, keeps `holdsLease()` false until a clean re-acquire or a late confirmation of the timed-out renewal (`adoptLateRenewal`).

`reconcileRole` already runs every 60 s and on every roleChange (including the promote back to awake after a re-acquire). It deliberately does not run on `leaseEpochChange`: that event is emitted inside `acquireIfEligible`, before `tickLease` reconciles the role, so a run there would see this machine holding while still standby. While a deferral is active, the deferral check runs first, before today's same-as-boot branch, which would otherwise return early. Each run re-reads `leaseLapseState()` and applies this table, in order:

| state on re-check | action |
|---|---|
| 1. `foreignVerifiedHolder` set, or `higherEpochEvidence` true, or rule 3's ingress eligibility no longer holds (re-evaluated on every run), or this machine relinquished during the deferral (its `relinquishGeneration`, read through a new read-only accessor, changed since `epochAtDefer` was recorded, which covers stores where the released tombstone is never folded into the local view) | end the deferral and request the role restart now (subject to the existing throttle and Local Verify hold), resolution `failover-restart` (or `relinquished` for the tombstone) |
| 2. holding again and the role is back to the boot role (`coordinator.isAwake === bootAwake`), and every epoch above `epochAtDefer` up to the current one was this machine's own acquisition | end the deferral with no restart, resolution `reacquired` (or `late-confirmation` when no epoch moved) |
| 3. holding again and the role is back to the boot role, and the epoch advanced by more than this machine's own acquisitions | the gap is unexplained: most likely another holder came and went unseen, but the record cannot prove who held the missing epochs. The role is back to the boot role, so no restart is needed (lease-takeover-role-restart: returning to the boot role needs no restart; the request would be dropped by `requestRoleRestart`'s same-as-boot check anyway). End the deferral and record resolution `epoch-gap-unexplained` with `missingEpochCount` |
| 4. the episode's paused-time budget (`pausedMsTotal` plus the current deferral's paused time) has reached the grace, and rows 1 to 3 did not apply (not holding, or holding while the role is still standby) | for holding-while-standby, first run the role reconcile through a new public coordinator entry point and re-read. `reconcileRole` is single-flight, so the `roleChange` that reconcile emits may join the active call instead of running rows 2 and 3. The outer run therefore re-reads lease and role itself after the reconcile and settles the deferral directly through rows 2 and 3 if the role is back at boot, so the episode gets exactly one `resolved` line; if the role still differs from boot, or the machine is not holding, request the role restart, resolution `grace-restart` |
| 5. any other state: not holding (`suspended`, `renewal-lapsed`, `not-current-holder` with no foreign verified lease), or holding while the role is still standby (the tick's own reconcile finishes the promotion) | keep deferring. While a deferral is active, `reconcileRole` never falls through to today's restart-request path, so a clean re-acquire causes no `announceRestartRequested` and no lease-continuity episode |

Rows are checked in order, so the grace row is always reached before "keep deferring". Rows 2 and 3 take the same action and differ only in the recorded resolution; the acquisition count exists to label the episode honestly. For rows 2 and 3, `LeaseCoordinator` keeps the count of its own epoch-advancing acquisitions since the deferral began (`ownAcquisitionsSince(epochAtDefer)`). Only writes that advance the epoch count: the acquire loop in `acquireIfEligible`, the forced or contested epoch advance, owner decommission and the handoff consent paths. A same-epoch `renew()` from `acquireIfEligible` on an unexpired own lease, and `adoptLateRenewal`, move no epoch and are not counted. Each site has a test, because a missed site would produce a false `epoch-gap-unexplained`. On a store with no shared medium, a peer can hold the same epoch number, so there row 2 does not prove exclusivity; that tie stays with the existing contested-tie resolver, which this change does not touch. A deferral is clean when `currentEpoch − epochAtDefer` equals that count, which covers two own re-acquisitions between reconcile runs. It is `epoch-gap-unexplained` when the epoch advanced by more than this machine's own acquisitions.

Detection latency for a takeover: a merely observed peer lease raises no event, so a new foreign holder is seen at the next `reconcileRole` run, within 60 s of the new lease becoming visible in this machine's view. The grace is likewise applied on that cadence, so a grace restart is requested within the grace plus 60 s.

Jobs during the pause: a job that comes due while the scheduler is paused is skipped and recorded `paused` in the skip ledger. That is exactly today's behaviour while a role restart is throttled or held behind Local Verify, and this change keeps parity with it. It adds no catch-up. The existing missed-job routine catches up only jobs overdue by more than 1.5 intervals, and it reads the recent-promotion stamp, so reusing it here would misapply promotion catch-up to a window that was not a promotion. After a `epoch-gap-unexplained`, the interim holder may have run the same jobs, and a catch-up could run them twice. When the deferral ends, the roleChange handler resumes the scheduler as it does today. Parity with a restart holds here too: the boot-time missed-job routine catches up only jobs overdue by more than 1.5 intervals, which a job skipped during a pause of at most 15 minutes is not unless its interval is under about 10 to 30 minutes; those short-interval jobs simply run again at their next slot. The skip ledger and the episode's `resolved` line show what was skipped.

Grace: default 300 s. `multiMachine.deferredRoleRestartGraceMs`, read at boot, is clamped to [240 s, 15 min]. The lower bound guarantees at least one full `tickLease` re-acquire attempt after the fence trips, plus one that races the timer. The upper bound keeps a fenced, paused process from holding a mismatched boot build longer than the 15-minute throttle already tolerates between role restarts. The grace restart exists for the unexplained case: a process that cannot re-acquire for that long, with nobody else holding the lease, is in a state the restart path is the existing recovery for. Where the boot hold permits a survivor claim (takeover-ready-pool R1: `survivorMayHold`, `soloCaptainHold`, or a store with no shared medium), a boot can claim after its peers stay silent, so a restart can be a real recovery path even in a full outage, and the grace is not extended there.

Switch turned off while a deferral is running: the switch is read at each re-check, so the deferral ends at the next re-check with a restart request.

### 2.3 Lease-lapse attribution record

One episode is recorded per transition from holding to not holding, observed in the coordinator at its renew-tick and tick detection points, not in `reconcileRole`. Episodes re-arm when holding resumes, so a process that survives several lapses records each one. Lines go to `.instar/logs/lease-lapse.jsonl` through `JsonlStore` (`maxBytes` 900 KB with `checkEveryBytes` 8 KB, so the live segment stays under the files read route's 1 MiB cap; `keepSegments` 5; its own declared constant; `checkRotationNow()` runs when the store is constructed, so a segment cannot creep past the cap across many short-lived processes). Each line is a small synchronous append made immediately after the decision is computed, so an edge observed is an edge recorded even if the process exits next. It is wrapped so a write failure cannot affect the lease or the decision.

Episode lifecycle, append-only and immutable (a re-lapse inside an open episode starts a new deferral under the episode's existing grace deadline; the episode's `resolved` line carries the final resolution plus `deferralOutcomeCounts`, exact totals per outcome, and `deferralOutcomeSamples`, the first 5 and last 5 deferral outcomes): an `open` line is written at the first holding-to-not-holding edge. While the episode is open, each further edge (including a re-hold through a late confirmation, which needs no compare-and-swap) appends one compact `edge` line (`episodeId`, `ts`, `kind`: `lapse` or `hold`, under 200 bytes), so an observed edge is durable even if the process exits next, and updates `edgeCount` and `reopenCount`. The fastest flap is about two edges per 60 to 90 s (a re-hold through a late confirmation needs no compare-and-swap), which is roughly 400 to 600 KB a day; with `boot`, `open` and `resolved` lines (each under about 3 KB) added for repeated short episodes, the store keeps 5 segments (`keepSegments` 5, about 4.5 MB) to cover the 7-day review window even then. The episode closes, and exactly one `resolved` summary line is appended, when holding has continued for 5 quiet minutes (longer than the TTL plus a renew interval, the minimum spacing between a re-hold and the next lapse, so a flap stays one episode), or at a restart request, or at a grace restart. A steady flap is therefore one long episode with counts, not a line every 30 s. Every line carries `processId`, a UUID the writer mints when it is constructed, so it changes at every server start. (`state/boot.id` is not usable for this: it persists across restarts within a minor version, src/server/boot-id.ts.) The writer appends one `boot` line at each server start. An `open` line with no `resolved` line is `interrupted` when a later `boot` line carries a different `processId`, or when its `processId` differs from the current process's; otherwise it is `active`. Each line is under about 3 KB.

`open` line fields: `schemaVersion: 1`, `episodeId`, `ts`, `machineId`, `epoch`, `verdict`, `transitionReason`, `msSinceConfirmedRenewal`, `ttlMs`, `foreignVerifiedHolder`, `higherEpochEvidence`, and:

- `eventLoop`: `maxMs` and `maxWindowP99Ms` (the largest of the per-window p99 values; a true interval p99 cannot be derived from window summaries, so it is not claimed) over `[lastConfirmedRenewalAt − ttl, now]` from a bounded read-only ring added to `WriteAdmission`. The ring holds one entry per 5 s gauge window (`{atMs, maxMs, p99Ms}`), keeps 120 entries (10 min), and is filled at the existing sample point before the histogram resets. It is reached through a provider injected into the coordinator after WriteAdmission is constructed. The lookback is at most TTL plus one tick plus TTL, about 240 s, because detection happens no later than the tick after the fence, so 10 minutes of ring always covers it. The record also carries `eventLoopCoverage`: the end time of the last completed gauge window and any unsampled interval up to the write, because a stall delays both the detection and the 5 s gauge callback, so a missing window must never read as a calm loop. The field records why it is missing: `{status: 'disabled'}` when WriteAdmission is off (explicit `false`, or a conversation-graph witness or disabled storage, per `resolveWriteAdmissionGate`), and `{status: 'not-covered', ringStartAt}` if the window ever outruns the ring.
- `renewTimer`: the maximum gap between `leaseRenewTick` callbacks over the same window. This is new instrumentation: one monotonic timestamp per callback and a bounded max.
- `media`: per peer, `{lastOkAt, consecutiveFailures, lastErrorClass}` for the tunnel transport, recorded by `HttpLeaseTransport` on its existing broadcast and pull results and exposed read-only, bounded by the peer set. Plus one git entry `{lastOkAt, lastErrorClass}` from `GitLeaseStore`. `lastErrorClass` is an enumerated value (`timeout`, `refused`, `tls`, `http-4xx`, `http-5xx`, `unverified`, `other`), never a raw error message, so no URL, hostname or query string is written.
- `load`: `os.loadavg()` and the logical CPU count.
- `clockDeltaMs`: wall-clock elapsed minus monotonic elapsed since the last confirmed renewal. A large positive value points to host sleep or process suspension rather than an event-loop stall.

`resolved` line: `episodeId`, `ts`, `restart` (`none`: no restart was asked for; `deferred`: a deferral ran and ended without a restart; `immediate`: a restart request was published at once; `throttled`: a request was refused by the 15-minute throttle and left to the existing timer), `recoveryPath` (`new-epoch-acquire`, `same-epoch-renew` from `acquireIfEligible` on an unexpired own lease, or `late-confirmation` from `adoptLateRenewal`), `missingEpochCount` (for `epoch-gap-unexplained`: the epoch advance minus this machine's own acquisitions, with the own acquired epochs listed, at most 10), `resolution` (`no-demote`: the lease was held again before any demote; `reacquired`; `late-confirmation`; `failover-restart`; `relinquished`; `epoch-gap-unexplained`; `grace-restart`), `elapsedMs`, `reopenCount`, `acquireAttempts` (the first 10 and last 10 `{at, outcome}` entries from `acquireIfEligible` during the episode, plus `acquireAttemptTotal` and `acquireAttemptOutcomeCounts`; readers must not draw sequence conclusions from the omitted middle), `edgeCount`, and `ingressGate` (the allowlist snapshot at the deferral decision, showing each awake-boot ingress and its gate).

The record carries measurements and no cause label, is evidence only, and gates nothing. A short reading guide ships beside the format in the awareness entry. It describes which field patterns are consistent with a stall (high `eventLoop` max and a long `renewTimer` gap) and which with confirmation-path trouble (calm loop, failures on every peer's tunnel). It is guidance for a human reader, not a label. Unmeasurable fields are `null` and read as unknown.

### 2.4 Read surface and awareness

- Authenticated `/health` gains `multiMachine.syncStatus.deferredRoleRestart: { since, graceEndsAt, epochAtDefer } | null`, the sibling of the existing `pendingRestart`.
- A new awareness entry, `src/data/awareness/lease-lapse-deferred-restart.md`, tells the agent what a deferral is, where to read it (the /health field and lease-lapse.jsonl), and the reading guide. `server-restart-and-boot-readiness.md` gains one sentence: a role-change restart after a pure self-lapse waits up to the grace period.

## 3. Security and lease safety

The single-actor guarantee rests on the fence, not on the restart. This change touches only when the role restart happens, plus a read-only accessor.

1. **The deferred process never acts as holder.** A deferral begins only after the fence tripped. `holdsLease()` stays false until a clean `acquireIfEligible()` through the existing compare-and-swap and peer confirmation, or a late confirmation of the exact timed-out renewal. Both are today's recovery paths. The deferral adds no path back to holding.
2. **No ungated actor survives the demote.** Section 2.1 rule 3 refuses a deferral when any awake-boot ingress lacks a live role gate. The known case, Telegram server polling, would otherwise keep a second poller running beside a new holder.
3. **Global exclusivity is unchanged.** planned-restart-keeps-lead documents existing windows (a partition, an extended-expiry lease seen as held-by-live-peer) where a peer's eligibility or both sides' views lag. This change neither widens nor narrows them. It grants the deferred process no authority, and other machines acquire exactly as they do today.
4. **A real failover still restarts.** A verified foreign holder (including a same-epoch peer lease) or higher-epoch evidence ends the deferral with a restart request at the next `reconcileRole` run, within 60 s of becoming visible. A takeover that came and went before this machine re-acquired needs no restart, because the role is back at the boot role; it is recorded as `epoch-gap-unexplained`. If takeover evidence never arrives, the grace still requests the restart. All requests remain subject to the existing throttle and Local Verify hold, exactly like today's takeover restarts.
5. **Partitions.** A partition is exactly when an unseen takeover is most likely. A deferral during one is bounded by the configured grace (300 s by default, at most the 15-minute clamp), and it is acceptable only because the deferred process is fenced and the ingress gate holds throughout.
6. **Forged or replayed leases.** An unsigned, below-floor or replayed lease is never folded into the view (`acceptTunnelLease` checks signature, git epoch floor and nonce), so it neither extends nor ends a deferral. A validly signed lease from an enrolled peer that names itself ends the deferral with a restart, at most once per 15-minute throttle, which is today's exposure. Extending a deferral needs this machine's own verified lease, which a peer cannot forge. A peer that keeps Local Verify busy can delay a grace restart, as it can delay any role restart today.
7. **Boot after a deferred restart is unchanged.** The restart announcement extends the lease only for a current holder, and a deferred process is not one, so its boot goes through a normal acquire, not the lease-continuity window.

## 4. Tests

- **Unit** (`tests/unit/`):
  - `decideDemoteRestart` covers each row of the eligibility rules and the re-check table, including `suspended` from a renewal lapse deferring, `renewal-lapsed` deferring, higher-epoch evidence behind `renewal-lapsed` restarting, own re-acquisitions twice between checks staying clean, an epoch advance beyond own acquisitions recording `epoch-gap-unexplained` with no restart announcement and no request file, grace reached while still fenced restarting, grace reached while holding but still standby (a promotion that never arrives) reconciling and then restarting, `holding` at demote restarting, and a non-fence transition reason restarting.
  - `leaseLapseState()` reads one view sample.
  - The `AWAKE_BOOT_INGRESS_GATED` allowlist: `server-polling` blocks deferral, and a new awake-boot ingress without an entry fails the test.
  - The WriteAdmission ring is bounded and filled before reset.
  - The `HttpLeaseTransport` per-peer counters are bounded by the peer set and record enum error classes.
  - The attribution writer: one `open` per episode, edges inside an open episode bumping `edgeCount`, a lapse after 5 quiet minutes opening a new episode, the `resolved` line keyed by `episodeId`, no raw error text, and `JsonlStore` rotation.
- **Integration** (`tests/integration/`), on the in-memory lease fakes:
  - Both lapse paths (tick renew self-suspend, renew-timer skip) with no peer eligible: no `restart-requested.json` is written, and re-acquire ends the deferral with the scheduler resumed and skipped jobs recorded `paused`.
  - Named safety invariant: during a deferral `holdsLease()` is false and the scheduler stays paused. A second coordinator acquires, only it reports holding, and the first ends its deferral with a restart request.
  - Grace expiry requests a restart.
- **E2E** (`tests/e2e/`), modelled on `planned-restart-keeps-lead-boot-path.test.ts`. It uses a real `MultiMachineCoordinator` and `LeaseCoordinator` on `LocalLeaseStore`, a real `JobScheduler`, and the `RoleRestartDeferral` controller. Lapse means no request, then re-acquire. A foreign holder means a request. Grace expiry means a request. A released tombstone means a request. A feature-is-alive check reads `syncStatus.deferredRoleRestart` on the real authenticated `/health` route. A wiring scan shows server.ts builds the controller and calls it from `roleChange` and the 60 s timer, and asserts it is not called from `leaseEpochChange`. The wiring test `tests/e2e/role-restart-wiring.test.ts` gets updated anchors, because the added code moves `setInterval(reconcileRole, 60_000)` out of its current slice.
- **Live:** a recorded drill on a throwaway two-agent pair before merge, covering self-lapse with re-acquire within grace, a controlled takeover during a deferral, and the old machine's lifeline stopping its Telegram poll on demotion.
- **Flapping lease:** repeated lapse and re-hold inside one episode exhausts the episode's paused-time budget and requests the restart; two stalls 400 s apart, each re-acquired at the next tick, both end without a restart; `deferralOutcomeCounts` stays exact and the serialized `resolved` line stays bounded.
- **Ingress change during a deferral:** a `pollFollowsLease` or Telegram topology change that makes rule 3 fail while fenced ends the deferral with a restart request.
- **Single-flight grace reconcile:** grace expiry while holding-but-standby, driven through the real single-flight `reconcileRole` wrapper, settles in the outer run with exactly one outcome and no restart announcement.
- **Late confirmation before the decision:** holding already restored at decision time produces no deferral.
- **Delayed gauge after a stall:** both callback orders after a simulated stall record the unsampled interval, never a calm loop.
- **Live switch:** turning the switch off mid-deferral ends it at the next re-check.
- **Crash after open:** a crash after an `open` line followed by a lapse-free restart within the same minor version reads as `interrupted`.
- **Repeated cycles:** an integration test drives repeated lapse, grace restart and reboot cycles during a sustained all-peer outage and shows restart requests settling to at most one per 15-minute throttle window.
- **All-peer outage:** with every peer unreachable and no foreign evidence, the deferral reaches the grace and requests the restart at the default 300 s.
- **Relinquish during deferral:** a relinquish after the deferral began ends it with a restart request, on both `LocalLeaseStore` and a `GitLeaseStore` with a remote.
- **Clean re-acquire causes no restart side effects:** no `announceRestartRequested` call and no `beginPendingRestart` episode.

## 5. Rollout and observation

`multiMachine.deferRoleRestartOnSelfLapse` is resolved through `resolveDevAgentGate`: live on a development agent when omitted, dark on the fleet. It is registered in `DEV_GATED_FEATURES` with its justification, given a `COHERENCE_MANIFEST_EXCLUSIONS` entry (the setting describes one process's restart timing and has no cross-machine coherence meaning), and added to the `multiMachine` config types. It is not added to ConfigDefaults, and no `migrateConfig` step writes it, because the key must stay omitted for the gate to work. The grace default lives in code. The switch is read live at each deferral decision and re-check (`restartNeeded: false`); the grace setting is read at boot. An explicit `false` restores today's path byte for byte. The attribution record and the /health field ship on everywhere: they are evidence only and change no behaviour.

Before the build, the Studio's active awake-boot ingress is listed with its gates: Telegram mode (lifeline-owned, verified section 6), the resolved `pollFollowsLease` (live, verified section 6), Slack, WhatsApp and iMessage. That listing is a precondition for the development rung, reported the same way as the marker below. The development rung runs only where the machine is already designated `developmentAgent: true`. The build does not set that marker. It reads it on the Studio. If it is missing, the rung is reported as not running there and the designation is raised to the operator, because the marker is the operator's assignment of the machine's role, not something this rollout may manufacture.

## Decision points touched

| decision point | classification | detail |
|---|---|---|
| Whether a demote is a self-lapse eligible to defer | invariant; basis: irreversible-consequence; evidence: deferring through a real takeover would keep an awake-built process alive beside a new holder, which lease-takeover-role-restart exists to prevent; the inputs are three verified reads from one view sample and a closed list of fence transition reasons in src/core/MultiMachineCoordinator.ts | self-lapse only when own verified lease at the epoch, no verified foreign holder, no higher-epoch evidence, and a lease-fence transition reason |
| Ungated awake-boot ingress present | invariant; basis: irreversible-consequence; evidence: Telegram server polling has no role gate (TelegramAdapter.poll), so a deferral would run two inbound actors | no deferral; restart as today |
| Re-check during a deferral | invariant; basis: enumerable-domain; evidence: the re-check table enumerates holding with epoch continuity, holding with an epoch jump, foreign evidence, other non-holding, and grace, which together cover every leaseLapseState outcome | per the table in section 2.2 |
| Grace period before a deferred restart runs anyway | judgment-candidate | a deterministic rung, not a judgment point at each incident. Floor: clamp [240 s, 15 min]. The lower bound gives two lease ticks (HEARTBEAT_CHECK_INTERVAL_MS), so at least one re-acquire attempt is guaranteed after the fence. The upper bound is ROLE_RESTART_MIN_INTERVAL_MS, the mismatch the shipped throttle already tolerates. Conservative default 300 s, with no media-based extension (where the boot hold permits a survivor claim, takeover-ready-pool R1, a boot can claim on silence, so a restart can remain a recovery path). Fallback: the default when the config is invalid. Inside the floor the fence carries safety, so the value trades only recovery speed |
| Attribution log size | invariant; basis: external-constraint; evidence: the files read route caps files at 1 MiB (src/server/fileRoutes.ts maxFileSize 1_048_576), and JsonlStore checks size after the append every checkEveryBytes, so 900 KB segments with an 8 KB check stay readable; about 450 full records per segment against 16 lapses in a week; a worst-case flap writes 400 to 600 KB a day of compact edge lines, so 5 segments cover the 7-day review window | JsonlStore 900 KB x 5 |


## Multi-machine posture

- machine-local-justification: hardware-bound-resource — the deferral state is in-memory state of one running server process on one host, derived from the unified lease and this process's boot role; it holds nothing durable and ends at restart, so a replica would have no meaning elsewhere
- The deferral state is visible across machines proxied-on-read through each machine's authenticated `/health` (`multiMachine.syncStatus.deferredRoleRestart`). Today's reader of `syncStatus` is the `instar machines` command; the Post-Mortem readers query each machine's `/health` directly.
- The attribution log is written per machine, because each record is that machine's own view of its fence, event loop and media. It is proxied-on-read through the existing authenticated files read route, which its 900 KB segments fit.
- The lease itself is unchanged and unified (git compare-and-swap plus the tunnel medium).

## Frontloaded Decisions

1. Eligibility is decided from separate lease reads (own verified lease, foreign verified holder, higher-epoch evidence) plus the fence transition reason, not from `holdVerdict()`. Decided.
2. Rollout follows the maturation path: dev-gated (omitted means live on a development agent, dark on the fleet). The Chief of Staff approved the fix itself on 2026-11-28 (message e28792e5): "Clear answer: approved as the fix to build. Defer the role restart while no other machine holds the lease. Keep the scheduler pause on demote, which is the job-safety part." The rollout default is my own decision under the maturation standard, not theirs.
3. No deferral while any awake-boot ingress lacks a live role gate, starting with Telegram server polling. Decided.
4. Jobs that come due in the paused window are skipped and recorded, with parity to today's held-restart window. No new catch-up. Decided.
5. Grace default 300 s, clamped, read at boot. Decided.
6. Attribution: per-episode jsonl through JsonlStore with a schema version, new bounded instrumentation in WriteAdmission, HttpLeaseTransport and the renew timer, and no cause label. Decided.
7. Scope: lower-priority test workers, the Mini-only eligibility gap and the throttled reclaim restart are separate changes, owned by Post-Mortem. Decided.

## Open questions

*(none)*

## Maturation plan

- **dark-window:** the fleet stays dark (switch omitted means off) until graduation; development agents run it live from release.
- **test-agent-live:** the recorded two-agent drill in section 4 before merge.
- **dev-agent-live:** Echo's Studio, with developmentAgent confirmed true, for at least 7 days and until the sample minimum is met.
- **fleet:** the omitted-switch default flips to on in a later release, only after graduation.
- **graduation criterion:** the unit is the episode (lapses merged inside one episode are counted by its `edgeCount` and timed by its durable `edge` lines; interrupted episodes are counted and reported separately). On the Studio, at least 5 deferred episodes, each resolved with zero role-change restarts when it re-acquired within the grace; every grace-restart episode's `acquireAttempts` show only failed attempts in its window; the takeover arm proven by the drill, and any natural takeover with its restart requested within 60 s of visibility (request publication and consumption times reported separately, since the throttle and a Local Verify hold can delay them); every episode has an open and a resolved line, or is reported interrupted; and every deferred episode's `ingressGate` snapshot shows all awake-boot ingress gated.
- **ladder:** not applicable: the switch and the extra wait it controlled were removed in the December 2026 amendment, so nothing is left to graduate

## 6. Applicability, alternatives and sunset

- The Studio is a candidate, pending the rollout audit of its other ingress. At 20:10 PT on 2026-11-28 its lifeline process (pid 891) owned Telegram polling (`telegram-poll-owner.json` and `lifeline-poll-active.json` on the Studio), so the server runs send-only. Rule 3 also needs `pollFollowsLease` live: Stewardship read the Studio's config at 20:19 PT on 2026-11-28 (handoff 45d11976) as `multiMachine.pollFollowsLease.enabled: true`, `dryRun: false`, with `developmentAgent: true`, and its lifeline logs poll start and stop on lease changes. Every other active ingress (Slack, WhatsApp, iMessage) must also be gated; the rollout audit records that before the Studio counts as eligible. If the build finds any of these changed, the Studio's expected effect is zero and graduation moves to an eligible development agent. An older note (lease-freshness-lapse-retry, 2026-11-21) recorded server-owned polling. The build re-reads the resolved topology at rollout, and if it is ever `server-polling` the Studio's expected effect is zero and graduation moves to an eligible development agent.
- Rejected alternative, a fixed debounce on the restart request: it would delay real takeover restarts too, and it cannot distinguish a self-lapse from a takeover.
- Complementary, not a replacement: renewing at TTL/3 instead of TTL/2 (filed as fb-5422a875) would make lapses rarer. It does not change what a lapse costs once it happens, so the two compose.
- Rejected alternative, one immediate acquire attempt when the fence trips and a restart only if it fails: the fence trips precisely when peer confirmation is failing, so an immediate attempt mostly fails for the same reason. The deferral is that attempt, repeated on the existing tick cadence within a bound.
- Rejected alternative, keep the role awake on a self-lapse and pause the scheduler directly: the role is the published authority that ingress gates, the poll intent and the read-only state follow. Keeping it awake while fenced would leave the lifeline's poll intent awake beside a possible new holder.
- Composable, out of scope: an acquire attempt from the 30 s renew timer when it finds the lease lapsed would shorten the paused window on the stall path. It does not change what this spec decides and can follow separately.
- Rejected alternative, ship only the attribution record and wait for R5: R5 has no build date, and in the current observe-only regime each self-lapse costs one or two restarts and a main-line hold now. The deferral is small, dev-gated, and removed by R5.
- Relationship to takeover-ready-pool R5 (approved, not yet built): R5 removes restarts on role change altogether by building the scheduler at every boot. When R5 ships, this deferral has nothing left to defer and is removed in that change. That is its sunset. The attribution record stays.
- Coordination: open PR #3990 edits the same `reconcileRole` `.finally` block in src/commands/server.ts. Whichever merges second rebases; there is no design overlap.

## 7. Readers and handoffs

- Pipeline Strategy (echo-pipeline-strategy) owns lease-holds.py and its reports. Handoff on merge: join lease-lapse.jsonl episodes to its takeover table by time and epoch. Completion item: its first weekly table after release carries a resolution for each lapse. Post-Mortem tracks it under topic 145840 until that table exists.
- Post-Mortem compares the week after release against a baseline taken after 18:11 PT on 2026-11-28 and before release, so the Mini observe-only change is not credited to this one.

## Related work

```related-work-json
{
  "observedAt": "2026-12-30T02:12:58Z",
  "paths": [
    "src/core/roleFollowRestart.ts",
    "src/core/LeaseLapseRecorder.ts",
    "docs/specs/lease-lapse-deferred-role-restart.md"
  ],
  "keywords": [
    "self-lapse",
    "lease-lapse",
    "role restart"
  ],
  "mergedLookbackHours": 168,
  "sources": {
    "open-projects": {
      "coverage": "partial",
      "locator": "evidence:work-projects-20261230",
      "evidence": "Searched the project list for the lease and restart work.",
      "matches": [
        {
          "ref": "machine stewardship",
          "decision": "reuse",
          "reason": "Use the lease exercise and preserve lapse measurements."
        },
        {
          "ref": "simplification",
          "decision": "extend",
          "reason": "Retire only the inactive wait in the existing role handler."
        }
      ],
      "matchCount": 2,
      "limit": "Project titles and descriptions cannot establish every private work item."
    },
    "project-registry": {
      "coverage": "partial",
      "locator": "evidence:roster-20261230",
      "evidence": "Checked the roster for overlapping work.",
      "matches": [
        {
          "ref": "simplification",
          "decision": "reuse",
          "reason": "Keep one owner for this retirement."
        }
      ],
      "matchCount": 1,
      "limit": "The roster identifies projects, not changes inside each branch."
    },
    "open-specs": {
      "coverage": "partial",
      "locator": "repo:docs/specs",
      "evidence": "The claim check returned this design and two related designs.",
      "matches": [
        {
          "ref": "lease-lapse-deferred-role-restart",
          "decision": "extend",
          "reason": "Retire the wait while keeping the recorder."
        },
        {
          "ref": "lease-git-off-event-loop",
          "decision": "reuse",
          "reason": "Keep the lease diagnostics this design reads."
        },
        {
          "ref": "role-restart-withdrawn",
          "decision": "reuse",
          "reason": "Withdraw a waiting restart when the original role returns."
        }
      ],
      "matchCount": 3,
      "limit": "Keyword search of local design files."
    },
    "open-prs": {
      "coverage": "partial",
      "locator": "evidence:claim-check-20261230",
      "evidence": "The repository claim check returned no matching pull request for the three paths.",
      "matches": [],
      "matchCount": 0,
      "limit": "The check covers indexed paths and the returned pull requests. Other work can touch the shared server file."
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "locator": "evidence:claim-check-20261230",
      "evidence": "The repository claim check returned no matching pull request for the three paths.",
      "matches": [],
      "matchCount": 0,
      "limit": "The check covers indexed paths and the returned pull requests. Other work can touch the shared server file."
    }
  }
}
```
