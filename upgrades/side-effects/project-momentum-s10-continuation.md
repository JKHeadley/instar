# Side-Effects Review — Project Momentum S10 (turn-end continuation receipts)

**Version / slug:** `project-momentum-s10-continuation`
**Date:** `2026-11-29`
**Author:** `echo (Project Momentum session)`
**Second-pass reviewer:** `Independent reviewer concurred with revised tree 1a8ceac7 on 2026-12-18`

**Change class:** capability — ladder: entry: projectMomentum.s10Continuation

## Summary of the change

This builds docs/specs/project-momentum-s10-continuation.md (converged and approved). It is stacked on S12b. It stays dark behind `projectMomentum.enabled` and a new version gate, `stateSync.projectMomentumS10`. The gate is open only when every pool machine advertises that capability alongside S12's and S12b's.

- **Receipts** (`MomentumWakeReceipt.ts`, `MomentumClaudeTurnReceipts.ts`, the extended `MomentumCodexTurnEnds.ts`). These read the session's own turn records and find exact delivery markers. A marker counts only after the capturing machine's own delivery row. The result is `received`, `none` or `unknown`, and `unknown` never makes a nudge go out sooner. A new `wake-receipt` record is written before the turn's freshness and stop record, and before the capture cursor commits.
- **Reservation** (`MomentumDeliveryReservation.ts`, wired in `projectMomentumS10Runtime.ts`). There is one durable, generation-numbered reservation per binding, on the machine that runs the session. Every automated nudge into an S10 binding goes through it. A new per-session injection lock covers inject, clear and respawn. The ledger also holds the input reads, the cancel rule, `outcome-unknown`, the capture-unavailable recovery, `held-unresolved` with agent repair, the takeover fence and the drain. A new replicated read model, `delivery-reservation`, lets other machines see it.
- **Chief of Staff** (`ChiefOfStaffStore.ts`, `ChiefOfStaffLoop.ts`, `ChiefOfStaffActionProtocol.ts`).
  - Restarts and redirects are refused with `momentum-outstanding` while a different delivery is held.
  - The fold returns `allowedBy`, and the claim persists it as `admittedBy`, which is signed only while the gate is open.
  - The progress-chained continuation is capped by `projectMomentum.chainedWakesPerDay` (default 24, clamped to [0, 48]) and kept outside the floor budget.
  - New lifecycle events: `chain-link`, `background-live`, `background-live-void`.
- **Continuation rules** (`MomentumContinuation.ts`, `MomentumS10.ts`). This adds the turn-end trigger with a rate-limited mesh nudge (`momentum-turn-end`), the background hold and the owner-turn hold (`projectMomentum.ownerTurnHoldMinutes`, default 5, clamped to [0, 30]), and the chain window with its skew band (`projectMomentum.chainSkewSeconds`, default 30, at least 5). It also adds the stall-to-next-step measure.
- **Send log** (`MomentumSendLog.ts`, an observer seam in `tmuxLiteralSend.ts`). This logs every whole send, attributes it to an observed turn, and audits the transcript prefixes.
- **Routes.**
  - New: `POST /work/projects/:key/momentum/stopgap-wake`, bearer only.
  - The enrolled listing now keeps draining bindings, as `{enabled, keys, bindings: [{key, mode}]}`.
  - `GET /work/projects/:key/momentum` gains `continuation`.

The Echo-home stopgap change (completion list item 12) is not in this repository. Its intended diff is at `.instar/state/handoffs/project-momentum/s10-stopgap-script.diff` in Echo's home, and it is not yet applied.

## Decision-point inventory

The spec's "Decision points touched" table is the inventory. All of its points are deterministic, from enumerable or external evidence. The two contested-cheap values (the chain cap, the owner-turn hold) are config values, dark behind the flag. S10 touches no judgment call. Whether to wake a stall at all stays the parent's judgment-candidate, unchanged.

## What changes with the flag off

Nothing behavioural. With `projectMomentum.enabled` off, the S10 runtime is not built. No reservation, receipt, send-log row or lifecycle event is written, and every Momentum path is S7's. The only always-on changes are inert:

