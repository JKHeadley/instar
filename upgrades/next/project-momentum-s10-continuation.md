# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

This adds slice S10 of Project Momentum: turn-end continuation receipts (docs/specs/project-momentum-s10-continuation.md). It is off by default. It runs only when `projectMomentum.enabled` is on and every machine in the pool advertises the new capability `stateSync.projectMomentumS10`. Until then, every binding keeps the S7 behaviour exactly.

- **Receipts.** A new matcher (`MomentumWakeReceipt.ts`) reads the session's own record of each turn: the Codex rollout's turn envelope, or the Claude Code transcript (`MomentumClaudeTurnReceipts.ts`, with the transcript path worked out on the server, never taken from the hook payload). It finds the exact delivery markers that arrived in that turn. The result is written as a new `wake-receipt` record before the turn's freshness and stop record, and before the capture cursor moves on.
- **One delivery authority per session.** The machine that runs the session keeps a durable reservation ledger (`MomentumDeliveryReservation.ts`). Every automated nudge into an S10 session goes through it: a Momentum wake, a stopgap wake, a Chief of Staff restart or redirect, and any future dispatch. Only one nudge can be outstanding at a time. A nudge is released only by a receipt that shows it landed, by proof that it never reached the input box, or by the agent repair path (clear the input box, then respawn the session). Time alone never releases one. A copy of each reservation replicates as a new `delivery-reservation` record, which other machines read.
- **Chief of Staff.** Restarts and redirects are refused with `momentum-outstanding` while a different delivery is held. Each attempt records which pacing rule admitted it (`admittedBy`), signed while the gate is open. Three new lifecycle events are added: `chain-link`, `background-live` and `background-live-void`.
- **The progress-chained continuation.** When a woken turn makes a linked change inside the delivery window, the next wake is allowed at that turn's end. It sits inside the Chief of Staff's own pacing fold, outside the one-hour floor's weekly budget, and has its own cap: `projectMomentum.chainedWakesPerDay` (default 24, from 0 to 48; 0 turns the chain off). The order of a change is checked against the source's own event time, with a clock-skew tolerance of `projectMomentum.chainSkewSeconds` (default 30, at least 5). The pull request and CI run readers now also return that event time.
- **Turn-end trigger and holds.** Momentum acts at the turn end itself instead of waiting for its 3-minute pass. It holds the wake while a subagent or a newly started background task is still running (at most one hour). It also holds it for `projectMomentum.ownerTurnHoldMinutes` (default 5, from 0 to 30) after a turn the owner's own message opened.
- **Measurement and logs.** The new `stall-to-next-step` measure is shown, with the age of each open stall and the share still unanswered after 30 minutes. A send log at the lowest send layer (`MomentumSendLog.ts`) cross-checks for double nudges without relying on receipts.
- **Stopgap route.** `POST /work/projects/:key/momentum/stopgap-wake {action: 'wake'|'enter'|'tab', seq, idleStartMs?, subject?, body?, toSession?, toMachine?}` (bearer only) carries out each stopgap action on the machine that owns the session. That machine picks the behaviour when it executes. `GET /work/projects/momentum/enrolled` now also lists bindings that are still draining, as `bindings: [{key, mode}]`.
- **Read route.** `GET /work/projects/:key/momentum` gains a `continuation` field with the binding's mode (`s7`, `s10` or `draining`), its held delivery, and its stall figures.

## What to Tell Your User

Nothing changes yet. This is the part of the coming Project Momentum feature that keeps project sessions going on their own. When a session finishes a piece of work and still has a next step, it is nudged right away instead of waiting half an hour or more. While it keeps making real progress, it keeps being nudged after each step, up to about once an hour around the clock. Every nudge is checked against the session's own record, so a session never gets two nudges at once. If a nudge gets stuck in a session's input box, the agents repair it themselves, and it never becomes a card for you. It stays switched off until every machine has this update and it has been tested.

## Summary of New Capabilities

- `POST /work/projects/:key/momentum/stopgap-wake`: bearer only.
- A `continuation` field on `GET /work/projects/:key/momentum`, and a `bindings` field on `GET /work/projects/momentum/enrolled`.
- Config: `projectMomentum.chainedWakesPerDay`, `projectMomentum.ownerTurnHoldMinutes`, `projectMomentum.chainSkewSeconds`. All are dark behind `projectMomentum.enabled`.
- Capability: `stateSync.projectMomentumS10`, advertised by this build whenever it receives Project Momentum records.

## Rollback

- Before rolling back below this build, turn `projectMomentum.enabled` off. Then wait until no binding is draining, which `GET /work/projects/:key/momentum` shows as mode `draining`. While a binding drains, its outstanding nudge is settled on the machine that runs the session, and every other automated nudge to that session is refused.
- **Expected on a machine rolled back below S10:** its count of rejected replicated rows (`store-schema-rejected`) goes up. Older builds do not know the `wake-receipt` and `delivery-reservation` record types, so they skip those rows and keep reading. This is expected and harmless. Older builds also store and ignore the new Chief of Staff lifecycle events.
- Nothing is deleted.

## Evidence

- tests/unit/momentum-wake-receipt.test.ts: the receipt matcher on both engines: exact tokens, the turn envelope, the exclusion list, unbacked markers, and the three-valued result.
- tests/unit/MomentumDeliveryReservation.test.ts: the reservation ledger: reserve and inject, generations, terminal outcomes per delivery id, the cancel precondition, the fencing refusals, and the drain.
- tests/unit/MomentumSendLog.test.ts: send attribution to observed turns, `double-send`, `unattributed-send` and `prefix-without-send`.
- tests/unit/MomentumContinuation.test.ts: the clamped config, the background and owner-turn holds, the chain window with its skew band, and the stall measure.
- tests/unit/chief-of-staff-momentum-s10.test.ts: the fold's chain rule, `allowedBy` and `admittedBy`, the `momentum-outstanding` refusal, and the `turn-running` drop recorded as refused.
- tests/unit/ProjectMomentumRecords.s10.test.ts: the `wake-receipt` and `delivery-reservation` validators, the S10 gate, and the older-build skip.
- tests/unit/momentum-s10-replay*.test.ts: the replay cases of the spec.
- tests/integration/project-momentum-s10-routes.test.ts: the stopgap-wake route, the enrolled listing with draining bindings, and the `continuation` field over HTTP.
- tests/integration/project-momentum-s10-capture.test.ts: capture through the real queue, journal and reservation ledger with fixture rollouts and transcripts.
- tests/e2e/project-momentum-s10-alive.test.ts: on the production path, one Stop with a marked, delivered prompt produces a consumed reservation, a `wake-receipt` and a `stall-to-next-step` value.
- tests/unit/project-momentum-s10-wiring.test.ts: every injected S10 dependency is real, not a no-op.
