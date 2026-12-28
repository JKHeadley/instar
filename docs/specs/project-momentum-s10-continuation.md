---
eli16-overview: docs/specs/project-momentum-s10-continuation.eli16.md
tier: 2
title: "Project Momentum S10: turn-end continuation receipts"
slug: project-momentum-s10-continuation
status: converged and approved (round 6 cap, post-cap resolution 2)
author: echo (Project Momentum session)
owner-source: ["Project Momentum conversation, 2026-11-28 17:35 PT (01:35:59Z), the owner's whole reply: \"Yes\". It answered decision page (17:07 PT), whose question was: \"Should we go ahead with this direction?\" and whose summary read, in part: \"keep jobs and projects separate, and add a third kind, a \"standing project\", for responsibilities that never finish, like Machine Stewardship. Alongside it: one project list instead of two (today they share only 5 of their projects), a check that stops new duplicates, and project sessions that keep going on their own.\""]
agent-agreements: ["Chief of Staff ruling, 2026-11-28 21:14 PT: turn-end continuation is one mechanism, owned by Project Momentum", "Jobs and Projects, 2026-11-28 21:19 PT: Momentum's capture reads a continuation disposition only after the receipt commit is durable", "Jobs and Projects, 2026-11-29 07:16 PT (CMT-2423): Momentum owns the transport and the decision; Codex turn ends come from the rollout through S7's capture; PR 3817's replaced Codex Stop hook and managed Stop route are not carried; only the receipt idea of ManagedCodexStopReceipt is salvaged; project dispatch and round-candidate selection stay with Jobs and Projects; PR 3817 closes", "Jobs and Projects, 2026-11-29 09:44 PT: (1) the separate continuation flag and its fleet-qualification gate are retired, and S10 has its own projectMomentumS10 gate; (2) nothing on main injects dispatches into sessions today (ProjectRoundRunner has no session, nudge or wake code); if dispatch returns it must carry the Momentum episode marker and claim the attempt first", "Chief of Staff ruling, 2026-11-29 09:48 PT: the owner's Yes answered decision page, which approved a direction, not a mechanism; this spec's reading is an implementation choice inside that direction, so no new owner card is needed. In that reading the session decides through the records it already writes, Momentum acts at the turn end with no 30-minute wait, nothing parses free text, and the stall-to-next-step measurement runs; the measurement is what proves the 30-minute gap is gone"]
parent-principle: "Close the Loop"
parent-standards: ["Structure > Willpower", "Judgment Within Floors", "Signal vs Authority", "Verify the State, Not Its Symbol"]
builds-on: ["docs/specs/project-momentum-registry-additions.md (§5.3 'A wake is checked back on', 'Exactly one wake' and 'Backoff', §6 'As built (S6)' and 'As built (S7)')", "docs/specs/project-momentum-s12-states.md (§7 the repeat-wake floor, the version-gate pattern)", "src/core/MomentumCaptureService.ts (MomentumCaptureService.assess, MomentumWakeService.tick check-back)", "src/core/ChiefOfStaffStore.ts (foldProjectCheckState: the restart backoff and the S12a floor; COS_LIFECYCLE_EVENTS)", "src/core/ChiefOfStaffLoop.ts (the stalled/drifting restart and redirect claims; clampMomentumPacing)", "src/core/ChiefOfStaffActionProtocol.ts (pre-execution refusals)", "src/core/MomentumTurnEndQueue.ts", "src/core/MomentumCodexTurnEnds.ts (CodexRolloutTailer)", "src/core/MomentumRolloutLookup.ts", "src/server/projectMomentumCaptureRuntime.ts (subscribeStop, leasePass)", "src/server/projectMomentumCodexCapture.ts", "src/server/projectMomentumStopgapRoutes.ts (wake-request, alreadyWoken)", "src/core/MomentumStall.ts (WakeIntent, mintWake, wakeIntentId)", "src/core/MomentumWakeLedger.ts (wakeMarkers, gateInject)", "src/core/ProjectMomentumRecords.ts (WRITERS_BY_TYPE, validateServerCaptureBody, the S12 version-gate pattern, the receive validator)", "src/core/ReplicatedPeerStreamReader.ts (a store-schema-rejected row is skipped)", "src/core/CodexComposerAdapter.ts (observeCodexComposerFrame) and src/core/StuckInputSentinel.ts (the Claude prompt-line reader)", "src/core/CodexDeliveryObserver.ts (the task_started/task_complete envelope as the turn authority for response_item user messages)", "branch salvage/managed-codex-stop-receipt @ f1fcab80bb (src/core/ManagedCodexStopReceipt.ts, tests/unit/managed-codex-stop-receipt.test.ts, unmodified from PR 3817)"]
amends: "docs/specs/project-momentum-registry-additions.md §5.3 (the check-back, 'Exactly one wake', the wake pass trigger, and Backoff by the progress-chained continuation) and docs/specs/project-momentum-s12-states.md §7 (the chain beside the floor) and §6 (adds 'As built (S10)'); supersedes the S10 part of .instar/state/handoffs/project-momentum/turn-end-continuation-design-note.md (28 Nov 21:20)"
approved: true
approved-by: "echo (Project Momentum session), 2026-11-29 11:16 PT, after reading the convergence report: converged at the round-6 cap with post-cap resolutions 1 and 2, verification reads CONVERGED-OK at 11:07 and 11:10 PT. Agent approval under 2.0 Rule 82: no constitution or CODEOWNERS path is amended. The Chief of Staff ruled on 29 Nov at 09:48 PT that no new owner card is needed, citing the November 28 decision and reply."
review-convergence: "2026-11-29T19:15:08.441Z"
review-iterations: 6
related-work-review-sha256: 83a1274383ce2a171412f7df277f7341ca8a142f5184e89fdf16227c999ad396
review-completed-at: "2026-11-29T19:15:08.441Z"
review-report: "docs/specs/reports/project-momentum-s10-continuation-convergence.md"
cross-model-review: "codex-cli:gpt-6.2-astra"
---

# Project Momentum S10: turn-end continuation receipts

## Review history

**Final precision fixes** (second verification read, CONVERGED-OK, two precision items):

| Finding | Where | Fix |
|---|---|---|
| V2-1: the v-1 rationale overstated the short-turn case | §7.2, Known gap 1, ELI16 | A productive turn shorter than 60 seconds falls back to ordinary pacing. That can mean the 1-hour floor when it lands within an hour of the last attempt. The rationale no longer says the stop is "handled at once". It is assessed at once, and its send waits for ordinary pacing. This case is added to Known gap 1, and the ELI16 line no longer says "within seconds" for it. |
| V2-2: the server-unreachable case for unwatched projects | §6, Known gap 12, R122 | With the server unreachable, the stopgap now presses no key for any project. That includes the general Codex stuck-composer Enter press in `project-wall-idle-check.py`, which today fires for any Codex session. The alarm note to the Chief of Staff names each stuck composer it saw (session, machine, idle minutes), so the Machine Steward can repair it at once. New Known gap 12 and replay case R122. |

**Post-cap resolution 2** (verification reads of the post-cap text). The internal read came back CONVERGED-OK with 3 precision items and one overclaim on the ELI16 page. The GPT read raised 4 design findings. Each is fixed in place, minimally and locally.

| Finding | Where | Fix |
|---|---|---|
| GPT v-1: R95 cannot pass against the ε band | §7.2, R95 | The ε band is kept. A productive turn shorter than 60 seconds (2ε) therefore gets ordinary pacing. That is acceptable, because its next stall is itself a turn end and is handled at once, with no wait from the chain rule. R95 now tests episode identity, with a stubbed clock, separately from chain admission. |
| GPT v-2: the intake can override a correct `working` reading | §4.1, R95c | Before the freshest-record rule overrides a `working` screen, the intake samples the rollout or transcript end and catches capture up through it. A newer record found there, such as an unread `task_started`, means the session is working, and the drop applies. R95c adds the unread `task_started` case. |
| GPT v-3: the respawn re-queue can pick consumed `queued_command` input | §4.1, R113 | Before re-queuing, each owner message's id is reconciled against the prompt and `queued_command` records captured through the sampled offset. A message already consumed is not re-queued. R113 adds one consumed and one pending owner message in the same turn. |
| GPT v-4: enrollment can race a direct keypress | §6, R120 | Every stopgap action, for every project, goes through the owning intake. Unenrolled projects get the legacy behaviour, selected there. The script never acts directly. R120 replays enrollment between the list fetch and the keypress while a Momentum delivery is held. |
| Internal v-1: the enrolled-list shape | §4.3 | The response carries `enabled: true` while anything is draining, and a `mode` on each binding. |
| Internal v-2: the `queued-mid-turn` window start | §7.2 | For a `queued-mid-turn` receipt, the window's lower bound is `max(delivering, markerAt)` + ε. |
| Internal v-3: a drain with the durable queue off | Known gaps, R121 | New Known gap 11 and replay case R121, bounded by the repair request. |
| Internal v-4: ELI16 overclaim | ELI16 | "can never get stuck" is replaced by "a stuck switch-off becomes a repair job". |

**Post-cap resolution** (reviews of round 6: GPT, 4 design findings; internal, 1 design and 6 precision findings). Round 6 was the review cap and did not converge. Each remaining finding is fixed in place below, the same way S11 converged. A verification read follows. The round-6 text is kept at `s10-round6.md` in the review scratchpad.

| Finding | Where | Fix |
|---|---|---|
| GPT r6-1: consecutive turns can reuse a consumed wake id | §1, §5, F7 | In S10, an episode's identity is `sha256(bindingKey ‖ triggeringTurnId)`, not the idle-start minute. Two stops in the same minute get two keys. A replayed stop gets the same key and id, so `reserve` returns `consumed` and sends nothing. S7 keeps the minute key. R95 runs both stops in one calendar minute plus a replayed stop: 2 sends in total. |
| GPT r6-2 / internal P5: the chain window admits changes from before the delivery | §4.1, §7.2 | The changed source's event time must fall strictly inside (`delivering` + ε, `turnEndAt` − ε), with skew tolerance ε = 30 s. A change inside the skew band, or with no event time, is unordered, and ordinary pacing applies. R115 adds a CI run that completes between the baseline read and the `delivering` row. |
| GPT r6-3: losing the rollout can block a drain for good | §4.1, §4.3 | A capture-unavailable recovery. After 3 read-spacings without readable capture, a non-terminal reservation becomes `held-unresolved` with the sub-cause `capture-unavailable`. The old incarnation is retired by a respawn, pending owner input is kept under the P1 rules, and the delivery settles `outcome-unknown` (the intent settles `uncertain`). R119 replays a permanent rollout loss during a drain. |
| GPT r6-4: flag-off can bypass the drain | §4.3, §6 | `GET /work/projects/momentum/enrolled` keeps draining bindings listed, with mode `draining`, until they settle. It returns an empty list only when no binding is draining, with the flag off as well. R107 adds an enrollment refresh after flag-off and asserts zero direct keystrokes. |
| Internal D1: the intake's `turn-running` drop undoes the immediate continuation | §4.1, §5 | The freshest-record rule also applies at the intake: when the newest record for the session is the delivery's triggering turn end, it outranks a `working` screen reading. A `turn-running` cancel settles at once, and `tickOne` re-runs after a 20-second recheck. R95c. |
| Internal P2: "after a respawn" wording | §4.3, F14 | Both now state the no-respawn evidence rule. |
| Internal P3: a respawn can deliver an owner message twice | §4.1 | Before owner messages are picked, capture must reach a freshly sampled end offset, so messages already consumed in a turn are not re-sent. The one exception is the capture-unavailable case, stated in Known gap 10. |
| Internal P4: `chain-link` durability | §7.2 | `chain-link` is written, and must be durable, before `tickOne` runs. A `chain-link` arriving later by replication marks the key dirty. |
| Internal P6: wording | §4.1 | The cancel rule says "three more things". The check-back preamble covers immediate settlement on a receipt. |
| Internal P7: decision table gaps | Decision points | The background hold gets basis external-constraint. The Release row adds `outcome-unknown` and the sampled offset. New rows for the uncertain settlement, the new episode after a consumed wake (5-minute filter S7-only), and the stopgap mode chosen at execution. |


**Round 6** (reviews of round 5: GPT, 5 design findings; internal, 1 design and 8 precision findings). The round-5 text is kept at `s10-round5.md` in the review scratchpad. This is the last round under the cap. Each change is limited to what its finding needs.