- **The literal-send observer seam** in `src/core/tmuxLiteralSend.ts` (`noteLiteralSend`, `withLiteralSendSource`, `observeLiteralSends`). `SessionManager` calls `noteLiteralSend` once per whole send, and wraps inbound injects in a source tag. With no observer registered, `noteLiteralSend` returns at once. The tag is an `AsyncLocalStorage` scope that changes nothing about the send. A throwing observer is ignored.
- **Extra optional fields on Codex turn-end queue lines** (`turnId`, `turnSeq`, the scan) while Momentum is on. Older readers ignore them, and an older line without them is assessed exactly as before.
- **The S10 capability advert** (`projectMomentumS10` in `stateSyncReceive`). It is advertised only when this build receives the Project Momentum record kind, meaning the Momentum store is enabled.
- **New `CosRejectReason` union members:** `momentum-outstanding`, `turn-running`, `draining`, `reservation-unknown`, `stale-generation`. They are produced only by S10 paths.
- **New optional Chief of Staff lifecycle events** (`chain-link`, `background-live`, `background-live-void`). They are written only under the gate. Older builds store and ignore unknown events.
- **Pull request and CI readers** (`MomentumEvidenceReaders.ts`) now return an optional `eventAt`. The CI reader's jq filter now also selects `updated_at` (`{status,conclusion,updated_at}`). Fingerprints, states and terminal flags are unchanged, so existing callers see the same values.
- **New mesh command types** (`momentum-turn-end`, `momentum-stopgap`) in `MeshRpc.ts`, registered-peer class. The turn-end nudge carries only a conversation key and is never authority. The stopgap handler refuses when the feature is off on the receiving machine, or when that machine does not own the session.
- **`StuckInputSentinel`** gains `escalationFinished()` and a static `readPromptLine()`. Only S10 calls them.
- **The stopgap-wake route is mounted with the flag off too.** With no S10 runtime, it runs the legacy stopgap action. A wake for another machine's session goes out through the message router, as the script's own send did. An Enter or Tab press for another machine's session is forwarded over the mesh to the machine that owns it, whose handler runs the legacy press on its own pane. Parked and paused projects are refused. Nothing calls the route until the Echo-home diff is applied.
- **The enrolled listing** with the flag off and nothing draining is exactly `{enabled: false, keys: []}`, as before.

## 1. Over-block

- A reservation can hold a project's next step longer than S7 would. This happens while a delivery's outcome cannot be proven: input reads `unknown`, a capture gap, an unfenced takeover, or a drain. Each case has a bound that leads to a `held-unresolved` repair request, never to a silent wait. Holding costs time. A second nudge in one turn cannot be undone (spec, Fixed limits).
- The stopgap route refuses a key press for an S10 binding by design. A stuck wake there is the sentinel's and the repair path's job.

## 2. Under-block

- Messages from other sessions and agents (`/messages/send`, Threadline) are not reserved. They can share a turn with a nudge. They are still logged as `unreserved` sends, so `double-send` sees them (Known gap 5).
- A sender outside the server process is seen only through the transcript prefix audit (Known gap 9).

## 3. Level-of-abstraction fit

- The reservation sits at the session intake on the owning machine, the only place that can see the input box.
- The pacing change sits inside `foldProjectCheckState`, so the Chief of Staff stays the only pacing authority.
- The send log sits at the lowest send funnel. These are the places the spec names.

## 4. Signal vs authority

- Receipts, the send log, the stall measure and every new evidence reason are signals. They decide nothing on their own.
- Episode markers are evidence only. They are guessable, so they never change a delivery's state.
- Session-typed markers that come before their delivery row count for nothing.
- The authority is the owning machine's reservation ledger. Everything else only asks: the lease holder, the Chief of Staff holder's pre-check, and the replicated read model.
- `alreadyWoken` from the stopgap is honoured for an S10 binding only when the owning machine's ledger holds a delivery row for that episode.
- The stopgap route sets the delivery source itself, never from marker text.