| Finding | Where | What changed |
|---|---|---|
| GPT r5-1: a stale mode in the stopgap bypasses the reservation | §6 | Every stopgap action for an enrolled project goes to the owning intake, in either mode. That includes its wake and its Enter or Tab press. The intake picks S7 or S10 behaviour when it executes. In S7 it does what the script does today. The script never acts on a mode it read earlier. R112 is revised, and R116 covers a promotion between the mode read and the send. |
| GPT r5-2: an empty queue can hide an unread turn | §4.1 | Before any cancel, the owning machine samples the transcript or rollout end after the second idle read. It requires capture and assessment through that offset. R117 covers the stalled poller. |
| GPT r5-3: an immediate continuation conflicts with two timing rules | §4.1, §5, §7.3 | A backed receipt settles its wake at once, from the turn-end trigger, without waiting for `checkBackAt`. The ledger's 5-minute same-episode filter (`EPISODE_WINDOW_MS`) applies to S7 bindings only. In S10, a turn that ends with runnable work after a consumed wake opens a new episode. R95 now asserts two real pane sends across two short turns. |
| GPT r5-4: the progress window has no upper bound | §7.2 | The chain also needs evidence that places the change at or before `turnEndAt`: the source's own event time. Where that time is unknown, ordinary pacing applies. R115 is extended. |
| GPT r5-5 / internal P5: `outcome-unknown` has no intent settlement; it should not need a respawn | §4.1 | A terminal `uncertain` settlement, paced like `lost`. `outcome-unknown` is reached without a respawn whenever two idle `cleared` reads, an empty turn-end queue and a captured sampled offset prove the wake is not pending. A respawn is only for input that cannot be cleared. R114 is extended with the gate open. |
| Internal D1: a background task that never finishes | §5 | The hold applies only to subagents, and to background tasks started since the previous turn end. A task that has already outlasted one hold never holds again. The `background-live` exclusion is provisional: it is undone if no task-notification turn arrives within the bound, and it applies at most once per episode. R118 covers a persistent shell. |
| Internal P1: the re-queue is a no-op under `UNIQUE(session_key, message_id)` | §4.1 | Picks owner messages typed after the pane's last observed turn opened, from the send log. Re-enqueues them under `messageId:respawn:<incarnation>`. With the durable queue off, no respawn while owner text may be in the box. The per-session injection lock is named as new work. |
| Internal P2: where the send funnel is | §4.1, Known gaps | The log goes in `tmuxLiteralSend.ts` (`buildLiteralSendArgs` / `chunkLiteralForTmux`), with each caller tagging the source. New Known gap 9 covers senders outside the server process. |
| Internal P3: the intent validator drops `admittedBy` | §7.2 | The validator is extended. `admittedBy` is inside `holderSignature`'s canonical command while the gate is open. Older builds strip it and count by S12's rule. |
| Internal P4: a queued send's turn | §4.1 | A send matched to a `queued_command` record belongs to the turn already running. |
| Internal P6: hold evidence is local to the owning machine | §5 | The hold is computed at capture on the owning machine (from `SubagentTracker` and the transcript's `openBackgroundTasks`, as in `foldCleanStop.ts`) and carried in the stop-record. There is no hook-event source. |
| Internal P7: `readFingerprints` calls GitHub | §4.1, §7.2 | The baseline is read just before `reserve`, with a timeout, not inside the locked inject. A failure gives `chain-order-unknown`. |
| Internal P8: small points | §6, §7.4, §4.2 | The stopgap route refuses parked or owner-paused projects. "Answered" is broken down by source. A `turn-running` drop is not a Chief of Staff attempt. `background-hold` and `owner-turn-hold` join the hold reasons. |

**Round 5** (reviews of round 4: GPT, 5 design findings; internal, 4 design and 5 precision findings). The round-4 text is kept at `s10-round4.md` in the review scratchpad. This round adds no mechanism beyond what the findings need.

| Finding | Where | What changed |
|---|---|---|
| Internal N1: a wake at Stop is too eager (background tasks; owner-opened turns) | §5, §7.2 | A server-derived **background hold** at Stop covers live subagents (`SubagentTracker`) and background tasks (hook events). It is bounded by `WORKING_HOLD_MAX_MS` (1 hour) and released by the task-notification turn. A woken turn that ends with such a task still live does not count as a no-progress attempt. An **owner-turn hold** (5 minutes, contested-cheap) applies after a turn the owner's own message opened. R109 to R111. |
| Internal N2: stopgap direct wakes bypass the reservation | §6, §4.1 | Stopgap wakes for S10 bindings go only through a new reserving route, `POST /work/projects/:key/momentum/stopgap-wake`. The source is set by the route, never by marker text. The script stops its own Enter and Tab presses and its `/messages/send` sends for S10 and draining bindings (an Echo-home change owned by Project Momentum). Sends are logged at the lowest send layer, and automated prefixes are counted in the transcript. Known gap 5 is narrowed. R63 and R112. |
| Internal N3: a respawn can lose an owner message | §4.1 | Before a respawn, every intake-typed item whose delivery row says it may still be in the box is re-queued through the durable inbound queue (`PendingInboundStore`). Clearing and respawning run under the intake's per-session injection lock. R113. |
| Internal N4: the measure hides owner nudging | §7.4 | A new close, `owner-resumed`, for a stall that ended because the owner wrote. It counts as unanswered in the 30-minute fraction. R108 is extended. |
| Internal P1: a partitioned old owner | §4.1 | The intake refuses every inject while duplicate-session stand-down is active, as well as when its fencing epoch is stale. |
| Internal P2: the drain's local rows | §4.3 | Named: `local-receipt` rows in the owning machine's reservation ledger. Gated `wake-receipt` rows are not written while the gate is closed. |
| Internal P3: where the owner-card refusal lives; the Machine Steward queue | §4.1 | The refusal is in `ProjectMomentumRecords.ts` (the `owner-card` validator) and goes by lineage: any card whose lineage traces to a `delivery-stuck` request is refused. "Machine Steward's queue" is defined as the `cos-request` records with cause `delivery-stuck`, which the Chief of Staff session hands to the Machine Steward session. |
| Internal P4: what "escalation finished" means | §4.1 | The end of the sentinel's keypress ladder (tier A). Tier C is dark by default (`escalationEnabled: false`). Where it is enabled, finished means tier C resolved or failed. |
| Internal P5: section order | §4 | 4.2 (Chief of Staff restarts) now comes before 4.3 (drain). |
| GPT r4-1: a retry can retype a consumed wake | §4.1 | A durable outcome is kept per delivery id. `reserve` of an id with a terminal outcome returns that outcome (`consumed`, `cancelled`, `outcome-unknown`) and types nothing. Only `inject-failed`, where nothing was typed, may be reserved again. R93 is extended. |
| GPT r4-2: an unknown scan can block cancellation for good | §4.1, §4.3 | A terminal `outcome-unknown`, reached only after the old incarnation is fenced and retired by a respawn, with its pending input re-queued. The uncertainty is kept in the metrics. R114. |
| GPT r4-3: progress evidence cannot establish the chain window | §7.2 | The chain needs ordered evidence: source fingerprints captured at the `delivering` row, then a change against them at the turn end. Where that baseline is missing, ordinary pacing applies. R115. |
| GPT r4-4: the daily cap misclassifies fallback wakes | §7.2 | The fold returns which rule admitted the next attempt (`allowedBy`), and the protocol persists it on the claim as `admittedBy`. The chain cap and the floor budget each count their own `admittedBy` values. This replaces round 4's "predecessor has a chain-link" definition. R96 is extended. |
| GPT r4-5: a counter cannot identify a double nudge | §4.1, Maturation | An individual send log at the lowest send layer, with each send attributed to a turn from independently observed turn boundaries. Two sends in one turn read as `double-send`, and sends that cannot be attributed are reported as `unattributed`. R107 is revised with both traces. |

**Round 4** (reviews of round 3: GPT, 5 design findings; internal, 3 design and 5 precision findings). The round-3 text is kept at `s10-round3.md` in the review scratchpad.

| Finding | Where | What changed |
|---|---|---|
| GPT r3-1: a productive turn that ends with runnable work can stop for good | §5, §7.2 | A turn end that leaves a runnable uncovered node schedules its continuation at that Stop, whether or not the turn made progress. Progress now changes only the pacing. It no longer decides whether a wake happens. No later reassessment is relied on. R95 is revised, and R95b is new. |
| GPT r3-2: closing the gate defeats dedupe and its metric | §4.3, Rollback | Draining. When the gate closes, the flag goes off, or a binding leaves S10 mode, its outstanding reservations are settled on the owning machine before any S7 send. Every automated nudge is refused with `draining` until then. R63's bypass variant is removed. R107 counts actual injections at the pane, apart from receipts. |
| GPT r3-3 / internal D3: a takeover has no provable replication boundary | §4.1 | `reservation-unknown` ends on a fenced takeover, meaning the takeover or lease-lapse record with a higher fencing epoch. The new owner then decides by its own two reads. The fence wait has a hard bound, and past it a machine-repair request is raised. R105 replays a crash after typing and before replication. Known gap 6 is closed. |
| GPT r3-4 / internal P5: unreadable input has no repair path; `held-unresolved` timing | §4.1 | Repeated `unknown` reads escalate within a bound and keep the reservation. `held-unresolved` fires as soon as the sentinel's Enter escalation ends. The named agent repairs are: clear the input box, then respawn the session. Needs-you is unreachable for `delivery-stuck`. R62b and R106/R106b replay this on both engines. |
| GPT r3-5: the latency measure leaves out unanswered stalls | §7.4, Maturation | The measure starts at each eligible stall and keeps its original time. It reports how long open stalls have been waiting and the fraction still unanswered after 30 minutes. The review starts after 20 eligible stalls. R108. |
| Internal D1: a Momentum wake carries two ids | §4.2 | A Momentum-originated restart is one delivery: id W, source `momentum`, with the executor key K stored as an alias on the same row. `double-nudge` counts distinct reservations, not markers. R103. |
| Internal D2: a cancel can race its own pending receipt | §4.1 | A delivered reservation is cancelled only when every turn end captured since its `delivering` row has a complete scan of `none`, and no turn-end line for the binding is waiting in the queue. R104. |
| Internal P1: who decides the mode | §2, §4.1 | The owning machine decides each binding's `s7` or `s10` mode, and replicates it in the reservation record. |
| Internal P2: what a chained attempt is; condition 3 | §7.2 | A chained attempt is attempt j whose attempt j−1 has a paired `chain-link`. That definition is used for the cap and for the `floorWakesInWindow` exclusion. Condition 3 is dropped from the fold, because `reserve` enforces it. |
| Internal P3: the chain window for a queued receipt | §7.2 | For a `queued-mid-turn` receipt, the window starts at `markerAt`. |
| Internal P4: the `momentum-outstanding` pre-check | §4.2 | The check lets the same delivery id pass, so a declined W1 retried as the same attempt is not refused by its own reservation. |

**Round 3** (reviews of round 2: GPT, 5 design findings; internal, 3 design and 6 precision findings). The round-2 text is kept at `s10-round2.md` in the review scratchpad.

| Finding | Where | What changed |
|---|---|---|
| GPT r2-1: a paused dispatcher can resume after its claim was cancelled | §4.1 | Reservations are atomic per binding, held at the owning machine, with a claim generation. Cancelling bumps the generation, and an inject carrying an older generation is refused (`stale-generation`). R94. |
| GPT r2-2 / internal N3: a lease successor that is missing W1's intent; per-machine HMAC ids | §1, §4.1, Multi-machine | One delivery authority: the owning machine's reservation, written before the inject and kept across ownership transfer. Ids are deterministic again (no HMAC); delivery-row ordering protects them instead. R93 covers a takeover where the inject came before the intent replicated. |
| GPT r2-3: R78, the mid-turn queue | §2, §4, §7 | The matched record's own timestamp (`markerAt`) is stored. Dedupe compares it with the delivery row. The measure keeps `queued-mid-turn` separate from `new-turn`. R78 is revised. |
| GPT r2-4: direct stopgap sends can bypass dedupe | §4.1, §6 | Every automated nudge goes through the same reservation, under its own delivery id. R63 is replayed with both nudges on the same episode. |
| GPT r2-5: Codex projects with the inbound delivery store off | §2 | A binding moves to S10 only after the rollout is verified available. Otherwise it stays on the existing wake-request path. R74 is revised, and R92 runs with the store disabled. |
| Internal N1: the 1-hour floor works against the goal | §7, Chief of Staff fold | A progress-chained continuation inside `foldProjectCheckState`, with its own cap of 24 a day (contested-cheap) and outside the floor budget. The §7 table is corrected, including the floor turning off. R95 to R98. |
| Internal N2: Chief of Staff restarts of enrolled projects | §4.2 | The attempt path refuses `restart-inject` and `redirect` with `momentum-outstanding` while a delivery is held. The Chief of Staff's inject writes a delivery row keyed by its idempotency key. `held-unresolved` becomes a machine-repair request, then a Needs-you item, never a restart. R91. |
| Internal N4: `tickOne` collisions; the working hold at Stop | §5 | Serialized per key, with a re-run if a call arrives mid-run. The working hold is skipped when the triggering turn end is the freshest record. R99. |
| Internal N5: `turnSeq` across a machine move | §3 | The gap check is scoped to (binding, capturing machine). R100. |
| Internal N6: R62d's expected result | Replay | Corrected: the input reads `cleared` while the session is not idle (Codex runs the queued turn), so W1 is not released. |
| Internal N7: StuckInputSentinel order; the composer hash | §4.1 | The sentinel's Enter escalation runs before `held-unresolved`. The composer read hashes the full injected text, prefix included. |
| Internal N8: the delivery row needs a terminal state | §4.1 | `delivering` ends as `delivered` or `inject-failed`. `inject-failed` is used only before any key was sent, and it is never an earlier delivery. R101. |
| Internal N9: limit classifications | Fixed limits, Decision points | The turn-end trigger and the read spacing are reclassified as tunable floors. |
| Internal: rate limit on the mesh nudge | §5 | Per conversation key: at most one in flight, at most one every 10 seconds, extras merged. R102. |
| Internal: no gap list in the spec | Known gaps | New section. |

**Round 2** (reviews of round 1: GPT, 5 design; decisions, 3 design and 5 precision; security, 6 design and 5 precision). Its finding table is in `s10-round2.md`. The fixes it introduced that this round replaces: the per-machine HMAC wake id (superseded by deterministic ids, R76 revised), and the `capture-not-ready` hold (superseded by verified rollout availability, R74 revised).

## Context

Momentum already sees every turn end of a bound project session. Claude Code reports it through the native Stop hook (S6), and Codex through the rollout's `task_complete` record (S7). When a turn end leaves runnable work with no progress and no covering wait, Momentum opens a stop episode. The lease holder then sends one wake through the Chief of Staff attempt path. One interval later, a check-back decides whether that wake landed.

The design note of 28 November planned S10 as PR 3817 rebased onto Momentum: a managed Codex Stop hook that let the session record continue, complete, park or request-a-decision at every turn end. On 29 November, Jobs and Projects and Project Momentum agreed (CMT-2423) not to carry that route. Momentum keeps the transport (its own capture) and the decision (its own reading of the session's records, its stall rule and its wake). One idea from PR 3817 survives: the receipt. A nudge must be proven, from the session's own record, to have reached a named session and turn, so one turn never gets two nudges.

## Problem statement

1. **The check-back guesses.** Today `MomentumWakeService.tick` settles a sent wake as `turn-started` when any turn end is newer than the send (`lastTurnEnd > sentAt`). A turn the owner started with his own message passes that test even when the wake never arrived. The opposite also happens: a wake that reached the session, but whose turn has not ended, is settled `lost` when the session reads idle or unknown. The next attempt then goes out with a new wake id. If the first wake is still sitting in a Codex composer, both land in one turn.
2. **More than one sender, and no single authority.** Momentum's wakes, the stopgap's direct wakes and the Chief of Staff's own restarts and redirects all inject into the same session. Nothing makes them take turns. `MomentumWakeLedger` drops a repeated id only on the machine that delivered it.
3. **No durable ordering rule.** Jobs and Projects asked (21:19) that a wake never race a continuation still being written.
4. **Nothing measures the owner's goal, and the pacing defeats it.** The Yes approved "project sessions that keep going on their own". Nothing records how long a stalled session waits for its next step. The restart pacing holds a productive session's next step for an hour (the S12a floor), and for a day once that floor's weekly budget is used up (§7).

## Scope decision: what S10 does not carry

- **No managed Stop hook and no Stop route.** PR 3817's replaced stock Codex Stop hook, its managed Stop route, and the activation branch for project continuation are not carried (CMT-2423 item 1). The separate continuation flag and its fleet-qualification gate are retired (Jobs and Projects, 09:44). S10 ships behind `projectMomentum.enabled` and its own version gate, `stateSync.projectMomentumS10`.
- **No new session-declared channel.** The session declares its decision only through the Momentum records it already writes (§5).
- **No project dispatch.** Choosing and dispatching the next project round stay with Jobs and Projects (CMT-2423 item 3). Nothing dispatches into sessions today (09:44). §6 states only the contract any future dispatch must meet.
- **One pacing change only, inside the Chief of Staff's fold.** The progress-chained continuation (§7) is computed by `foldProjectCheckState`, so the Chief of Staff remains the only pacing authority. No other pacing changes.

## Proposed design

S10 builds:

- a receipt matcher (§1, §2);
- a receipt record, committed first at turn-end capture (§3);
- one delivery authority per session binding, the owning machine's reservation, which every automated nudge goes through (§4);
- a turn-end trigger, so Momentum acts at the turn end itself (§5);
- the session-decision reading (§5);
- the progress-chained continuation and the stall-to-next-step measure (§7).

### 1. The receipt matcher (salvaged and adapted)

A new module, `src/core/MomentumWakeReceipt.ts`, replaces the salvaged `ManagedCodexStopReceipt.ts`. It keeps the salvaged discipline:

- It reads only a bounded suffix that starts on a saved record boundary (a durable cursor), and ignores an incomplete last line.
- It matches only records bound to the expected session and turn.
- It matches a marker only as an exact token, never a substring. There are three tokens:
  - `[momentum-wake <id>]`, carried by Momentum wakes, stopgap direct wakes and any future dispatch;
  - the Chief of Staff's inject prefix `[chief-of-staff automated — not operator words; key <idempotencyKey>]`, which the existing executor already adds (§4.2);
  - `[momentum-episode <key>]`.

  A new `allWakeMarkers(text)` returns every marker in a text, using a global match. The existing `wakeMarkers` returns only the first, so it stays for the ledger and is not used here.
- A malformed complete line, or the same delivery id twice in one turn, is not a receipt.
- A line that holds none of `[momentum-`, `[chief-of-staff automated` or an envelope token is not parsed. The envelope tokens are `task_started`, `task_complete` and `turn_aborted` for Codex, and `"promptId"` for Claude.

It changes one thing. The salvaged matcher looked for an `item_completed` `HookPrompt` item, which only PR 3817's replaced Stop hook produced. Wakes arrive through the session intake as ordinary user messages, so the matcher looks for user-role prompt records instead (§2). The salvaged test file moves to `tests/unit/momentum-wake-receipt.test.ts`. Its three cases are kept, rewritten for the user-message shape, and the module header states the provenance (PR 3817, commit f1fcab80bb).

**A marker counts only after its own delivery row.** A delivery-id marker (a wake id or a Chief of Staff key) counts toward a receipt only when both of these hold:

- the capturing machine has its own delivery row for that id (§4.1);
- the matched record's own timestamp, `markerAt`, is not earlier than that row.

Both times are on one machine's clock, because the session runs where the nudge was injected. A marker that fails either test counts for nothing and is recorded as `unbacked-marker` evidence.

**Ids are deterministic (internal N3).** `wakeIntentId` stays `sha256(episodeKey ‖ attempt)`. Round 2's per-machine HMAC is withdrawn: `applyWakeRequest` recomputes the id on whichever machine receives the route, and a lease successor re-mints the same attempt. A per-machine key gave one wake two ids and left an orphaned `minted` record holding the binding. Guessing an id gains a session nothing. A guessed marker typed before the delivery fails the delivery-row test, and the receiver drops a nudge only on its own ledger (§4.1). Session-facing reads still leave ids out, as tidiness rather than as protection.

**Episode markers are evidence, never authority.** An episode key can be guessed. In S7 it is the conversation key plus the idle-start minute. In S10 it is `sha256(bindingKey ‖ triggeringTurnId)[0..32]`, where `triggeringTurnId` is the Codex `turn_id` or Claude `promptId` of the turn end that opened the episode (post-cap, GPT r6-1). Both forms are derivable. An episode-only marker therefore never changes any delivery's state. It is recorded as `episode-receipt` evidence only.

The result has three values:

- `received`, with the backed delivery ids (and their `markerAt` and record kind) and the episode keys that landed in the turn, at most 8 of each;
- `none`: a complete, clean scan of the turn found no backed marker;
- `unknown`: a malformed line, a duplicate, a turn envelope that disagrees, a file identity or path mismatch, a `turnSeq` gap, or a read that did not reach the turn's end.

`unknown` is never treated as `none`. It can never make a nudge go out sooner (§4).

### 2. Binding the receipt to session and turn

**Codex (rollout), only where the rollout is verified (GPT r2-5).** Codex rollouts are found through a read-only lookup of the inbound delivery store (parent §6, As built S7). With that store off (Stage B inactive), there is no rollout lookup and Codex projects get no turn ends.

A Codex binding therefore switches to S10 only when two things hold:

- `MomentumRolloutLookup` has resolved a rollout for the session's current tmux incarnation;
- the tailer's `establish(rollout)` has written the cursor at the rollout's current end.

The switch happens at an episode boundary, with no delivery held. Until both hold, the binding runs as today (S7): the stopgap's wake request covers it, the check-back uses `turnSince`, and it has no reservation. A binding is never left waiting on a cursor, so round 2's `capture-not-ready` hold is removed. The binding's mode (`s7` or `s10`) is shown on `GET /work/projects/:key/momentum`. A binding that falls back after a lookup failure is recorded as `rollout-unavailable` evidence.

The wake-request route and the wake pass try `establish` when they first touch a Codex binding whose lookup resolves. A wake is minted under S10 only after that, so any wake lands after the cursor (GPT 4, round 1).

The turn binding is the rollout's own envelope. An `event_msg` `task_started` with `turn_id` T opens the turn, and a `task_complete` with the same T closes it. This is the authority `CodexDeliveryObserver` uses, because Codex 0.149 stopped repeating `turn_id` on each `response_item`. When the legacy `internal_chat_message_metadata_passthrough.turn_id` is present it must agree with T, or the turn's scan is `unknown`. These close the open turn as `unknown`:

- a `task_complete` whose id does not match the open turn;
- a `turn_aborted`;
- a new `task_started` before the open turn's `task_complete`.

A marker counts only inside a `response_item` of type `message` with `role: "user"`, inside T's envelope. Assistant, developer and tool records never count.

`CodexRolloutTailer`'s cursor grows from `{offset, ino}` to `{offset, ino, activeTurnId, markers, turnSeq}`. `commitThrough(offset)` saves the open turn's id and markers as of that offset. Each returned turn end carries its turn id, `turnSeq`, markers and scan result.

**Claude Code (native Stop).** The binding is derived on the server, never read from the hook payload:

- The instar session id on the Stop event must match the running session's current incarnation.
- The Claude session id comes from instar's own session record (`claudeSessionId`, found by tmux name).
- The transcript path is derived as `<the session's account config home>/projects/<the session cwd, encoded as Claude Code encodes it>/<claudeSessionId>.jsonl`. Its `realpath` must stay inside that `projects/<cwd>` directory.
- The Stop payload's `session_id` and `transcript_path` must equal the derived values. Any difference makes the scan `unknown` (`binding-mismatch` evidence).
- Every matched record's `sessionId` must equal the derived id.

A per-transcript cursor (`project-momentum/claude-cursors/`) advances at every Stop and holds `{offset, ino, activePromptId, markers, turnSeq}`. A first look with no cursor scans back over the last 2 MB from the first complete line boundary.

The turn id is the prompt's `promptId`. Two record kinds can carry a marker:

- a **prompt record**: `type: "user"`, `message.role: "user"`, not `isMeta`, with content that is a string or text blocks (never a `tool_result` block). Its kind is `new-turn`.
- a **queued message**: `type: "attachment"`, an attachment of type `queued_command` with a string `prompt`, bound to the turn open at that point. Its kind is `queued-mid-turn`.

**Each matched marker keeps its own record's timestamp (GPT r2-3).** For a prompt record, `markerAt` is the prompt's time. For a queued message, it is the attachment's own time, not the time the turn opened. Dedupe and the latency measure both use `markerAt` (§4.1, §7), so a nudge queued into a turn that was already running is neither refused as "before the delivery" nor credited with time before it arrived.

Excluded whatever their content: records with `isCompactSummary`, `isVisibleInTranscriptOnly` or `isSidechain`; records with `origin.kind: "task-notification"`; and, when an `origin` field is present, any record whose `origin.kind` is not `human`. A record that cannot be bound to an open turn makes the scan `unknown`.

`TurnEndEvent` gains optional fields `turnId`, `turnSeq`, `receipt`, and, for Claude, the derived `transcriptPath`. The matcher result is written into the durable queue line before the transcript or rollout cursor commits. An older queue line without these fields is assessed exactly as today.

### 3. The receipt record, committed first

A new server-only record type, `wake-receipt`, in the `project-momentum-record` kind, writer `server`, strictly validated:

`{ conversationKey, framework, binding: { kind: "codex-rollout", rolloutSha } | { kind: "claude-session", claudeSessionId }, captureMachineId, instarSessionId, turnId, turnSeq, turnOpenedAt, turnEndAt, turnEndEventId, deliveries: [{ id, source: "momentum" | "stopgap" | "cos" | "dispatch", markerAt, kind: "new-turn" | "queued-mid-turn" }] (≤8), episodeKeys[≤8], linkedProgress: boolean, scan: "complete" | "unknown", unknownReason?, at }`, keyed `["receipt", sha256(binding + turnId)[0..32]]`.

The capturing machine writes it for a turn that holds a backed marker, or that ends while the binding holds a reservation (§4.1). Other turn ends write none. `linkedProgress` is true when this turn's assessment recorded a linked change (S12 §7); it feeds the chain (§7).

**Ordering (the Jobs and Projects requirement).**

1. The matcher result goes into the queue line.
2. The receipt is written, and must return `emitted`.
3. The turn's `momentum-freshness` and `stop-record` are written.
4. The queue cursor advances.

The freshness record gains `turnRef`, `turnSeq`, `captureMachineId` and `receiptScan` (`written`, `not-needed` or `unknown`). A freshness saying `written` whose receipt is missing from the union reads as `unknown`.

**Refusals versus the gate.**

- A receipt write refused by validation or I/O fails the assessment. The cursor waits, and the existing five-try skip applies. A turn skipped after five tries writes freshness with `receiptScan: unknown`.
- A `gated:*` outcome (the gate is closed) is not a refusal. Freshness and stop-record are written the S7 way, and the cursor advances.

**`turnSeq` is scoped per capturing machine (internal N5).** `turnSeq` is the capturing cursor's counter, so a session resumed on machine B starts a new sequence. The gap check runs within each (binding, capture machine) pair. A change of capturing machine after a delivery is not a gap in itself. The old machine's sequence covers the turns it captured, and the new machine's sequence starts at its first receipt. A `not-needed` freshness, or a gap within one pair after the delivery, reads as `unknown`.

### 4. One delivery authority

#### 4.1 The reservation, at the owning machine

**Every automated nudge into an S10 binding goes through one reservation.** The binding's owning machine is the machine that runs the session and its intake, the same ownership check wakes already use through `MeshRpc`. That machine keeps one reservation per binding in a new durable ledger, `project-momentum/reservations/` (single writer, local file plus fsync), next to the delivery ledger. Each reservation is also replicated as a gated record (`delivery-reservation`, S10 type) for readers on other machines. The local ledger is the authority, and the replicated copy is a read model.

A reservation is `{ bindingKey, mode, generation, deliveryId, aliases[≤2], source, episodeKey?, state, at }`. `mode` (`s7` or `s10`) is the binding's mode. Only the owning machine decides it, and this record replicates it (internal P1). `aliases` holds other ids that refer to the same delivery, such as the Chief of Staff executor's key for a Momentum-originated restart (§4.2). Its states are:

- `reserved`
- `delivering`
- `delivered`
- `inject-failed`
- `consumed`
- `cancelled`
- `outcome-unknown`

`inject-failed`, `consumed`, `cancelled` and `outcome-unknown` are terminal.

**A durable outcome per delivery id (GPT r4-1).** The ledger keeps every delivery id's terminal outcome, separately from the binding's current reservation, for 30 days. Ids are per episode and attempt, so that bounds the store.

**Atomic reserve, then inject with the same generation (GPT r2-1).** Every automated nudge source uses the same two calls on the owning machine, under one per-binding lock. The sources are a Momentum wake, a stopgap direct wake, a Chief of Staff `restart-inject` or `redirect`, and any future dispatch.

1. `reserve(binding, deliveryId, source, aliases?)`: allowed only when no reservation is non-terminal. It writes `reserved` with `generation + 1` and returns that generation. If a reservation is non-terminal with a different id, it refuses with `momentum-outstanding`. If one is non-terminal with the same id, it returns the existing state, so a re-sent claim for the same delivery (a lease successor, R93) adopts it and never types twice. If the id already has a terminal outcome of `consumed`, `cancelled` or `outcome-unknown`, `reserve` returns that outcome, takes no reservation and types nothing. Only an id whose outcome is `inject-failed` (nothing was typed) may be reserved again.
2. `inject(binding, deliveryId, generation, text)`: allowed only when the reservation is `reserved` with that id and generation. It is also refused, with nothing typed, while this machine's fencing epoch for the conversation is stale, or while duplicate-session stand-down is active for the session (internal P1). **The freshest-record rule applies here too** (post-cap, internal D1). A Momentum delivery carries its `triggeringTurnId`. When the newest record the owning machine holds for the session is that turn's end, it outranks a `working` screen reading, and the `turn-running` drop is not applied. First, though, the intake samples the session's rollout or transcript end offset and catches capture up through it, bounded by the 10-second inject budget (post-cap 2, GPT v-2). Codex is polled every 30 seconds, so a queued turn's `task_started` can already be in the file while the newest captured record is still the previous `task_complete`. If the catch-up finds a newer turn record, or cannot finish within the bound, the `working` reading stands and the drop applies. Otherwise a `turn-running` drop cancels the reservation at once, the intent is recorded `refused` (reason `turn-running`), and `tickOne` re-runs for the key after a 20-second recheck, never waiting for `checkBackAt`. It writes `delivering` (fsync) before any key is sent, then types the text, then writes `delivered`. An older generation is refused with `stale-generation` and nothing is typed. The chain baseline (§7.2) is read just before `reserve`, outside the lock and with a 10-second timeout, because `readFingerprints` calls GitHub. It is stored on the reservation with its read time. It does not mark the window's start; the `delivering` row does (§7.2). A failed or timed-out read stores no baseline, which later gives `chain-order-unknown` (internal P7).

**Delivery row terminal states (internal N8).** `inject-failed` is written only when the inject call fails before any key was sent (no live session, or a pane that will not accept input). It releases the reservation and is never treated as an earlier delivery. A failure after typing began leaves `delivering`, which is resolved as below.

**Release, and only these releases:**

- **Consumed**: a backed receipt lists the delivery id. The wake intent settles at once, from the turn-end trigger that wrote the receipt, without waiting for `checkBackAt` (GPT r5-3).
- **Cancelled, confirmed on the owning machine**, either because
  - the intake's gate dropped the nudge before typing it (`turn-running`), or
  - two input reads, one read-spacing apart, find the full injected text absent, prefix included (internal N7). The session must be idle at both reads; for a reservation still `reserved`, nothing was typed, so the reads confirm the input holds nothing for it. Codex uses `observeCodexComposerFrame` against the HMAC of the full text. Claude uses `StuckInputSentinel`'s prompt-line reader, exported for this.

  `cleared` means an empty input box. The idle condition is what covers Codex's queued messages, because Codex starts a queued turn as soon as the current one ends, so the session is not idle while a queued message waits (internal N6). Cancelling bumps the generation, so a sender that paused between `reserve` and `inject` is refused when it resumes (R94).

  **A cancel never races its own receipt (internal D2).** A reservation in `delivering` or `delivered` is cancelled only when three more things hold. First, every turn end captured on this machine since its `delivering` row has a receipt with a complete scan that does not list it (`none` for this id). Second, no turn-end line for the binding is still waiting in the durable queue. Third (GPT r5-2): after the second idle read, the owning machine samples the end offset of the session's rollout (Codex) or transcript (Claude). The capture cursor must have reached that offset, and every turn end found up to it must be assessed. This means a turn the poller has not read yet cannot hide behind an empty queue. If any of the three fails, the reservation stays held, and the reads run again at the next spacing (R104, R117).
- Time alone never releases a reservation. A `duplicate-wake` drop never releases one.

**When the input box will not settle: escalation and repair (internal P5, GPT r3-4).** The reservation is kept throughout. Nothing here ever sends a second nudge or a restart.

- **`present`.** `StuckInputSentinel`'s Enter escalation runs its full course first. That is the normal fix for text stuck in an input box, and its submission is then receipted. "Finished" means the end of its keypress ladder (tier A). Tier C is dark by default (`escalationEnabled: false`); where it is enabled, finished means tier C resolved or failed (internal P4). If the text is still `present` when the escalation ends, the reservation is recorded `held-unresolved` straight away. It does not wait for `nextActionAllowedAt`.
- **`unknown`.** Three `unknown` reads in a row, one read-spacing apart (about 9 minutes at the default spacing), record `held-unresolved` with the sub-cause `input-unreadable`. A `present` or `cleared` read resets the count. A mix of `present` and `unknown` follows whichever bound is reached first.
- **A scan that stays `unknown`** (GPT r5-5, internal P5). The input reads `cleared`, but a captured turn since delivery has a permanently `unknown` scan (for example a turn skipped after five tries), so D2's first condition can never be met. If its other conditions hold, the reservation ends with the terminal **`outcome-unknown`**, with no respawn. Those conditions are: two idle `cleared` reads, an empty turn-end queue, and capture and assessment through the sampled offset. Together they prove the wake is not pending anywhere it could still be submitted from. Whether it was consumed in the unreadable turn stays unknown, and is kept in the metrics.
- **Capture unavailable** (post-cap, GPT r6-3). Sometimes the rollout or transcript cannot be read at all: the rollout lookup fails, the file is gone, or its identity changed with no successor. Then no end offset can be sampled, so neither a cancel nor `outcome-unknown` can be proven. After 3 read-spacings like that, with a reservation non-terminal, it is recorded `held-unresolved` with the sub-cause `capture-unavailable`. The repair retires the old incarnation with a respawn. Before the respawn, pending owner input is kept under the P1 rules: every owner message typed since the pane's last observed turn opened is re-enqueued under its derived id. With no capture, the fresh-offset check cannot run. An owner message that was already read may therefore be delivered twice, which is preferred over losing it (Known gap 10). After the respawn, the delivery ends `outcome-unknown` and the intent settles `uncertain`. The old pane can never submit again.
- **Repair, by the agent, in this order.** Both steps run on the owning machine behind its ownership check, under the intake's per-session injection lock, so no other send can interleave (internal N3):
  1. **Clear the input box.** This runs only when the box reads `present` with an exact HMAC match on the full injected text, so it never removes text the owner typed. For Claude, the prompt line is cleared. For Codex, the composer is cleared. Two `cleared` reads (and D2's rule) then cancel the reservation.
  2. **Respawn the session** through the existing session refresh, which resumes it with its history. This applies only when clearing was not possible (`unknown` reads, or `present` without an exact match) or did not work.
     - **Before the respawn** (internal P1, post-cap P3): the owning machine first samples the session's end offset, and waits until capture and assessment reach it. Then it picks out, from the send log, the owner messages the intake typed after the pane's last observed turn opened. Each one's id is reconciled against the prompt and `queued_command` records captured through that offset. A message matched to a captured record has been consumed, including one queued into a running turn, and is dropped from the pick (post-cap 2, GPT v-3). What remains may still sit in the box. Each is re-enqueued in `PendingInboundStore` under a derived id, `<messageId>:respawn:<incarnation>`, because the store dedupes on `UNIQUE(session_key, message_id)` and a plain re-queue would do nothing. The stuck nudge itself is not re-queued. When the durable inbound queue is off, the respawn is not taken while any such owner message exists. The reservation stays `held-unresolved` and the repair request says why.
     - **After the respawn**, the old incarnation is retired: its pane is gone. The new pane's two reads then end the reservation. It ends `cancelled` if D2's rule holds, or `outcome-unknown` if only the scan stays unknown.

  `outcome-unknown` is counted on its own and counts as unanswered in the 30-minute fraction (§7.4).
- **The per-session injection lock is new work** (internal P1). The intake has no such lock today. S10 adds one per session in the intake, and `inject`, the clear and the respawn all take it (completion list item 6).

  The repair is requested as a `cos-request` with kind `escalation` and cause `delivery-stuck`, carrying the sub-cause and the step reached. The Chief of Staff session carries it out or confirms the automatic step.
- **Never the owner.** A stuck input box is agent-fixable, and the owner's rule is that agent-fixable cards are never shown to him.
  - The `owner-card` validator in `src/core/ProjectMomentumRecords.ts` refuses any card whose lineage traces to a `cos-request` with cause `delivery-stuck`. It goes by lineage, not by the label on the card (internal P3).
  - A repair that fails is re-raised as a new `cos-request` on the same lineage, at most once per read-spacing × 10.
  - "Machine Steward's queue" is concretely those `cos-request` records with cause `delivery-stuck`. The Chief of Staff session reads them and hands each one to the Machine Steward session. None of them goes to the owner.

**Ownership transfer (GPT r2-2).** The reservation moves with the binding:

- **A planned conversation move** carries the binding's reservation in the move handoff. The new owner imports it before accepting any reserve, and its first two input reads on its own pane decide it. The old pane, and any text in it, ends with the move.
- **A takeover after the old owner stopped** (no handoff; GPT r3-3, internal D3). Elapsed time cannot prove the new owner has seen the old owner's last record, so the boundary is a fence, not a catch-up:
  - **Before typing anything** for the binding, the new owner refuses every reserve with `reservation-unknown` until the takeover is fenced. Fenced means a durable takeover record (or the old owner's lease-lapse record) gives the new owner a higher fencing epoch than the old owner. The old owner's intake checks its ownership epoch before every `inject`, so a fenced old owner cannot type again. And because the session now runs on the new owner, any text left in the old pane can never reach it.
  - **Once fenced**, the new owner adopts whatever reservation state it has replicated. It also adopts any wake intent the lease holder recorded as `minted` or `sent` without settlement, as a `delivering` reservation. It then decides by its own two reads on its own pane, with D2's rule applied to turn ends it captures after the fence. A marker for an adopted delivery counts as backed when the new owner captures it after the fence. The time test against a delivery row on the old owner's clock is replaced by "captured after the fence".
  - **A hard bound.** If no fence arrives within 10 minutes of the takeover (a tunable floor, at least 2 read-spacings), the binding stays held. A machine-repair request (`delivery-stuck`, sub-cause `takeover-unfenced`) is raised, and nothing is typed until the fence exists (R105).

**The lease holder is not the authority.** The lease holder mints wake intents and asks the owning machine to reserve and inject. A successor holder that never saw W1's intent re-mints the same attempt with the same deterministic id. The owning machine's `reserve` returns W1's existing state and nothing is typed twice (R93). A receipt that has not replicated yet only keeps the holder waiting, and it can never permit a second nudge, because the owning machine refuses it anyway.

**The check-back** in `MomentumWakeService.tick` runs for an outstanding Momentum wake W at once when a receipt or a terminal reservation state arrives for it (through the turn-end trigger), and otherwise past its `checkBackAt`. It reads the reservation's replicated state and the receipts:

1. **Consumed**: settle `turn-started`, reason `receipt`, at once (above). The next attempt is minted under the parent's rule for a wake after a woken turn, and the Chief of Staff pacing (§7).
1a. **Outcome unknown** (GPT r5-5): settle with the terminal state `uncertain`, reason `outcome-unknown`. For pacing it is treated like `lost`: the Chief of Staff intent stays an attempt without progress, and the next attempt may be minted under the pacing (backoff, never the chain). The project therefore continues, and nothing is retried as the same id.
2. **Cancelled**: settle `lost`, reason `not-received-cancelled`. The next attempt may be minted under the pacing.
3. **Held**, whether `delivering`, `delivered`, `unknown` evidence or a pending replication: no settlement. Reason `receipt-unknown` or `held`. Nothing is minted for the binding.
4. **Another source holds the binding** (a stopgap wake or a Chief of Staff restart was reserved first): W is never minted while that reservation is held, and Momentum records `held-by:<source>`.

`episode-receipt` evidence is recorded whenever a receipt carries W's episode key without W. It changes nothing.

**Evidence (signal only).** New `projectMomentum` reasons:

- `wake-receipted`, `wake-cancelled`, `receipt-unknown`, `held`, `held-by`, `held-unresolved`;
- `episode-receipt`, `unbacked-marker`, `binding-mismatch`, `rollout-unavailable`;
- `stale-generation`, `momentum-outstanding`;
- `stall-to-next-step` and `chain-link` (§7);
- `draining`, `input-unreadable`, `scan-unknown`, `takeover-unfenced`, `repair-cleared`, `repair-respawned`, `outcome-unknown`;
- `background-hold`, `owner-turn-hold` (§5), `double-send`, `unattributed-send`, `prefix-without-send`;
- `double-nudge`, recorded when one turn's receipt resolves to two or more distinct reservations, from any sources. Markers that are aliases of one reservation (W and K, §4.2) count once (internal D1).

With a distinct reservation for every source, a stopgap wake and a Momentum wake for the same episode are two reservations, and `double-nudge` sees them (GPT r2-4). It is the fail metric this slice exists to drive to zero.

**An independent send log (GPT r4-5, internal N2).** `double-nudge` depends on receipts, so it is cross-checked without them.

- **Each send is logged at the lowest send layer.** That is the literal-send funnel in `src/core/tmuxLiteralSend.ts` (`buildLiteralSendArgs` and `chunkLiteralForTmux`), which the server's inject paths use. Each caller passes a source tag (internal P2). Every automated text sent into a project session gets a row in `project-momentum/sends/`: `{ sendId, session, source, deliveryId?, at }`. `source` is `reserved` when it came through `inject`, and `unreserved` for anything else.
- **Each send is attributed to a turn** from turn boundaries observed independently of receipts: the Codex envelope records and the Claude Stop events and prompt records, all captured on the same machine. A send belongs to the turn that opened after it and before the next turn end. The exception is a send matched to a `queued_command` record, which belongs to the turn already running when it was queued, as that record shows. Without this, a mid-turn queued send would read as a false `double-send` with the next turn's opening send (internal P4).
  - Two automated sends attributed to one turn are recorded as `double-send`.
  - A send whose turn cannot be determined, because no later boundary was observed or there is a capture gap, is reported separately as `unattributed-send` and never folded into either count.
- **Transcript prefix audit.** Separately, the capture counts automated prefixes (`[chief-of-staff automated`, `[momentum-wake`, and the stopgap's subject prefix) in user records. A prefix with no matching send row is recorded as `prefix-without-send`.

R107 replays one turn with two sends and two turns with one send each, both with receipts missing, and requires different results.

A binding in `s7` mode, whether it never switched or has finished draining (§4.3), has no reservation and no receipt, and its check-back is exactly today's (S7).

#### 4.2 The Chief of Staff's own restarts (internal N2)

`ChiefOfStaffLoop` sends `restart-inject` (or `restart-run`) to a stalled project and `redirect` to a drifting one or a refuted done claim, with no Momentum marker. S10 changes three things, for an enrolled project in an `s10` binding with the gate open:

- **The attempt path refuses while a delivery is held.** `ChiefOfStaffActionProtocol`'s pre-execution checks gain one: `momentum-outstanding` while the binding's reservation is non-terminal with a different delivery id (internal P4). The claim carries its delivery id, which is W for a Momentum wake and K otherwise. A Momentum wake declined by the backoff and retried as the same attempt has the same W, so it passes its own reservation. The check reads the replicated reservation on the lease holder. The owning machine's `reserve` enforces it again, as the authority. The loop treats `momentum-outstanding` like `next-action-not-allowed`: a retry on the next cadence, recorded as `cant-see` only once.
- **One delivery per restart, with an alias (internal D1).** The executor in `server.ts` reserves before it injects:
  - When the claim's payload carries a `[momentum-wake W]` marker (a Momentum wake), it reserves **one** delivery with id W, source `momentum`, and the Chief of Staff `idempotencyKey` K as an alias on the same row.
  - Otherwise (the Chief of Staff's own restart or redirect), it reserves K, source `cos`.

  The delivery row lists both ids. The matcher resolves both the `[chief-of-staff automated — not operator words; key K]` prefix and `[momentum-wake W]` to that one reservation. An ordinary wake therefore gives one row, one consumption and no `double-nudge` (R103).
- **`held-unresolved` is never answered with a restart** (§4.1).
- **A `turn-running` drop is not an attempt** (internal P8). When the intake drops the nudge before typing because a turn is running, the executor returns `dropped:turn-running`. The protocol records the intent as `refused` (reason `turn-running`), not `started`, so it never counts toward backoff, park or the breaker.

`restart-run` starts a fresh run when no live session exists, so there is no input box to double. It is not reserved.

#### 4.3 Leaving S10 mode: drain first (GPT r3-2)

A binding leaves S10 mode when the version gate closes, `projectMomentum.enabled` is turned off, or the owning machine drops it to `s7` (for example, the rollout becomes unavailable). It never leaves with a delivery outstanding:

- The owning machine sets the binding to `draining`, replicated in the reservation record. While draining, the intake refuses every automated nudge for that binding with `draining`. That covers the stopgap, Chief of Staff restarts, Momentum wakes and S7-style sends.
- Outstanding reservations are settled locally, by the same rules: consumption, cancellation by two reads with D2's rule, `outcome-unknown` from the no-respawn evidence rule (two idle `cleared` reads, an empty queue and capture through the sampled offset), the capture-unavailable recovery, or the escalation and repair path. Consumption comes from the local matcher, which keeps running for a draining binding even with the gate closed. It writes `local-receipt` rows into the owning machine's reservation ledger. While the gate is closed, no gated `wake-receipt` row is written (internal P2).
- When no reservation is non-terminal, the binding switches to `s7`, and only then may S7 sends go out. The drain has no timeout of its own. A stuck drain is a `held-unresolved` delivery, which goes to the repair path above.
- **Draining bindings stay visible to the stopgap** (post-cap, GPT r6-4). The parent's `GET /work/projects/momentum/enrolled` returns an empty list when Momentum is off. With S10, it keeps listing every draining binding, with mode `draining`, until that binding settles. It returns an empty list only when no binding is draining, even with the flag off. The response shape is `{ enabled, bindings: [{ key, mode }] }`. `enabled` reads `true` while any binding is draining, and each binding carries its `mode` (`s7`, `s10` or `draining`) (post-cap 2, internal v-1). With every stopgap action now going through the intake (§6), the list only informs the script; it authorizes nothing. While a binding is listed, the stopgap's actions for it go through the intake (§6), which refuses them with `draining`.
- The ledger and the drain live in the S10 build. Rolling back to an older build is therefore preceded by turning the flag off and waiting until no binding is draining. Bindings in `draining` are shown on `GET /work/projects/:key/momentum`.

### 5. The session's decision, as its Momentum records

The owner approved "project sessions that keep going on their own" (the November 28 decision page, the owner's "Yes" on November 28). The Chief of Staff ruled (09:48) that this reading is an implementation choice inside that direction. The session decides at every turn end through the records it already writes, and Momentum reads them at the turn end itself. No free text is ever parsed.

| The session's decision | How it is recorded | What Momentum does at that turn end |
|---|---|---|
| **Complete** | The node is done through the existing S2 write route: the session writes the node revision with its check (`POST /work/projects/:key/momentum/nodes`) and requests the check (`.../checks`). S2 derives `done` when the accepted check passes; a session cannot write `done` directly (the validator refuses it by design). | No wake for that node. When every node is done, no episode opens. |
| **Park** | A wait with a reason and its evidence (`POST /work/projects/:key/momentum/waits`), judged like any wait. A decision needed from the owner is a wait on the owner, which S12 routes to the Chief of Staff session. | No wake for the nodes the wait covers. |
| **Continue** | A turn ended and a node is still runnable: uncovered and not done. That holds whether this turn made progress or not (GPT r3-1). | A stop episode opens at this turn end, and the wake pass runs for that project at once. The next step is scheduled at this Stop, never left for a later reassessment. Whether it goes out at once or is held depends on the pacing (§7). After a turn with a linked change in a chain, it goes out at once. |

**A new episode after a consumed wake; the 5-minute filter is S7-only (GPT r5-3).** The ledger's `episode-recently-woken` check drops a second wake for the same episode within `EPISODE_WINDOW_MS` (5 minutes) and counts the drop as delivered. In an S10 binding that check is off, and the reservation is the only dedupe. When a turn that consumed a wake ends with runnable work left, it opens a **new** stop episode keyed by `sha256(bindingKey ‖ triggeringTurnId)` (post-cap, GPT r6-1). That key does not depend on the minute, so two stops in the same minute are two episodes. A replayed stop maps to the same key and id, and `reserve` returns its outcome without sending. The stopgap's `stopgap-wake` call names its idle start. The server maps it to its own open episode, as the parent matches stopgap keys within one interval, and uses the server's key. The S7 filter is unchanged for S7 bindings.

**Progress decides pacing, not whether to wake (GPT r3-1, amending the parent's stall rule).** The parent opened a stop episode only for a turn end with "no linked progress since the previous turn end". So a productive turn that ended with runnable work and no further session activity waited for a later scheduled reassessment (the S9 fix) to notice it. A turn end means the session has stopped and is waiting for input, so S10 treats every turn end that leaves a runnable uncovered node as a stop. The episode records `progressThisTurn`. That fact feeds the chain (§7.2) and the backoff. It never suppresses the wake. A session that really is still working, for example a Codex queued turn that starts right after, is covered by the intake's `turn-running` drop and the working hold (R95b).

Free text (an assistant message saying "parked", "done" or "waiting") never suppresses a wake or counts as a decision (R88).

**Momentum acts at the turn end itself.** The lease holder's timer pass (`leasePass`, every wait-check interval, 3 minutes) stays as the backstop. S10 adds a trigger:

- When the capturing machine holds the lease, and an assessment opens or continues an episode or a receipt releases a reservation, it calls `wake.tickOne(conversationKey)` once those records are durable.
- Otherwise it sends the lease holder a `momentum-turn-end` mesh nudge carrying only the conversation key. The nudge is never authority.

Three rules apply to the trigger:

- **Serialized per key, with a re-run (internal N4).** `tickOne` holds a per-key lock. A call that arrives while a run for that key is in progress, whether from another `tickOne` or from the timer pass reaching that key, marks the key dirty and is re-run once the current run ends. The global `tick()` no longer drops a key that a `tickOne` holds; it takes the next one.
- **No proxy working hold right after the turn end (internal N4).** At a Stop, `sessionWorking` can still read `working`. When the turn end that triggered this run is the freshest record for the session, with no newer activity, that pane-reading hold is skipped. The two server-derived holds below still apply.
- **Background hold (internal N1, revised for D1 and P6).** A session can end its turn while a subagent or background task it started is still running. That task's notification will open the next turn by itself, so a wake would be a needless nudge.
  - **Where it is computed.** The evidence exists only on the machine running the session. So the hold is computed there, at capture, and carried in the stop-record as `backgroundHold: { kind, startedAt, untilMs }`. The sources are a live subagent in `SubagentTracker` (a `start` without its `stop`), and the transcript's open background tasks, counted as `openBackgroundTasks` in `foldCleanStop.ts`. There is no hook-event source. The lease holder only reads the field.
  - **What holds.** Only a subagent, or a background task started since the previous turn end. A long-running shell, dev server or watch started earlier does not hold. A task that has already outlasted one full hold never holds again (D1).
  - **The bound.** The hold lasts at most `WORKING_HOLD_MAX_MS` (1 hour) from the Stop. It is released by the task-notification turn (a prompt record with `origin.kind: "task-notification"`), and when that turn ends it is assessed like any other. Past the bound, the wake goes out.
  - **The provisional exclusion.** A woken turn that ends with such a task still live writes a `binding-lifecycle` `background-live` event for that attempt's intent key. The fold excludes the attempt from `restartsWithoutProgress` and the breaker. The exclusion is provisional (D1): if no task-notification turn arrives within the bound, Momentum writes `background-live-void` for the same key and the attempt counts again. There is at most one `background-live` per episode. It is never a chain link.
- **Owner-turn hold (internal N1).** After a turn that the owner's own message opened, the wake is held for `projectMomentum.ownerTurnHoldMinutes` (default 5, clamped to [0, 30]; contested-cheap), because the owner may be about to write again. The turn is owner-opened when its opening record matches an intake row for an owner message from the Telegram or app inbound path. An owner message inside the hold ends it, because a new turn opens. Otherwise the wake goes out when the hold ends.
- **Rate limit (scalability).** The mesh nudge is limited per conversation key: at most one in flight and at most one every 10 seconds. Extra nudges are merged into the next one. Its reply is ignored.

**Any richer disposition later** must be written as, or bound to, a `wake-receipt`-style server record and consumed only after that record is durable (the 21:19 requirement). It is tracked as a commitment to Jobs and Projects (completion list item 16).

### 6. Contract for other nudges (the stopgap, any future dispatch)

Nothing on main dispatches into sessions today (Jobs and Projects, 09:44). For an S10 binding, every automated nudge, now or later, follows the same rule:

1. It is injected through the owning machine's session intake, which calls `reserve` and then `inject` (§4.1). The parent's 09:44 condition, "claim the attempt first", is met by `reserve`.
2. It carries `[momentum-wake <deliveryId>]` with its own delivery id, and the episode marker when it has one. For the stopgap, the id is `sha256("stopgap" ‖ episodeKey ‖ its own logged sequence number)`. For a future dispatch, it is the dispatcher's claim id.
3. On `momentum-outstanding` or `stale-generation`, it does not send.

**Stopgap direct sends (GPT r2-4, internal N2).** Today the stopgap's direct wake does not go through the intake. It goes out through `project-alignment-send.sh`, which posts to `/messages/send`, and the script presses Enter or Tab itself over SSH (`tmux_keys`). That changes for every project, in every mode (post-cap 2, GPT v-4):

- **One route for every stopgap action, in every mode (GPT r5-1, GPT v-4).** For every project, enrolled or not, every stopgap action goes through `POST /work/projects/:key/momentum/stopgap-wake`, a new server route routed to the owning intake. That covers its wake text and its Enter or Tab press. The route takes the episode key, the stopgap's sequence number and the action. The source comes from the route the server received the call on, never from marker text.
- **The intake picks the mode when it executes.**
  - For an `s10` binding, a wake is reserved and injected with source `stopgap`, and a key press is refused, because a stuck wake is the sentinel's and the repair path's job (§4.1).
  - For a `draining` binding, both are refused with `draining`.
  - For an `s7` binding, or a project that is not enrolled, the intake does what the script does today: it sends the wake text through the existing path, and presses Enter or Tab after reading the composer.

  The script itself never sends a wake, posts to `/messages/send` or presses a key for any project. So neither a mode nor an enrollment it read earlier can authorize anything.
- **Refusals** (internal P8). The route refuses an owner-paused or parked project with `paused` or `parked`, like the wake pass.
- **When the server cannot be reached**, the script takes no wake or key action for any project. That includes the stuck-composer Enter press it makes today for any Codex session whose composer holds text after 10 idle minutes. The stopgap's alarm note to the Chief of Staff still runs, and it now names each stuck composer it saw (session, machine, idle minutes) so the Machine Steward can repair it at once. This is the one behaviour change for projects that are not enrolled: the parent already notes that the stopgap needs the server to send any wake, and now its key presses need it too (Known gap 12).
- **"Enrolled" includes draining.** A binding listed as `draining` is shown as draining (§4.3). The intake is what refuses it.

This is an Echo-home change owned by Project Momentum (completion list item 12). The stopgap's later `alreadyWoken` post is a record of a send already reserved. With the gate open, the server honours `alreadyWoken` only when the owning machine's ledger holds a delivery row for that episode. Otherwise it is recorded as evidence and ignored. A session posting `alreadyWoken` for itself therefore suppresses nothing (R77b).

R63 replays a Momentum wake and a stopgap direct wake on the same episode. R66b replays a future dispatch racing Momentum's wake pass in both orders. The contract goes to Jobs and Projects as a tracked brief (completion list item 15), and the stopgap change goes on the completion list (item 12).

### 7. The progress-chained continuation, the measure, and the real timing

#### 7.1 The real pacing today (read from the code)

Every Momentum wake is a Chief of Staff `restart-inject` attempt. The attempt path refuses an attempt before `nextActionAllowedAt` (`next-action-not-allowed`). Momentum holds that as `declined` and retries it as the same attempt. `foldProjectCheckState` (`src/core/ChiefOfStaffStore.ts`) computes the time as follows:

- **No earlier attempt**: no hold.
**Stalled Momentum projects.** When a project is enrolled, stalled and eligible to wake, the next check and retry are due 30 minutes after the first delivered wake, then after one hour, two hours and four hours. Further intervals stay at four hours. A check can run earlier without permission to restart earlier. Count each started run or injection once by its intent. A refused, lost or dropped delivery, a registration alone and a redirect do not count. Verified progress resets the sequence. The existing floor and chain after progress still apply.

The third delivered wake in a run without progress sends one internal notice to the Chief with the reason. The owning machine first checks complete records and durably reserves the third intent before sending. The Chief loop submits the notice at most once through ordinary messaging. A crash or loss of leadership after reservation and before submission, or a refusal, can leave the Chief without the hint. The loop logs refusals and unconfirmed sends. Project retries continue independently. A delivered correction moves the deadline and consecutive corrections back off up to four hours without increasing the wake count. No owner message allowance is used. An inconclusive check or redirect does not end the run. A live stalled assessment can start the clock before the Chief has a verdict. The current wait and runnable step are checked again before acting. This retry path ignores both `maxRestartsWithoutProgress` and `breakerRestartsPerWeek`, including custom values. Both limits still apply elsewhere. Named waits, pauses, stops, closed projects, leadership, quotas and the list of eligible projects still take precedence.

*28 December 2026. This correction separates stalled retries from routine checks and records the single notice after three delivered wakes. The review stamp above applies to the earlier text.*

- **Backoff outside stalled retries**: the last attempt + cadence × 2^(n−1), with n the attempts since the last progress, and never less than one cadence. The cadence is the project's `checkCadenceHours`: 24 hours by default, never below `chiefOfStaff.minCadenceHours` (1 hour).
- **The S12a floor**: when a linked change landed in the interval since the last attempt, the next attempt is allowed `repeatWakeFloorHours` after it (1 hour by default). `clampMomentumPacing` holds that value between `minCadenceHours` and 24 hours, so going below 1 hour is a code change, not a config change.
- **The floor's budget**: at most `floorWakesPerWeek` (10) floor-shortened attempts in a rolling 7 days. Past that, the floor is off and the full cadence applies (24 hours), with no park.
- **Park outside stalled retries**: after 3 attempts without progress. The weekly breaker trips at more than 5 attempts not followed by progress.

So under round 2, a productive session that stalls after each step waited about an hour per step, and after 10 such steps in a week, a day per step. That defeats the owner's goal (internal N1).

#### 7.2 The progress-chained continuation (new, inside the Chief of Staff fold)

`foldProjectCheckState` gains one rule, so the Chief of Staff remains the only pacing authority. When the `momentum` pacing input is present and all three of these hold:

1. The last attempt was a Momentum wake consumed by a backed receipt.
2. That receipt's turn recorded a linked change inside the chain window (`linkedProgress: true`), shown by ordered evidence (GPT r4-3). The window runs from the delivery to the turn's `turnEndAt`. Turn-end fingerprints alone cannot say when a change happened, so the order comes from a baseline. The owning machine reads the linked sources' fingerprints just before `reserve`, as the baseline. The chain needs a change against that baseline. A change that existed before the delivery is in the baseline, so it never counts, which covers internal P3's `queued-mid-turn` case.

The window's end is bounded too (GPT r5-4). An assessment that runs after the Stop reads current fingerprints, which may include a change that landed after `turnEndAt`, such as a CI run finishing later. So the changed source must also carry its own event time (a commit's committed time, a pull request's update time, a check run's completion time). That time must fall strictly inside (`delivering` + ε, `turnEndAt` − ε) (post-cap, GPT r6-2 and internal P5). The lower bound excludes a change between the baseline read and the inject. For a `queued-mid-turn` receipt, the lower bound is `max(delivering, markerAt)` + ε, so progress made in the running turn before the wake was queued never counts (post-cap 2, internal v-2). Because the band takes ε at each end, a productive turn shorter than 2ε (60 seconds at the default) can never earn a chain link, and gets ordinary pacing. That is accepted with its cost stated (GPT v-1, corrected after the second verification read). Its next stall is still assessed at once at its own turn end (§5). The send then follows ordinary pacing, which is immediate when no earlier attempt sits inside the cadence. When the turn lands within an hour of the last attempt, the send waits for the 1-hour floor (Known gap 1). ε is a skew tolerance, default 30 seconds, between the source's clock and the owning machine's. The tolerance widens the uncertainty rather than the window: a change inside the skew band at either end counts as unordered.

The order is unknown, and no `chain-link` is written (`chain-order-unknown` evidence), when any of these holds:

- the baseline is missing (its read failed or timed out, or the delivery was adopted after a takeover);
- the changed source gives no event time;
- its event time falls outside (`delivering` + ε, `turnEndAt` − ε), including inside either skew band.

Then ordinary pacing applies.
3. Fewer than `chainedWakesPerDay` chained attempts were taken in the rolling 24 hours ending now.

Then `nextActionAllowedAt` is that receipt's `turnEndAt`. The next stall in the chain is woken at its own turn end.

**Which rule admitted each attempt is recorded (GPT r4-4, replacing round 4's internal P2 definition).** The fold returns, beside `nextActionAllowedAt`, `allowedBy`: `none`, `chain`, `floor` or `backoff`. The attempt path copies it onto the claim it executes as `admittedBy`. The `intent` validator in `ChiefOfStaffStore.ts` whitelists fields, so it is extended to accept `admittedBy`, one of the four values (internal P3). While the gate is open, every pool machine runs S10, so `admittedBy` is included in the canonical command that `holderSignature` signs, and the owning machine cannot alter it. Older builds strip it from stored copies. The fold then counts:

- the chain's daily cap over attempts with `admittedBy: chain`;
- `floorWakesInWindow` over attempts with `admittedBy: floor`.

A fallback wake taken under the floor at the chain's cap is `floor`, and it counts toward the weekly floor budget, whatever its predecessor was. An attempt recorded by an older build has no `admittedBy` and is counted by S12's existing rule. Round 3's fourth condition ("no delivery is held") stays out of the fold, because `reserve` enforces it.

Details:

- **Written to the Chief of Staff's journal.** When a receipt consumes a Momentum wake in a turn with a linked change, Momentum writes a `binding-lifecycle` record with the new event `chain-link`, carrying the consumed attempt's intent key, `turnOpenedAt`, `turnEndAt` and the linked change key. It uses the same writer and binding rules as S12's `linked-progress`. Older builds store and ignore unknown lifecycle events. The fold pairs a `chain-link` with the last attempt by intent key, and an unpaired one counts for nothing. The `chain-link` is written, and must be durable, before the turn-end trigger calls `tickOne`. A `chain-link` that arrives later on the lease holder by replication marks the key dirty, so the next attempt is re-folded (post-cap, internal P4).
- **Kept out of the floor budget.** A chained attempt is not counted in `floorWakesInWindow`. Like any progress-followed attempt, it does not count toward the breaker.
- **Its own cap.** `projectMomentum.chainedWakesPerDay`, default 24, clamped to [0, 48]. 0 turns the chain off. Classification: contested-cheap. 24 a day is roughly one an hour around the clock. It is dark behind the flag, a config value, and past it the existing floor applies, never a park.
- **Broken by a turn with no progress.** A woken turn without a linked change writes no `chain-link`, so the next attempt falls back to the floor or the backoff. A woken turn with no progress at all counts toward the park as today.

#### 7.3 The real timing after S10

For an enrolled project with the default 24-hour cadence:

| Case | Time from the stalled turn end to the next step being sent |
|---|---|
| First stall, with no earlier attempt, or the last one more than a cadence ago | Seconds (the turn-end trigger), plus the capture delay: Claude at the Stop, Codex up to the 30-second rollout poll. At most one 3-minute timer pass if the trigger is lost. |
| A stall in a productive chain: the last wake was consumed in a turn that made a linked change, including a turn that ends with runnable work and nothing after it | Seconds, at that turn end (the continuation is scheduled at the Stop), for up to 24 chained wakes in a rolling day. |
| A stall after linked progress that is not a chain link (for example, the session made progress without a consumed wake, or the chain's daily cap is used up), less than 1 hour after the last attempt | Held until 1 hour after the last attempt, for up to 10 such wakes a week. |
| The same, once the floor's 10-a-week budget is used up | Held until one cadence after the last attempt: up to 24 hours. |
| A first stall less than a cadence after an earlier attempt, with no linked change since | Held until that cadence is up: up to 24 hours. |
| A woken turn that ended with no progress | The next wake one cadence later (24 hours), then two cadences (48 hours). Parked after the third, and the project goes to the Chief of Staff. |
| A delivery is held (§4.1) | No next step until it resolves. A stuck one goes to repair as soon as the sentinel's escalation ends, or after three unreadable reads (about 9 minutes). |
| A binding is draining (§4.3) | No next step until its outstanding delivery settles. |
| The session ended its turn with a live subagent or background task | Held until that task's notification turn, at most 1 hour (`background-hold`). |
| The stalled turn was opened by the owner's own message | Held 5 minutes (`owner-turn-hold`), unless the owner writes again first. |

The session's own time to open the turn comes on top, and the measure includes it.

With the chain, the ruling's "no 30-minute wait" holds for productive chains, up to 24 steps a day. It does not hold for the cases in rows 3 to 8 (Known gaps 1 and 6). The unanswered fraction at 30 minutes (§7.4) measures how often that happens.

#### 7.4 The measure

**It starts at each eligible stall, not at each delivery (GPT r3-5).** Every eligible stall is tracked from its own turn end, whether or not a delivery ever follows. An eligible stall is a turn end that opens or continues a stop episode under §5 (a runnable uncovered node), on a project that is not owner-paused. A stall is tracked as a `stall-open` entry inside its stop-record, keeping its original `turnEndAt`. It is closed by one of three things:

- **answered**: a delivery is consumed. Its latency is the value below.
- **resolved without a nudge**: the session took another turn on its own (including a background task's notification turn), a wait came to cover the node, or the node was done.
- **owner-resumed** (internal N4): the next turn was opened by the owner's own message. It counts as unanswered in the 30-minute fraction, because the owner had to nudge.
- **still open**.

`stall-to-next-step`, for an answered stall, is the time from the stall's own turn end to the consuming record's `markerAt`. "Delivered" means receipted in a turn, not merely sent. It is recorded as `projectMomentum` evidence with:

- the milliseconds;
- the kind: `new-turn`, or `queued-mid-turn` (GPT r2-3). The two are reported as separate distributions, because a nudge queued into a running turn did not start a turn;
- the hold reason before the send: `none`, `chain`, `repeat-wake-floor`, `restart-backoff`, `held`, `working-hold`, `background-hold`, `owner-turn-hold` or `rollout-unavailable` (internal P8);
- the source of the delivery that answered it (`momentum`, `stopgap`, `cos` or `dispatch`), so the answered share is broken down by source (internal P8).

Alongside the answered latencies, every read reports two more figures:

- **the open stalls' age**: for each still-open stall, how long since its turn end, with its current hold reason (including `held`, `held-unresolved`, `draining` and `parked`);
- **the unanswered fraction at 30 minutes**: of the eligible stalls whose turn end is more than 30 minutes old in the window, the share that had no consumed delivery within 30 minutes and were not resolved without a nudge in that time. `owner-resumed` and `outcome-unknown` count as unanswered.

That fraction is the direct test of the 30-minute gap. A stall that never gets a delivery now counts against it instead of vanishing. All three figures are shown per project on `GET /work/projects/:key/momentum`, and as pool totals in the maturation read. This is the measurement the Chief of Staff ruling names. The Chief of Staff session reviews it after 20 eligible stalls (completion list item 17).

## Fixed limits

| Limit | Basis | Counterexample considered | Verdict |
|---|---|---|---|
| At most 8 delivery ids and 8 episode keys per receipt | a turn with more than one is already a `double-nudge`; 8 keeps the record well under the 80 KB line cap | 9 markers: the record keeps 8, the scan reads `unknown`, and the reservation stays held | invariant; basis: external-constraint; evidence: the replicated journal's record size cap |
| Scan window 2 MB per poll or Stop | the existing Codex tailer window (`MAX_READ`) | a turn larger than 2 MB: the cursor carries its markers across reads; a single longer line makes the turn `unknown` | invariant; basis: external-constraint; evidence: the tailer's existing read bound |
| One non-terminal reservation per binding, held at the owning machine | a nudge in an input box cannot be withdrawn, and two in one turn is the failure | a nudge truly lost with no confirmation possible: held, then `held-unresolved` and a machine-repair request | invariant; basis: irreversible-consequence |
| Two input reads with the session idle, one read-spacing apart | one read can catch a submit in flight | a read during the owner's typing: `present` holds | tunable floor (internal N9): default the wait-check interval (3 minutes), never below 60 seconds, never a single read |
| Turn-end trigger with the timer pass as backstop | the existing 3-minute `leasePass` | a lost trigger or crash: the next timer pass runs the same work | tunable floor (internal N9): the timer pass is the latency ceiling, and the trigger only shortens it |
| Mesh nudge: one in flight, one every 10 seconds per key | bursts of turn ends from one session | a session ending turns every second: one nudge in flight, the rest merged; the timer pass still covers it | tunable; it never delays a wake past the timer pass |
| Three `unknown` reads before `held-unresolved` (`input-unreadable`) | the reads are fail-closed, so a flapping capture gives `unknown` | a capture that is briefly unstable: one `present` or `cleared` read resets the count; the reservation is kept throughout | tunable floor: at least 2 reads, never releases |
| Takeover fence wait: 10 minutes, then a repair request | the fence is a record, not a time; the bound only decides when to ask for repair | a slow fence: still nothing is typed before it, and the repair request only asks | tunable floor: at least 2 read-spacings |
| Background hold: at most `WORKING_HOLD_MAX_MS` (1 hour) | a background task's notification opens the next turn by itself | a hung background task: the wake goes out at the bound | invariant within its bound; basis: external-constraint; evidence: `SubagentTracker` and the transcript's open background tasks, computed on the owning machine; a task started before the previous turn end, or one that already outlasted a hold, never holds |
| Owner-turn hold: 5 minutes | the owner may be mid-conversation | an owner who has left: the wake waits 5 minutes | contested-cheap; config `projectMomentum.ownerTurnHoldMinutes`, clamped [0, 30], dark behind the flag |
| Delivery outcomes kept 30 days | ids are per episode and attempt; a retry comes within minutes or hours | a retry after 30 days: the episode's attempts are long spent, and the minted intent's own state refuses it | tunable floor: at least 7 days |
| Chain skew tolerance ε: 30 seconds | the source's clock (GitHub) and the owning machine's clock differ | a change near either edge: counted as unordered, so it gets ordinary pacing, never a sooner wake | tunable floor: at least 5 seconds |
| Capture unavailable for 3 read-spacings before the recovery | a brief lookup failure should not respawn a session | a rollout gone for good: recovery after about 9 minutes, never a second nudge | tunable floor: at least 2 read-spacings |
| `turn-running` recheck: 20 seconds | a screen that still reads `working` just after the Stop | a session that really is working: the recheck finds it again and waits | tunable, under 30 seconds |
| Drain before leaving S10 mode | a reservation dropped while text sits in the box is exactly the double nudge | a drain that never ends: it is a `held-unresolved` delivery and goes to repair | invariant; basis: irreversible-consequence |
| Chained wakes: 24 per rolling day per project | about one an hour around the clock | a session making tiny progress every turn: capped at 24 a day, after which the floor and backoff apply | contested-cheap; config `projectMomentum.chainedWakesPerDay`, clamped [0, 48], dark behind the flag |

## Decision points touched

| Decision point | Classification | Floor and arbiter |
|---|---|---|
| Is this record a receipt for delivery D in turn T | invariant; basis: enumerable-domain; evidence: the exact token, the record kind and exclusion list, the turn envelope or `promptId`, and the capturing machine's own delivery row with `markerAt` not earlier than it | deterministic |
| Which session and turn a receipt binds to | invariant; basis: external-constraint; evidence: S7's incarnation-bound rollout lookup; instar's session record and the server-derived transcript path | deterministic; any mismatch is `unknown` |
| Does a binding run in S10 mode | invariant; basis: enumerable-domain; evidence: a resolved rollout and an established cursor (Codex), or a derived transcript binding (Claude), switched only at an episode boundary | deterministic; otherwise S7 |
| May a nudge be reserved and injected | invariant; basis: irreversible-consequence; evidence: the owning machine's per-binding ledger, its generation, and the ownership check | deterministic |
| Release of a reservation | invariant; basis: enumerable-domain; evidence: a backed receipt, a drop before typing, `inject-failed` before any key, or two idle `cleared` reads with an empty turn-end queue and capture through the sampled end offset, ending `cancelled` (every captured turn end since delivery scanned `none`) or `outcome-unknown` (a scan stays unknown); or the capture-unavailable recovery after a respawn | deterministic; time never releases |
| The `uncertain` settlement of a wake intent | invariant; basis: enumerable-domain; evidence: the reservation's terminal `outcome-unknown` | deterministic; paced like `lost` (backoff, never the chain) |
| A new episode after a consumed wake, keyed by binding and triggering turn | invariant; basis: enumerable-domain; evidence: the turn id of the triggering turn end | deterministic; the 5-minute same-episode filter is S7-only |
| The stopgap's mode | invariant; basis: irreversible-consequence; evidence: the binding's mode read by the owning intake at execution | deterministic; the script never acts on a mode it read earlier |
| Repair of a stuck or unreadable input box | invariant; basis: enumerable-domain; evidence: the sentinel's escalation finished, or three `unknown` reads; clear only on an exact HMAC match, then respawn | deterministic; never the owner (agent-fixable) |
| Takeover boundary | invariant; basis: external-constraint; evidence: a takeover or lease-lapse record with a higher fencing epoch | deterministic; no typing before the fence |
| Leaving S10 mode | invariant; basis: irreversible-consequence; evidence: no non-terminal reservation | deterministic: drain first |
| Hold at Stop for a live background task, or after an owner-opened turn | invariant (background, within its bound; basis: external-constraint; evidence: `SubagentTracker` and the transcript's open background tasks on the owning machine); contested-cheap (owner, 5 minutes) | deterministic, from server-derived evidence |
| Retry of a delivery id with a terminal outcome | invariant; basis: irreversible-consequence; evidence: a consumed wake retyped by a late retry lands as a second nudge that cannot be untyped | deterministic: the outcome is returned and nothing is typed |
| A turn end with a runnable uncovered node is a stop | invariant; basis: enumerable-domain; evidence: the turn end record and the tree | deterministic; progress changes only the pacing |
| `unknown` never makes a nudge go out sooner | invariant; basis: irreversible-consequence; evidence: a second nudge typed into one turn cannot be untyped, while holding costs at most the time until the next check | deterministic |
| Receipt before freshness and stop-record, matcher result before cursor | invariant; basis: external-constraint; evidence: the 21:19 requirement and the journal's per-origin order | deterministic |
| Chief of Staff restart while a delivery is held | invariant; basis: irreversible-consequence; evidence: a restart typed while the held wake is still in the input box submits with it as a double nudge that cannot be withdrawn | deterministic: refused `momentum-outstanding` |
| The progress-chained continuation | invariant within its cap; basis: enumerable-domain; evidence: a paired `chain-link` record with ordered evidence (the delivery-time baseline), a backed receipt, and `admittedBy` on each attempt | deterministic in the Chief of Staff fold; the cap is contested-cheap |
| Reading the session's decision | invariant; basis: enumerable-domain; evidence: node `done` derived by S2, a recorded wait, a runnable uncovered node | deterministic; no free text |
| Version gate (`stateSync.projectMomentumS10`) | invariant; basis: external-constraint; evidence: an older build's receive validator returns null for the `wake-receipt` and `delivery-reservation` types (`store-schema-rejected`), so those records are useless to any machine without the capability | deterministic |
| Whether to wake a stall at all | judgment-candidate (unchanged; not touched by S10) | the parent's judgment-candidate, with its floor and arbiter as declared there |

## Multi-machine posture

Unified.

- **Evidence where it lives.** The machine running the session reads its own rollout or transcript, and holds the binding's reservation and delivery ledgers. `machine-local-justification: physical-file-locality` covers the cursors and ledgers: the input box and the transcript exist only there. The reservation is replicated as a read model, and `wake-receipt` records replicate through the existing kind.
- **Lease moves.** The lease holder only asks. A successor holder re-mints with the same deterministic id, and the owning machine returns the existing reservation (R93).
- **Session moves.** The reservation moves with the binding: in the move handoff, or, for an unplanned takeover, from the replicated state once the takeover is fenced, decided by the new owner's own reads (§4.1). `turnSeq` restarts on the new capturing machine, and the gap check is per (binding, machine).
- **Mode** is decided by the owning machine and replicated in the reservation record, so every reader agrees which bindings are `s10`, `draining` or `s7`.
- **The version gate.** A new capability, `projectMomentumS10`, in the capacity heartbeat's `stateSyncReceive`, with `S10_RECORD_TYPES = ['wake-receipt', 'delivery-reservation']` and S12's gated writer pattern, re-read before every write. Pool membership comes from `machinePoolRegistry.getCapacities()`, the source S12's gate reads. Until every pool machine advertises the capability, no binding is in S10 mode. The `chain-link` lifecycle event is written only under the same gate.

## Rollback

An older build's receive validator returns `null` for a record type it does not know. `validateReplicatedEnvelope` reports that as `store-schema-rejected`, and `ReplicatedPeerStreamReader` skips the row and reads on. The Chief of Staff journal's older builds store and ignore unknown lifecycle events (S12 §7).

- **`projectMomentum.enabled` off, or the gate closed**: no new reservation is taken. Every `s10` binding drains first (§4.3): outstanding deliveries are settled on the owning machine, automated nudges are refused `draining` in the meantime, and only then does the binding return to `s7`. After that the Chief of Staff's `momentum-outstanding` check and the chain rule go inert, because the `momentum` pacing input carries the gate state, and Momentum is off as before.
- **A downgraded machine replaying history** skips `wake-receipt` and `delivery-reservation` rows, counts them as schema rejects, and ignores `chain-link` events. The counter rise is expected after a rollback and is named in the upgrade note.
- **Before rolling back below the S10 build**, turn `projectMomentum.enabled` off and wait until no binding is draining, as shown on the Momentum read route. S12 requires the same flag step.
- Nothing is deleted.

## Maturation plan

- **test-agent-live:** a throwaway test agent replays every case in Replay and test cases through the real capture, reservation, intake, Chief of Staff attempt path and input reads, on one Claude Code session and one Codex session. Two independent model readings must agree that each case got its expected receipt, reservation state and settlement before Echo runs it.
- **dev-agent-live:** live on every Echo project together with the parent Momentum step, once every pool machine advertises `stateSync.projectMomentumS10`.
- **fleet:** default-on only through a reviewed pull request, after the maturation review authorizes it, with the parent's fleet step.
- **graduation criterion:** the board reads:
  - `double-nudge` per week (target zero), with `double-send`, `unattributed-send` and `prefix-without-send` from the independent send log beside it;
  - `outcome-unknown` counts and background-hold durations;
  - the unanswered fraction at 30 minutes, and the ages of open stalls;
  - the `stall-to-next-step` distributions by kind and hold reason;
  - chain lengths;
  - the `held`, `held-unresolved` (by sub-cause), `draining` and repair counts;
  - `momentum-outstanding` refusals of Chief of Staff restarts;
  - the share of bindings in `s7` mode.

  It is raised after 20 eligible stalls across both engines. It promotes on judgment, never on a timer or a single number.
- **dark-window:** 2 weeks on Echo after the gate opens.
- **ladder:** projectMomentum

## Frontloaded Decisions

- **F1. Transport.** Momentum's own capture only. No managed Stop hook, no Stop route, no hook template change (CMT-2423).
- **F2. What counts as a receipt.** An exact delivery-id marker (a Momentum, stopgap or dispatch wake id, or the Chief of Staff key) in a user-role prompt or `queued_command` record of the bound turn. It is backed by the capturing machine's own delivery row, with `markerAt` not earlier than it. Episode markers are evidence only.
- **F3. Three-valued result.** `received`, `none`, `unknown`; `unknown` holds.
- **F4. Receipts only when needed.**
- **F5. Ordering.** Queue line, then receipt, then freshness and stop-record, then the cursor.
- **F6. One delivery authority.** The owning machine's atomic, generation-numbered reservation per binding. Every automated nudge goes through it, and it moves with the binding. It is released only by consumption, a confirmed cancellation that cannot race its own receipt, or `inject-failed` before any key. A stuck or unreadable delivery goes to the agent's repair (clear the box, then respawn), never to a restart and never to the owner.
- **F7. Deterministic ids.** `sha256(episodeKey ‖ attempt)`, protected by delivery-row ordering. No per-machine key. In S10 the episode key is `sha256(bindingKey ‖ triggeringTurnId)`.
- **F8. The session's decision is its records**, acted on at the turn end. No free text.
- **F9. The progress-chained continuation**, inside `foldProjectCheckState`, capped at 24 a day (contested-cheap), outside the floor budget. No other pacing changes.
- **F10. Server-derived Claude binding.**
- **F11. S10 mode only where the evidence exists.** A Codex binding needs a verified rollout. Otherwise it stays on S7.
- **F12. Chief of Staff restarts under the reservation.** Refused `momentum-outstanding` while a different delivery is held. A Momentum-originated restart is one delivery W, with K as its alias.
- **F13. Every stop is scheduled at its Stop.** A turn end that leaves a runnable uncovered node opens an episode and runs the wake pass at once. Progress decides the pacing, never whether to wake.
- **F14. Drain before leaving S10 mode; fence before typing after a takeover; repair, never the owner, for a stuck input box.** A respawn re-queues pending owner input. `outcome-unknown` ends a delivery whose outcome cannot be proven, either by the no-respawn evidence rule (two idle `cleared` reads, an empty queue and capture through the sampled offset) or, when capture is unavailable, after the incarnation is retired.
- **F15. Holds at Stop.** A background hold computed on the owning machine, only for subagents and background tasks started since the previous turn end, at most 1 hour, never twice for one task. Its attempt exclusion is provisional. An owner-turn hold of 5 minutes (contested-cheap).
- **F16. Independent accounting.** A durable outcome per delivery id, `admittedBy` on each attempt (signed while the gate is open), and a send log at the literal-send funnel attributed to observed turns.
- **F17. Settlement timing.** A backed receipt settles its wake at once. `outcome-unknown` settles as `uncertain`, paced like `lost`. A consumed wake's turn that ends with work left opens a new episode. The 5-minute same-episode filter is S7-only.
- **F18. The stopgap acts only through the owning intake**, for every project and in every mode. Unenrolled projects get the legacy behaviour, selected there. Draining bindings stay listed until they settle.
- **F19. Ordering against clocks.** The chain's change must be timed strictly inside (`delivering` + ε, `turnEndAt` − ε), with ε = 30 s (tunable floor, at least 5 s). Anything in the skew band, or untimed, gets ordinary pacing.

## Known gaps

These remain after this round, each with its floor:

1. **Not every stall gets a 30-minute-or-faster next step.** The chain closes the gap for productive chains, up to 24 steps a day. Some cases still wait:
   - A stall after progress that is not a chain link, within an hour of the last attempt, still waits for the 1-hour floor.
   - Past 10 floor wakes in a week, that case waits a full cadence (24 hours).
   - A first stall within a cadence of an earlier attempt with no linked change waits up to a cadence.
   - A woken turn with no progress waits a cadence on purpose.
   - A productive turn shorter than 60 seconds (2ε) earns no chain link, so its next stall within an hour of the last attempt waits for the 1-hour floor.

   The measure reports every case by hold reason, and the Chief of Staff review decides on any further pacing change.
2. **"Complete" is not a session write.** S2 refuses a session-written `done`. A node is done when its accepted check passes. The session drives that through the S2 routes, but cannot simply declare it.
3. **Cancellation depends on reading the input box.** The Codex composer observer and Claude's prompt-line reader exist, but neither is wired to Momentum yet (completion list item 9). Unreadable input now has a bounded path: three `unknown` reads become `held-unresolved` and go to the agent's repair (clear the box, then respawn), with the reservation kept. That is never a second nudge, but each repair costs a step's time, and a respawn costs the session's in-memory state.
4. **Codex bindings without a verified rollout stay on S7.** With the inbound delivery store off (Stage B inactive), those projects keep today's behaviour, including its double-nudge risk. The share of `s7` bindings is on the graduation read.
5. **Messages from other sessions and agents are not reserved.** Messages from other sessions or agents (`/messages/send`, Threadline) are not nudges under this spec, and they do not go through the reservation. They can share a turn with a nudge. The stopgap is no longer in this gap, because its wakes go through the reserving route (§6). Those other messages are still logged as `unreserved` sends, so `double-send` sees one that shares a turn with a nudge, even though `double-nudge` does not.
6. **Draining can delay a project's next step.** When the gate closes or the flag goes off, a binding with a delivery outstanding takes no automated nudge until that delivery settles or is repaired. The ages of open stalls show it as `draining`.
7. **Rollback is tested against the last pre-S10 release only.** The skip behaviour was confirmed in the current reader, not in every older build.
8. **Background detection covers what the owning machine can see.** The background hold uses `SubagentTracker` and the transcript's open background tasks, and holds only for work started since the previous turn end. A Codex session has no equivalent tracker today, so a Codex background process is held only by the pane-reading working hold and its 1-hour bound. A background task started earlier that is really about to notify gets one nudge it did not need.
9. **Senders outside the server process are seen only through the transcript audit** (internal P2). The send log sits in the server's literal-send funnel. A process that types into a pane by itself (an operator's own tmux, an old script) shows up only as `prefix-without-send`, and only if it uses an automated prefix.
10. **The capture-unavailable recovery can deliver an owner message twice** (post-cap). With no readable capture, the respawn cannot tell which owner messages were already read, so it re-enqueues all of those typed since the last observed turn opened. A double owner message is preferred over a lost one. It happens only after 3 read-spacings with no readable capture at all.

11. **A drain with the durable inbound queue off can wait on the repair path** (post-cap 2). A respawn is not taken while owner messages may be in the box and the queue cannot re-queue them (§4.1). A draining binding whose delivery needs a respawn then stays `held-unresolved`, and the repair request (`delivery-stuck`) says the queue is off. The Chief of Staff session's repair, which can turn the queue on or clear the box by hand, bounds it. Until then the binding takes no automated nudge.

12. **With the server unreachable, nothing presses Enter on a stuck composer** (final precision fix). The stopgap no longer presses keys for any project while the server is down, including unwatched Codex sessions it used to unstick. Floor: its alarm note names each stuck composer to the Chief of Staff, and the Machine Steward repairs it. A message can therefore sit unsent until that repair, or until the server returns and the intake handles the press.

13. **The clear-on-exact-match can race a paste tmux has received but not yet drawn** (found in the build review). The repair clears the input box only after reading an exact match of the stuck nudge, read again inside the per-session injection lock just before the key presses, and the presses run synchronously, so no send from this server process can come in between. A paste that tmux has already received but has not yet drawn on the pane is invisible to that read. An owner message pasted in that instant could therefore be cleared along with the nudge. Floor: the window is the few milliseconds between tmux accepting a paste and drawing it; owner messages arrive through the intake, whose sends are logged, and a respawn is skipped for a pass whenever an owner message was logged after the last read. The clear itself has no such check, so a message lost this way is not recovered automatically.

Closed in post-cap resolution 2: the R95 and ε conflict (stated and tested apart), the intake overriding a correct `working` reading, the re-queue picking consumed input, and the enrollment race (every stopgap action goes through the intake). Closed in the post-cap resolution: same-minute episode reuse (§5), pre-delivery changes in the chain window (§7.2), a drain blocked by lost capture (§4.1), the flag-off drain bypass (§4.3), and the intake's `turn-running` drop at Stop (§4.1). Closed in round 6: the stopgap's stale-mode bypass (§6), the stalled-poller cancel (§4.1), and the unbounded progress window (§7.2). Closed in round 5: internal round-4 N1 (Gap 8 records what remains), and round-4 N2's stopgap bypass (gap 5 narrowed). Closed in round 4: round 3's gap 6 (a takeover with a lagging stream) is now ended by the fence, with a 10-minute bound and a repair request (§4.1). Closed in round 3: a session forging its own claim (§6), and Chief of Staff restarts (§4.2).

## Open questions

*(none)*

## Replay and test cases

Unit cases (`tests/unit/momentum-wake-receipt.test.ts`, extended tailer, capture, reservation and Chief of Staff fold tests):

- C01 (salvaged): a fresh marker after the saved boundary is received; the older marker before the boundary is not.
- C02 (salvaged): another turn, a partial marker (`[momentum-wake abc]` against `abcd`), and a non-user record each give no receipt.
- C03 (salvaged, adapted): the same delivery id twice in one turn, a malformed complete line, and an incomplete last line give `unknown` (the last case waits; it is not read).
- C04: Codex, a user message carrying W1 inside the `task_started` T / `task_complete` T envelope, with a delivery row: received {W1} for T.
- C05: Codex, a `response_item` whose legacy `turn_id` disagrees with the open envelope, or a `task_complete` id that does not match: `unknown`.
- C06: Codex, a turn spanning three polls with the marker in the first: the cursor carries it, and the receipt lists W1 at `task_complete`.
- C07: Claude, a prompt record with the marker, then the Stop: received {W1, kind `new-turn`} for that prompt's `promptId`.
- C08: Claude, the marker only inside a `tool_result` block, or in an assistant message: `none`.
- C09: Claude, a Stop payload whose `session_id` or `transcript_path` differs from the derived values, or a record with another `sessionId`: `unknown`.
- C10: an assistant quoting the wake text back is never a receipt (both engines).
- C11: `allWakeMarkers` returns two wake markers, one Chief of Staff key and one episode marker from one text; `wakeMarkers` is unchanged.
- C12: a line with none of the tokens is not parsed (a parse spy counts zero calls); envelope lines are still parsed.
- C13: Claude `queued_command` attachment carrying W1 inside an open turn: received {W1, kind `queued-mid-turn`, `markerAt` = the attachment's time}.
- C14: Claude records with `isCompactSummary`, `isVisibleInTranscriptOnly`, `isSidechain`, `origin.kind: "task-notification"`, or another non-`human` origin, each carrying a marker: `none`.
- C15: Codex `turn_aborted` mid-turn, or a second `task_started` before `task_complete`: the open turn closes `unknown`.
- C16: a marker with no delivery row on the capturing machine, or with `markerAt` before its delivery row: not counted; `unbacked-marker` evidence.
- C17 (revised in rounds 3 and 4): `wakeIntentId(E, n)` is the same on every machine and on a lease successor. The Chief of Staff prefix with key X is matched as delivery id X for a `cos` reservation, and as an alias for a `momentum` reservation that lists X.
- C18 (revised in round 5): the reservation ledger. `reserve` refuses a second id with `momentum-outstanding`, returns the existing state for the same id, and bumps the generation. It returns the terminal outcome for an id that is `consumed`, `cancelled` or `outcome-unknown`, and types nothing. It allows a fresh reserve only after `inject-failed`. `inject` with an older generation, a stale fencing epoch or an active stand-down is refused and sends no key. `delivering` is fsynced before the first key.
- C19 (revised in rounds 4 and 5): `foldProjectCheckState` with a paired `chain-link`. `nextActionAllowedAt` equals the receipt's `turnEndAt`, and `allowedBy` is `chain`. The chain cap counts `admittedBy: chain`, and `floorWakesInWindow` counts `admittedBy: floor`. An attempt without `admittedBy` is counted by S12's rule. An unpaired `chain-link` changes nothing. A change already present in the delivery-time baseline writes no `chain-link`. A `background-live` event excludes its attempt from `restartsWithoutProgress`. With the `momentum` input null, the result is identical to S12's.
- C20 (new): one receipt with `[momentum-wake W]` and the Chief of Staff prefix K, where W lists K as an alias, resolves to one reservation and records no `double-nudge`. Two reservations in one turn record `double-nudge` once.
- C21 (new in round 4): the cancel precondition. Two `cleared` reads with a captured turn end since `delivering` whose scan is `unknown`, or with a turn-end line still in the queue, do not cancel. With every such scan `none` and the queue clear, they do.
- C22 (new): send attribution. Sends at t1 and t2 followed by one observed turn give `double-send`. Sends in two separate observed turns give no `double-send`. A send with no later boundary is `unattributed-send`. A transcript prefix with no send row is `prefix-without-send`.

Capture, reservation and wake-pass cases (added to the §10 replay in `MomentumReplay`):

- R60: W1 lands in turn T and T ends with no progress. The receipt consumes W1. W2 is minted one interval after T's end and sent when the Chief of Staff's next-action time allows (one cadence), exactly once.
- R61: the owner's own message opens and ends a turn after W1's delivery, W1 not in it. W1 stays held. The owning machine reads the input `cleared` twice, with the session idle at both: W1 is cancelled (`not-received-cancelled`) and the generation bumps. W2 goes out at the next-action time, exactly once.
- R62: the Codex composer holds W1 with no turn end, session idle. The input reads `present`, and W1 is held. W1 is later submitted and receipted. W2 is never minted.
- R62b (revised in rounds 3 and 4, both engines): the same, but W1 is never submitted. The StuckInputSentinel's Enter escalation runs first. If its submission is receipted, W1 is consumed. If the text is still `present` when the escalation ends, W1 is recorded `held-unresolved` at once (not at the next-action time), and a `cos-request` (`delivery-stuck`) is written. The repair clears the box (exact HMAC match), two `cleared` reads cancel W1, and W2 then goes out under the pacing. Variant: clearing fails, so the session is respawned, the new pane reads `cleared` twice, and W1 is cancelled. No Chief of Staff restart and no owner card at any point. Run on a Claude session and a Codex session.
- R62c: W1 is pending in the composer when the next-action time arrives. W2 is refused `momentum-outstanding`. The owner's text and W1 are then submitted together. The receipt lists W1 only, one nudge is accepted, and no `double-nudge` is recorded.
- R62d (corrected in round 3, internal N6): an unrelated turn completes without W1 while W1 sits in Codex's queued-message list. The composer reads `cleared`, but Codex starts the queued turn at once, so the session is not idle at the reads and W1 is not released. The queued turn carries W1, the receipt consumes it, and zero W2.
- R63 (replayed in round 3, revised in rounds 4 and 5): a Momentum wake W1 and a stopgap wake S1, sent through `stopgap-wake`, for the same episode E. Whichever reserves first is delivered, and the other is refused `momentum-outstanding`. The send log holds exactly one automated send for that turn. The script makes no `tmux_keys` press and no `/messages/send` call for the binding. Round 3's bypass variant is removed: with the drain (§4.3), closing the gate between the two refuses S1 with `draining` (R107).
- R64: the receipt write is refused. No freshness is written and the cursor waits. W1 stays held. The retry writes receipt, then freshness.
- R65: a freshness with `receiptScan: written` arrives but its receipt is missing: `receipt-unknown`, W1 stays held.
- R66: during an outage of the wake-request route (503), the stopgap sends a direct wake through the intake while Momentum's W1 for E is outstanding. The intake refuses it `momentum-outstanding`, and the stopgap does not send. `episode-receipt` evidence appears only if a later receipt carries E without W1.
- R66b: a future dispatch and Momentum's wake pass race on one binding, in both orders. The second `reserve` gets `momentum-outstanding`. Exactly one delivery is typed.
- R67: a lease transfer between W1's send and its check-back. The new holder settles from the same receipt and reservation state with the same result.
- R68: the session moves to another machine after W1's send, with a planned handoff. The reservation travels in the handoff. W1's old pane ends with the move, the new owner's two reads find the input clear, W1 is cancelled, and W2 is reserved there.
- R69: a mixed pool with one machine lacking `projectMomentumS10`. Every binding is in `s7` mode, and every check-back matches S7's results on the same inputs.
- R70: a session copies a delivered wake's marker into a later prompt of its own. The second occurrence is in another turn. W1 was consumed by its first turn, nothing changes, and no `double-nudge` is recorded.
- R70b: a session types `[momentum-wake X]` before X is delivered. The marker is earlier than X's delivery row and is not counted. The intake does not drop X, and X is delivered and receipted.
- R71: `projectMomentum.enabled` off: no cursor writes beyond today's, no receipt, no reservation, no check-back change.
- R72: an older queue line with no `turnId`, `turnSeq` or `receipt` field: assessed exactly as today.
- R73: the session moves A to B, and W1 is delivered and receipted on B. B's receipt has not replicated to the lease holder at its check-back. W1 shows held, and nothing is minted (B's reservation would refuse it anyway). When the receipt arrives, W1 is consumed.
- R74 (revised in round 3, GPT r2-5): an idle Codex project with the inbound store on is enrolled, and the stopgap's wake-request arrives in the same second. The route resolves the rollout and establishes the cursor, then switches the binding to `s10` at the episode boundary. W1 lands in the next turn and the receipt lists W1. Variant: the lookup has not resolved yet. The binding stays `s7`, the wake-request path wakes it as today, and nothing waits on a cursor.
- R75: one machine is rolled back to the last pre-S10 release after receipts, reservations and `chain-link` events are committed, and it replays from an earlier cursor. The S10 rows are skipped as `store-schema-rejected`, `chain-link` is ignored, the stream continues, and that machine's check-backs are S7's.
- R76 (revised in round 3): a session computes `sha256(E ‖ 2)` and types the marker before W2 exists. When W2 is later delivered under that same id, the typed marker is earlier than the delivery row and does not count. W2's own delivered text is what consumes it.
- R77: a session types `[momentum-episode E]` for its open episode. Only `episode-receipt` evidence is recorded, and W1's state is unchanged.
- R77b (revised in round 3): a session posts `alreadyWoken` for its own open episode and sends nothing. The owning machine's ledger has no delivery row for E, so the post is recorded as evidence and ignored. Momentum's W1 is reserved and delivered normally.
- R78 (revised in round 3, GPT r2-3): a Claude session receives W1 while a turn is running, recorded as a `queued_command` attachment. It is received as kind `queued-mid-turn`, with `markerAt` equal to the attachment's time, which is later than W1's delivery row. The receiver gate's duplicate check uses `markerAt`, so a routed re-send of W1 is dropped. `stall-to-next-step` records it in the `queued-mid-turn` distribution, from the stalled turn end to `markerAt`, never from the earlier turn open.
- R79: a forged `/hooks/events` Stop names a different `transcript_path`, or a symlink that resolves outside `projects/<cwd>`. The derived path is used, the scan is `unknown`, and W1 stays held.
- R80: a marker inside a compact summary, a sidechain record or a task-notification record: `none`.
- R81: a turn after W1's delivery whose freshness says `not-needed`, or receipts within one (binding, machine) pair with a `turnSeq` gap: `receipt-unknown`, W1 stays held.
- R82: the S10 gate closes between two turn ends. The second turn end writes freshness the S7 way, the cursor advances, and the binding drops to `s7`.
- R83: a turn end skipped after five tries writes freshness with `receiptScan: unknown`. W1 stays held.
- R84: Codex `turn_aborted` in the turn that carried W1: that turn is `unknown`, and W1 stays held until a later receipt or a cancellation.
- R85: one user message carries two delivery markers. Both are found, and `double-nudge` is recorded once.
- R86: three turn ends, one per decision. (a) Every node done through S2: no wake. (b) Every runnable node covered by a recorded wait: no wake. (c) A runnable uncovered node with no progress: W1 is sent from the turn-end trigger in the same capture. Variant: the non-holder's mesh nudge is lost, and the timer pass sends W1 within one interval.
- R87: `stall-to-next-step` is recorded with hold reason `none` for a first stall, `repeat-wake-floor` for a non-chain stall after progress within the hour, and `restart-backoff` for a woken turn with no progress.
- R88: the session's assistant message says "parked, waiting on review" with no wait record. The stall is woken as usual.
- R89: the server stops after writing the matcher result into the queue line, before the cursor commits. On restart, the same receipt key is written once.
- R90: `commitThrough(X)` mid-turn saves the open turn's id and markers up to X. After a restart, the turn's `task_complete` produces the receipt with W1.
- R91 (new, internal N2): W1 is delivered and stuck in the input box. The Chief of Staff's tick finds the project `stalled` and claims `restart-inject`. The attempt path refuses it `momentum-outstanding`, and the loop retries on the next cadence. When W1 resolves `held-unresolved`, a `cos-request` (`delivery-stuck`) is written, and still no restart is typed. Variant: the restart reserves first. Its inject carries the Chief of Staff prefix with key K. Momentum's W1 is refused `momentum-outstanding`. The receipt lists K as a backed delivery (source `cos`) and the reservation is consumed.
- R92 (new, GPT r2-5): with the Codex inbound delivery store disabled, an enrolled Codex project stays in `s7` mode. `rollout-unavailable` is recorded once, it is woken through the wake-request path exactly as the S7 replay expects, and no wake is held as `capture-not-ready`.
- R93 (new in round 3, extended in round 5, GPT r4-1): lease holder H1 mints W1, and the owning machine O reserves and injects it. H1 stops before W1's intent replicates. H2 takes the lease, finds no W1 intent, and mints attempt 1 again with the same id. O's `reserve` returns W1's existing `delivered` state, nothing is typed twice, and H2 records W1 as sent. Extended: the receipt consumes W1, then another delivery X is reserved and consumed, and then a stale retry of W1 arrives. `reserve` returns `consumed`, the send log shows zero sends for the retry, and exactly one W1 delivery in total.
- R94 (new, GPT r2-1): a future dispatcher reserves D1 (generation g) and pauses before `inject`. O's two idle reads find the input clear, so D1 is cancelled and the generation becomes g+1. Momentum reserves W1 (g+2) and it is delivered. The dispatcher resumes with `inject(D1, g)` and is refused `stale-generation`, with no key typed. Exactly one nudge in the turn.
- R95 (new in round 3, revised in rounds 4 and 6, GPT r3-1 and r5-3): a productive chain of 12 steps. Each woken turn makes a linked change and ends with exactly one runnable uncovered node, and there is no further session activity after that Stop (no new turn, no reassessment due). Each continuation is scheduled at that Stop: the episode opens with `progressThisTurn: true`, and the next wake is sent from the turn-end trigger with zero holds. The result is 12 `chain-link` records and 12 `stall-to-next-step` values with hold reason `chain`. None are counted in `floorWakesInWindow`. No wake depends on a scheduled reassessment, which the test disables. Round 6 adds two short consecutive turns, each under 5 minutes: each consumed receipt settles its wake at once, and the next turn end opens a new episode. The send log records two real pane sends, one per turn, with no `episode-recently-woken` drop. Post-cap (GPT r6-1), corrected in post-cap 2 (GPT v-1): episode identity is tested apart from chain admission, with a stubbed clock. Both stops land in the same calendar minute and get two episode keys from their turn ids. One stop is then replayed through the queue, and its key and id repeat, so `reserve` returns `consumed`. The send log shows exactly 2 sends in total. In this sub-case the second turn lasts under 60 seconds, so it earns no `chain-link`, and its wake's hold reason is whatever ordinary pacing gives. The 12-step chain above uses turns longer than 2ε.
- R95b (new, GPT r3-1): a session with no earlier attempt makes progress on its own and ends its turn with a runnable node. A wake is sent at that Stop (hold reason `none`). Variant: Codex starts a queued turn right after. The intake's `turn-running` drop cancels the reservation before anything is typed, and nothing is doubled.
- R95c (new post-cap, internal D1): right after a Stop, the screen reads `working` for 5 seconds. The newest record for the session is the triggering turn end, so the intake does not apply the `turn-running` drop, and one send lands within seconds. Variant: a newer record shows a real new turn. The drop applies, the reservation is cancelled at once, the intent is `refused` (`turn-running`), and `tickOne` re-runs after 20 seconds, with exactly one send once the turn ends. Post-cap 2 (GPT v-2): a Codex queued turn has written `task_started` to the rollout, but the 30-second poller has not read it, so the newest captured record is still the triggering `task_complete`. The intake samples the rollout end and catches up, finds the `task_started`, keeps the `working` reading, and drops. No wake is typed into the running turn.
- R96 (new in round 3, extended in round 5, GPT r4-4): the chain reaches 24 wakes with `admittedBy: chain` in a rolling day. The 25th stall falls back to the 1-hour floor (hold reason `repeat-wake-floor`). Once it executes, it carries `admittedBy: floor`: the chain count stays 24 and `floorWakesInWindow` rises by 1. The chain resumes once the rolling day frees a slot.
- R97 (new, internal N1): in a chain, a woken turn makes no linked change. No `chain-link` is written, and the next wake waits one cadence (hold reason `restart-backoff`). The chain starts again only after a later consumed wake's turn makes progress.
- R98 (new, internal N1, the floor turning off): 10 non-chain floor-shortened wakes in 7 days. The 11th non-chain stall after progress waits a full cadence (24 hours), not the floor, and is not parked. Chained wakes in the same week are unaffected.
- R99 (new, internal N4): a `tickOne` for key K arrives while the timer pass is inside K. It is marked dirty and re-run once, and the wake goes out from the re-run, exactly once. At a Stop where `sessionWorking` still reads `working` but the triggering turn end is the freshest record, the working hold is skipped.
- R100 (new, internal N5): W1 is delivered on A. The session resumes on B (`turnSeq` restarts at 1 there). B's first receipt follows A's last with no gap reported, while a missing number within B's own sequence after the delivery reads `unknown`.
- R101 (new, internal N8): the intake's inject fails before any key is sent (no live session). The reservation ends `inject-failed` and is released. A later re-send of the same id is not dropped as `duplicate-wake`. A failure after typing began leaves `delivering`, which the input reads decide.
- R102 (new, scalability): a non-holder captures 30 turn ends for one key within 10 seconds. One mesh nudge is in flight and the rest are merged. The lease holder runs `tickOne` at most twice, and the timer pass still covers the key.
- R103 (new, internal D1): a normal Momentum wake W through the Chief of Staff executor with key K gives one reservation row (id W, alias K, source `momentum`). It is consumed once by a receipt carrying both markers, with zero `double-nudge` and an injection count of 1.
- R104 (new, internal D2): W1 is delivered, and its turn end is captured but its receipt write is delayed past both `cleared` reads (the turn-end line is still in the queue). W1 is not cancelled. The receipt then lands and consumes W1, and no W2 is minted.
- R105 (new, GPT r3-3, internal D3): owner O types W1 and crashes before the `delivering` row or the reservation replicates. N takes the conversation over. Until a takeover record fences O, N refuses all reserves with `reservation-unknown` and types nothing. Once fenced, N adopts W1 from the lease holder's `sent` intent as `delivering`. N's own pane reads `cleared` twice with no captured turn end listing W1, so W1 is cancelled and W2 is delivered on N. Injections into the live session: 1. Variant: no fence within 10 minutes. The binding stays held, a `delivery-stuck` request with `takeover-unfenced` is raised, and nothing is typed.
- R106 (new, GPT r3-4, Codex): W1's composer reads `unknown` three times in a row. W1 is recorded `held-unresolved` (`input-unreadable`) with the reservation kept. The repair skips clearing (no exact match) and respawns the session, two `cleared` reads cancel W1, and W2 goes out once. A `present` read in between resets the count.
- R106b (new, GPT r3-4, Claude): the same with the Claude prompt-line reader.
- R107 (new in round 4, revised in round 5, GPT r3-2 and r4-5): the gate closes while W1 sits in the composer. The binding goes to `draining`. A stopgap send and a Chief of Staff restart are both refused `draining`. The send log shows one automated send until W1 is consumed, or cancelled after repair. Only then does the binding switch to `s7`, and the next S7 send is attributed to a later turn. Two traces with all receipts suppressed must give different results: (a) two sends attributed to one observed turn give `double-send`; (b) one send in each of two observed turns gives no `double-send`. Post-cap (GPT r6-4): `projectMomentum.enabled` is turned off while W1 is still in the composer, and the stopgap refreshes enrollment. The list still holds the binding with mode `draining`. The stopgap's wake and Enter press go to `stopgap-wake` and are refused `draining`. The pane receives zero direct keystrokes from the script. The list empties only after W1 settles.
- R108 (new in round 4, extended in round 5, internal N4): four eligible stalls. One is answered in 2 minutes. One is held by a stuck delivery for 45 minutes and then repaired. One is still open after 40 minutes because the project is parked. One is ended at 35 minutes by the owner's own message (`owner-resumed`). The read shows one latency value, three open or late stalls with their ages and reasons, and an unanswered fraction at 30 minutes of 3/4.
- R109 (new, internal N1): a Claude turn ends while a subagent it started is still live, with one runnable node. The wake is held as `background-hold`, and no reservation is taken. The subagent finishes and its task-notification turn opens and ends. That turn is assessed: with progress, no wake; with runnable work and none, a wake at its Stop. Variant: the subagent is still live after 1 hour, and the wake goes out at the bound.
- R110 (new, internal N1): a woken turn ends while a background task it started is still live, with no linked change. A `background-live` event is written, the fold does not count the attempt in `restartsWithoutProgress`, the next allowed time is not doubled, no `chain-link` is written, and the project is not moved toward park.
- R111 (new, internal N1): a turn opened by the owner's message ends with runnable work. The wake is held 5 minutes (`owner-turn-hold`). Variant (a): the owner writes again at minute 3, a new turn opens, and no wake is sent. Variant (b): nothing happens, and the wake goes out at minute 5.
- R112 (new in round 5, revised in round 6): the server is unreachable for an enrolled project. The stopgap sends nothing and presses no key, whatever mode it last saw. Its alarm note still goes to the Chief of Staff. When the server returns, its wake goes through `stopgap-wake` with source `stopgap`. A session calling that route for itself gets a reservation like any other nudge, still one at a time. The route refuses a parked or owner-paused project.
- R113 (new, internal N3): W1 and the owner's text share the composer, so the exact match fails. Before the respawn, the owner's intake row is re-queued through `PendingInboundStore`, under the injection lock. After the respawn, the owner's message is delivered to the new pane once, W1 ends `cancelled`, and no owner text is lost. Post-cap 2 (GPT v-3): in the same turn, owner message M1 arrived as a `queued_command` that was consumed, and M2 is still in the box. After catch-up through the sampled offset, M1 matches its captured record and is not re-queued, while M2 is re-queued once. The new pane receives M2 only.
- R114 (new in round 5, revised in round 6, GPT r4-2 and r5-5): W1 is delivered, and its turn end is skipped after five tries (scan `unknown`). Variant (a), the gate closes with no further turn: two idle `cleared` reads, an empty queue and a captured sampled offset end W1 as `outcome-unknown` with no respawn, and the binding switches to `s7`. Variant (b), the gate stays open: the same evidence ends W1 as `outcome-unknown`, the intent settles `uncertain`, W2 is minted under the backoff, and it is delivered and consumed. The project continues. `outcome-unknown` is counted in the metrics and as unanswered.
- R115 (new in round 5, extended in round 6, GPT r4-3 and r5-4): a `queued-mid-turn` receipt whose fingerprint change was already in the delivery-time baseline writes no `chain-link`. One whose change is new against the baseline, with a commit time at or before `turnEndAt`, writes one. A CI run that completes after the Stop but before the queue drains changes the fingerprint with an event time after `turnEndAt`, so `chain-order-unknown` is recorded and ordinary pacing applies. A delivery adopted after a takeover, or one whose baseline read timed out, has no baseline and is handled the same way. Post-cap (GPT r6-2, internal P5): a CI run completes between the baseline read and the `delivering` row. Its change is not in the baseline, but its event time is before `delivering` + ε, so it is unordered and no `chain-link` is written. A commit stamped 10 seconds before `turnEndAt` falls in the skew band and is also unordered. A commit 2 minutes after `delivering` and 2 minutes before `turnEndAt` writes a `chain-link`.
- R116 (new, GPT r5-1): the stopgap reads a binding as `s7`. The owning machine then promotes it to `s10`, and Momentum reserves and injects W1. The stopgap's wake and its Enter press arrive at `stopgap-wake`. The intake executes in `s10`: the wake is refused `momentum-outstanding` and the key press is refused. The send log holds one automated send, and the pane received no stopgap keystroke.
- R117 (new, GPT r5-2): the Codex rollout poller is stalled. W1 has been submitted, and its `task_complete` is in the rollout but unread. The composer reads `cleared` twice while idle, and the turn-end queue is empty. The sampled rollout end is past the capture cursor, so W1 is not cancelled. When the poller resumes, the receipt consumes W1 and no second wake is minted.
- R118 (new, internal D1): a session starts a persistent background shell (a dev server) and keeps working across many turns. At the first Stop after it started, the wake is held once. The shell outlasts the hour, so the wake goes out at the bound. At every later Stop the same shell causes no hold. A woken turn that ended with it live writes `background-live`, then `background-live-void` when no notification turn arrives within the bound. The attempt counts again, and the project can park.
- R119 (new post-cap, GPT r6-3): the gate closes while W1 is delivered, the composer is empty and the session is idle, and the rollout is then lost for good (the file is gone, with no successor). No end offset can be sampled. After 3 read-spacings, W1 is `held-unresolved` (`capture-unavailable`). Owner messages typed since the last observed turn opened are re-enqueued under derived ids, and the session is respawned. W1 ends `outcome-unknown` and its intent settles `uncertain`. The binding finishes draining to `s7`, and nothing is typed twice.
- R120 (new post-cap 2, GPT v-4): the stopgap fetches the enrolled list, which omits project P. Momentum then enrolls P, promotes it to `s10`, and reserves and delivers W1. The stopgap's wake and Enter press for P arrive at `stopgap-wake`, because every stopgap action goes there. The intake executes in `s10`: the wake is refused `momentum-outstanding` and the key press is refused. The pane receives zero script keystrokes, and the send log holds one automated send.
- R121 (new post-cap 2, internal v-3): the durable inbound queue is off. A draining binding's W1 needs a respawn (`present` without an exact match), and an owner message may be in the box. The respawn is not taken. W1 stays `held-unresolved`, a `delivery-stuck` request says the queue is off, and the binding takes no automated nudge. When the repair clears the box by hand, or turns the queue on, two `cleared` reads settle W1 and the drain finishes.
- R122 (new, final precision fix): the server is unreachable, and an unwatched Codex project's composer has held text for 12 idle minutes. The stopgap presses no key and posts nothing. Its alarm note to the Chief of Staff names that session, its machine and the idle minutes. When the server returns, the stopgap's Enter press goes through `stopgap-wake`, and the intake executes the legacy behaviour for the unwatched project (read the composer, press Enter).

Integration (`tests/integration/`): the capture runtime with a real queue, a fixture Codex rollout and a fixture Claude transcript, through `subscribeStop` and the Codex poll. The test writes the queue line, `wake-receipt` and `momentum-freshness` into the real momentum journal, through the real reservation ledger and intake, with a fixture pane for the input reads. The Chief of Staff attempt path refuses with `momentum-outstanding`, and the fold applies the chain. Also covered: the downgrade skip with the pre-S10 validator, and the inbound store disabled.

E2E (`tests/e2e/`): on the production init path, with the flag on and the gate open on a single-machine pool, one Stop with a marked, delivered prompt produces a durable reservation (consumed), a `wake-receipt` and a `stall-to-next-step` value. This is the feature-is-alive test.

Wiring test: the gated writers, the reservation ledger in the intake and the Chief of Staff executor, the protocol's `momentum-outstanding` check, the input readers, the turn-end trigger and its rate limit, and the chain rule's `momentum` input are all real, not no-ops.

## Completion list

1. `src/core/MomentumWakeReceipt.ts` (adapted from the salvaged `ManagedCodexStopReceipt.ts`, with the provenance in the header and PR 3817's authorship kept with a co-author trailer), `allWakeMarkers` with the Chief of Staff prefix, and `tests/unit/momentum-wake-receipt.test.ts` (C01 to C17).
2. `src/core/MomentumCodexTurnEnds.ts`: envelope tracking, `turn_aborted`, per-turn markers and `turnSeq` in the cursor, `commitThrough` saving the open turn, and `establish(rollout)`. `CodexTurnEnd` gains `turnId`, `turnSeq` and `receipt`.
3. A Claude transcript tailer (`src/core/MomentumClaudeTurnReceipts.ts`): its cursor, the server-derived binding, the realpath check, `queued_command` matching with `markerAt`, and the exclusion list.
4. `src/core/MomentumTurnEndQueue.ts`: the new optional `TurnEndEvent` fields; the matcher result written before the cursor commits.
5. `src/core/ProjectMomentumRecords.ts`: the `wake-receipt` and `delivery-reservation` types, writer `server`, strict validators, `S10_RECORD_TYPES`, `PROJECT_MOMENTUM_S10_CAPABILITY`, the gate and advert. The freshness validator accepts `turnRef`, `turnSeq`, `captureMachineId` and `receiptScan`. `cos-request` gains the cause `delivery-stuck`.
6. A new `src/core/MomentumDeliveryReservation.ts`: the per-binding ledger (lock, generation, states, mode, aliases, fsync), durable per-id outcomes, `outcome-unknown`, the delivery-time fingerprint baseline, `local-receipt` rows, `reserve` and `inject` with the fencing-epoch and stand-down refusals, the re-queue through `PendingInboundStore` under derived ids before a respawn, the new per-session injection lock in the intake, the sampled-offset cancel condition, the capture-unavailable recovery, the intake's freshest-record rule with its 20-second recheck, the turn-id episode key for S10, the enrolled list keeping draining bindings, the baseline read before `reserve` with its timeout, the cancel precondition (C21), the move-handoff import, the fenced takeover with its bound, the drain (§4.3), the escalation counters, and C18.
7. `src/core/MomentumCaptureService.ts`: every turn end with a runnable uncovered node opens an episode (`progressThisTurn`), amending the parent's stall rule; eligible-stall tracking (`stall-open`), open-stall ages and the unanswered fraction at 30 minutes; receipt-first ordering; S10 or S7 mode per binding; the §4.1 check-back; `tickOne` with its per-key lock, re-run and working-hold rule; the turn-end trigger; `held-unresolved` and the `cos-request`; the evidence reasons; `chain-link` writes; and `stall-to-next-step`.
8. `src/core/MomentumWakeLedger.ts` and the intake in `src/commands/server.ts`: `gateInject` calls `reserve` and `inject`. `recordDelivered` becomes the `delivering`, `delivered` and `inject-failed` row. The Chief of Staff executor reserves W with K as an alias for a Momentum wake, and K otherwise. The old owner's intake checks its fencing epoch before every `inject`.
9a. The send log in `src/core/tmuxLiteralSend.ts`, with callers tagging their source (`project-momentum/sends/`); turn attribution from observed boundaries, including queued sends; and the transcript prefix audit (C22).
9b. The background hold, computed at capture on the owning machine from `SubagentTracker` and the transcript's open background tasks and carried in the stop-record. Also the `background-live` and `background-live-void` lifecycle events with the fold's provisional exclusion, and the owner-turn hold with `projectMomentum.ownerTurnHoldMinutes`.
9. The input readers: `observeCodexComposerFrame` called with the HMAC of the full injected text, and `StuckInputSentinel`'s prompt-line reader exported, with an "escalation finished" signal. Both run on the owning machine behind its ownership check. The repair actions: clear the input box on an exact match, then respawn through the session refresh. The owner-card validator refuses the `delivery-stuck` cause.
10. `src/core/ChiefOfStaffActionProtocol.ts`: the `momentum-outstanding` pre-execution check, which lets the same delivery id pass. The claim carries its delivery id. `src/core/ChiefOfStaffLoop.ts`: handles it like `next-action-not-allowed`.
11. `src/core/ChiefOfStaffStore.ts`: `chain-link` and `background-live` added to `COS_LIFECYCLE_EVENTS` with their validators; `background-live-void` too; `allowedBy` returned by the fold; the `intent` validator accepts `admittedBy`. `src/core/ChiefOfStaffActionProtocol.ts`: `admittedBy` persisted on each executed claim and inside the signed canonical command while the gate is open; a `turn-running` drop recorded as `refused`. `foldProjectCheckState` gets the chain rule (C19). `src/core/ChiefOfStaffLoop.ts` `clampMomentumPacing` gets `chainedWakesPerDay`.
12. `src/server/projectMomentumStopgapRoutes.ts`: S10 mode switching at the episode boundary, `alreadyWoken` honoured only with a delivery row, and the new `POST /work/projects/:key/momentum/stopgap-wake` route. That route is routed to the owning intake, sets the source itself, uses stopgap delivery ids, picks S7 or S10 behaviour at execution, and refuses parked or paused projects. In an S10 binding the ledger's same-episode filter is off. **Echo-home change, owned by Project Momentum**: Echo's `.instar/scripts/project-wall-idle-check.py` sends every wake and every Enter or Tab press, for every project, through `stopgap-wake`, in every mode. It makes no `tmux_keys` press and no `project-alignment-send.sh` wake directly, including the stuck-composer Enter press. It takes no wake or key action while the server is unreachable, and its alarm note names each stuck composer.
13. The mesh `momentum-turn-end` command, with its per-key rate limit.
14. Replay cases R60 to R122 (with R95c) in `MomentumReplay`; the integration, E2E, downgrade, store-disabled and wiring tests above.
15. Jobs and Projects: confirm PR 3817 is closed with a pointer to this spec (their CMT-2423 item 4) before this slice merges, and send them the §6 contract (reserve through the intake, a delivery-id marker) as a tracked brief.
16. A commitment to Jobs and Projects for any richer session-declared disposition, bound to the §5 rule.
17. A commitment to the Chief of Staff session to review `stall-to-next-step`, the open-stall ages and the unanswered fraction at 30 minutes after 20 eligible stalls, with Known gaps 1.
18. Parent spec: an "As built (S10)" bullet under §6, and the §5.3 check-back, wake-trigger, single-delivery and pacing text pointing here. S12 spec: the chain beside §7's floor.
19. Agent awareness: one line in the Momentum capability entry of the CLAUDE.md template (`src/scaffold/templates.ts`). It says the session decides through its node, wait and progress records; that every automated nudge is reserved and receipted; that productive chains are woken at each turn end; and how to read `stall-to-next-step` and the binding mode (`GET /work/projects/:key/momentum`). No migration is needed.
20. An `upgrades/next` note in plain words, including the expected schema-reject count after a rollback.
21. The design note in Echo's agent home marked superseded for its S10 part, pointing here.

## Related work

```related-work-json
{
  "observedAt": "2026-12-19T02:24:12Z",
  "paths": [
    "src/core/MomentumCaptureService.ts",
    "src/core/StuckInputSentinel.ts",
    "src/core/MomentumContinuation.ts",
    "src/server/projectMomentumS10Runtime.ts"
  ],
  "keywords": [
    "project-momentum",
    "continuation"
  ],
  "mergedLookbackHours": 48,
  "sources": {
    "open-projects": {
      "coverage": "partial",
      "locator": "evidence:work/projects",
      "evidence": "Visible projects and existing ownership agreement for turn-end continuation.",
      "matchCount": 2,
      "matches": [
        {
          "ref": "Project Momentum",
          "decision": "extend",
          "reason": "Keep delivery under the existing project."
        },
        {
          "ref": "Jobs and Projects",
          "decision": "reuse",
          "reason": "Leave project selection with its existing owner."
        }
      ],
      "limit": "Visible list supplemented by agreements recorded in this specification."
    },
    "open-specs": {
      "coverage": "partial",
      "locator": "repo:docs/specs",
      "evidence": "Compared continuation and project specifications.",
      "matchCount": 3,
      "matches": [
        {
          "ref": "project-momentum-registry-additions",
          "decision": "extend",
          "reason": "Use its episode ledger and binding."
        },
        {
          "ref": "project-momentum-s12-states",
          "decision": "reuse",
          "reason": "Preserve the admission floor."
        },
        {
          "ref": "codex-task-ledger-self-continuation",
          "decision": "set-aside",
          "reason": "Task ledger decisions do not own project delivery."
        }
      ],
      "limit": "Keyword results include unrelated uses of continuation. Only overlapping behavior is listed."
    },
    "open-prs": {
      "coverage": "checked",
      "locator": "https://github.com/JKHeadley/instar/pull/4179",
      "evidence": "Claim check on capture, prompt, continuation and runtime.",
      "matchCount": 1,
      "matches": [
        {
          "ref": "#4179",
          "decision": "extend",
          "reason": "Repair the original turn-end change against current main."
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "locator": "evidence:claim-check",
      "evidence": "No matching landing identified for the named continuation paths.",
      "matchCount": 0,
      "matches": [],
      "limit": "Limited to four representative paths and a two-day window."
    },
    "project-registry": {
      "coverage": "checked",
      "locator": "evidence:local-project-registry",
      "evidence": "The single registered workspace has no separate continuation owner.",
      "matchCount": 0,
      "matches": []
    }
  }
}
```