## 5. Interactions

- **The Echo-home stopgap.** After the diff is applied, the script makes every wake and key press through `stopgap-wake`. With the flag off, the legacy path still reaches every machine: wakes go through the message router (the path the script's own send used), and key presses are forwarded over the mesh to the owning machine. One dependency remains: the forwarding uses the session router's mesh client, so a key press for another machine's session answers `409 session-not-on-this-machine` until that client is up after a restart. When the server is wholly unreachable the script takes no action at all, including its alarm note, which also goes through this server (Known gap 12 holds only in a partial outage).
- **The Chief of Staff loop** treats `momentum-outstanding` like `next-action-not-allowed`: it retries on the next cadence. A `turn-running` drop is recorded as `refused`, never as an attempt.
- **S12b fix wakes** into an S10 binding are reserved too, with source `momentum`.
- **Jobs and Projects** gets the §6 contract as a tracked brief (completion list item 15). Nothing dispatches into sessions today.

## 6. External surfaces

- Bearer-only routes: the new stopgap-wake route, the `continuation` field and the `bindings` field.
- The awareness entry `src/data/awareness/project-momentum-s10-continuation.md`.
- No owner-facing card. A stuck delivery is routed to the Chief of Staff session as a `cos-request` with cause `delivery-stuck`, and the `owner-card` validator refuses any card that traces back to one.

## 7. Multi-machine posture

Unified.

- The evidence and the ledgers stay where the session runs (`machine-local-justification: physical-file-locality`): the input box and the transcript exist only there.
- The reservation replicates as a read model, and `wake-receipt` rows replicate through the existing record kind.
- Lease moves re-mint the same deterministic id, and the owning machine returns the existing reservation.
- Planned session moves carry the reservation in the move handoff. Unplanned takeovers are fenced before anything is typed.
- The owning machine decides the mode and replicates it.
- Until every pool machine advertises `stateSync.projectMomentumS10`, no binding is in S10 mode. A mixed pool behaves exactly as S12b.

## 8. Rollback cost

- Turn `projectMomentum.enabled` off. Every S10 binding then drains: outstanding deliveries settle on the owning machine, and other nudges are refused `draining` meanwhile. Wait until `GET /work/projects/:key/momentum` shows no binding in mode `draining`, then roll the code back.
- A machine rolled back below S10 skips `wake-receipt` and `delivery-reservation` rows as `store-schema-rejected`. Its schema-reject count rises, which is expected, and the upgrade note names it. It ignores the new lifecycle events.
- Nothing is deleted. Reverting the commit removes the code, and the local ledgers under `project-momentum/reservations/`, `sends/` and `claude-cursors/` are simply no longer read.

## Failure modes

- **A stuck input box.** The sentinel's Enter escalation runs first, then `held-unresolved` and agent repair (clear on an exact match, otherwise respawn after re-queuing pending owner messages). It never becomes a restart or an owner card.
- **Unreadable input.** Three `unknown` reads become `held-unresolved` (`input-unreadable`). The reservation is kept throughout.
- **Lost capture.** After three read-spacings, the capture-unavailable recovery runs: respawn, then `outcome-unknown`. The intent settles `uncertain`. An owner message may be delivered twice rather than lost (Known gap 10).
- **A permanently unknown scan.** The delivery ends `outcome-unknown` on the no-respawn evidence rule, paced like `lost`.
- **An unfenced takeover.** Nothing is typed. After 10 minutes, a `delivery-stuck` request (`takeover-unfenced`) is raised.
- **A drain with the durable inbound queue off.** It waits on the repair path (Known gap 11).
- **A failed receipt write.** The assessment fails and the cursor waits. The existing five-try skip then writes freshness with `receiptScan: unknown`, and the delivery stays held.
- **A failed or timed-out chain baseline read.** No baseline is stored, the chain gives `chain-order-unknown`, and ordinary pacing applies.
- **The server unreachable for the stopgap.** After the Echo-home diff, the script takes no wake or key action and names each stuck composer it saw in its alarm note (Known gap 12).

## Known gap recorded by the build review

- **A paste tmux has received but not yet drawn** can be reached by the input-box clear. The clear runs only on an exact match of the stuck nudge, re-read inside the per-session injection lock just before its key presses, and those presses run synchronously, so no send from this server can come in between. A paste already accepted by tmux but not yet drawn is invisible to that read, so an owner message pasted in that instant could be cleared with the nudge. The window is a few milliseconds. It is recorded as Known gap 13 in the S10 spec.

## Second pass

Reviewer: an independent second-pass reviewer subagent with no author context. It read the working tree directly.

- **Read 1 (CONCERN).** The reviewer raised ten items:
  - marker carry on long nudges;
  - the respawn cap and incarnation;
  - the drain while the gate is closed;
  - takeover when the flag is off;
  - freshest-record freshness;
  - typed ids;
  - a replayed older stop;
  - the stall measure;
  - the ledger and repair details;
  - the R121 label.
- **Read 2 (CONCERN).** Items 2-10 were fixed. Item 1 was still open: marker carry ran on every long message. It is now conditioned on a reserved send scope. Nits were also fixed: takeoverOverdue is gated on active(), the requeue pick is saved before the respawn, and Known gap 13 is recorded.
- **Read 3 (CONCERN).** The requeue completion ran only inside respawnWithRequeue. It moved to a binding-level pendingRequeue, which is completed at the top of every guard pass and by a boot sweep.
- **Read 4 (CONCERN).** A crash during the respawn itself lost the owner messages. The boot sweep now requeues entries that still read `respawned:false`. The guard pass requeues and clears an entry older than 2 minutes when no respawn is in flight.
- **Read 5: Concur.**
- **Read 7: Concur.** This read was at 17:38 on 29 Nov, after the first full Laptop run (17:28) came back red: 17 of 1,280 unit tests failed. That run led to six code fixes:
  - R74: a wake-request with no open episode falls through to the idle-gated stall rule.
  - R79: only a complete receipt scan consumes a wake.
  - R81: the receipt-unknown evidence reason.
  - R113: queued_command prompts are read.
  - R118: first-look background tasks are counted from the closing turn only.
  - The feature-ladders entry now names its flag.

  The remaining failures were fixed as stale test expectations. The reviewer confirmed that each one keeps what its test proves, and that every wake stays bounded by MAX_WAKE_ATTEMPTS, the Chief of Staff floor and backoff caps, and the reservation.

## December 18 rebase onto 35bcb73b5a

The existing repair was replayed from the published owner-card prerequisite. The rebase keeps purpose review, pane confinement, message submission callbacks and the current evidence check. The continuation mode remains gated. The observer records an attempted write and cannot authorize one.

Independent review raised a concern on the initial tree. Accepting a queued wake could acknowledge delivery before the pane submitted it. The revised code refuses a busy pane and closes a deferred automation row instead of letting a later drain bypass the evidence check. It checks authority at the pane write and waits for the submission callback. An ambiguous failure retains the reservation for reconciliation. The surrounding shutdown and provenance checks still apply. A delayed failure can therefore postpone continuation until reconciliation.

The independent reviewer concurred with the revised delivery path on tree 2155860027d0ccf2580d052a7c2fef8570ffe1bc. This addendum is the only later difference. The review covered source and test changes. Full verification and publication checks remain pending. Historical traces do not authorize this revision.

## December 18 review renewal

An independent reviewer compared tree 73db746b with 8bb3a9fb and checked the three overlapping files, write-time guards and submission callbacks. The reviewer concurred. Replaying this change onto the release child 7ebf6d92 preserved all reviewed code and tests. This record updates the reviewer and change class. Runtime verification remains separate.

The reviewer also checked the revised escalation predicate on tree 1a8ceac7. It requires a record, sufficient attempts and a terminal state. Invalid counters cannot trigger escalation. The documentation removes internal identifiers and records related work. The repository fallback detector reports one finding on both main and this revision.
