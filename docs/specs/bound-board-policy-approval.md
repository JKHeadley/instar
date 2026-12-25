---
title: "Bound board-policy approval, version one: one tap starts exactly the cards shown"
slug: "bound-board-policy-approval"
author: "echo (echo-one-decision-card)"
eli16-overview: "docs/specs/bound-board-policy-approval.eli16.md"
tier: 2
parent-principle: "Agent Proposes, Operator Approves"
review-convergence: "2026-12-03T07:42:56.496Z"
review-iterations: 7
review-completed-at: "2026-12-03T07:42:56.496Z"
review-report: "docs/specs/reports/bound-board-policy-approval-convergence.md"
related-work-review-sha256: 00c52178dec40cff02b0ce6388b25493523d9020f54a4d4e6b25a97dd5e22da6
cross-model-review: "codex-cli:gpt-6.2-astra:serious-issues-resolved"
approved: true
approved-by: "echo (echo-one-decision-card), on Identity and Security approval 5b38f24c (2026-12-02 23:41 PST) of revision 3 digest a460e23c4cc3742a2577eb1fedfd3c47bdeb14f41e843a845c478b7fe366d4b8; later edits are the tagging gate's structural sections only (maturation plan, open-questions form); not a constitution or protected-list change"
---

# Bound board-policy approval, version one

This is the narrow first version that the Chief of Staff accepted (a13d7da6) and Identity and Security marked row by row (ruling file `.instar/state/handoffs/bound-board-policy-identity-ruling-20261202.md`; messages c6f07308 and 9ff8a7b2). The broader design reviewed over six rounds is kept as `bound-board-policy-approval-followups.md` <!-- tracked: CMT-2658 -->. Its pieces A to G are tracked follow-ups <!-- tracked: CMT-2658 -->, CMT-2658 (owners and dates by 2026-12-07), each needed only if a version-one guarantee below is shown not to hold.

Revision 2 folds in the one independent round Identity authorised (three internal reviewers, the codex cross-model pass and the constitution check, 2026-12-02 23:10-23:27 PST). Their findings and dispositions are listed in "Review round" at the end. Revision 3 makes the three amendments from Identity's read of revision 2 (11:37 p.m. Pacific, shared ruling file): the exact cohort is rechecked at apply and a changed board refreshes the card (rows 3-4); consumption exclusivity rests on the one machine that holds the proof (row 6); a partitioned outcome is reported as unknown, never as "nothing started" (rows 9-10).

## Problem statement

The Work Board has a setting, `outward-only`, under which agent-only work cards start by themselves. Today the board is on the strict setting, `every-agent-card` (read live: `GET /work-board` → `policy: every-agent-card`). Justin agreed to agent cards starting on 22 November ("agent cards start", topic 141385, 15:57 PST, replying to 147146, which said the change "would start 118 cards right away"). His change cannot take effect today:

1. **The approve step is not connected.** `TrustJourneyRuntime` declares a `boardPolicy` port (src/core/trustJourney/TrustJourneyRuntime.ts:62); its apply branch returns "the work board is not running" without it (:289-291); `createTrustJourneyRuntime` in src/commands/server.ts (:37314) never passes it. The consumption is written before apply (AccountPathService.ts:475-479), so a tap today would be used up and change nothing.
2. **The request names only the setting.** Identity ruled that one tap must start only the cards shown (292545f9, ef304ab7, 50d4ac30): no changed card on the old proof, no different set behind the same count, no stale approval after another policy change, and no consumption when the effect is unavailable (df3a05c0).

Justin's governing words (153084, topic 141385, 2026-12-02 11:22 PST): "User approval flows should almost always be just a few steps for the user and should be EXTREMELY CLEAR." and "There should also be a short recommendation and a clear, short explanation of what will happen if the user clicks "approve". If the user clicks "decline", they should be presented with an opportunity to explain why." His journey stays one card and one Face ID confirmation.

## Proposed design

### The idea in one paragraph

The approval is written as **one Work Board policy record whose value stays the strict `every-agent-card`**, with an extra field `bound` that carries exactly the cards shown and signed (each card's id and content fingerprint). Machines of this release read `bound`; a card starts without its own tap only if it is on that list with the same content, or it was created after the approval and the server marked it so. Older machines drop the unknown field, read the strict setting, keep asking for every card, and keep replicating normally. No quorum, admission check or serving gate is needed.

### Row 1. The exact snapshot and policy version

At proposal (`runtime.propose` for the new kind `board-policy-bound`), the server builds the **cohort** with a new list-returning method `cardsReleasedUnder('outward-only')` beside the counting one (WorkBoardService.ts:1057). Membership: created, agent-carried, inward, not redacted, archived or done, not held (`pickupHeld`), and workable under `outward-only` but not under the current strict setting. "Reserved" in the ruling's table maps to nothing in today's store; held cards are the reserved set. Each entry is `cardId:materialHash` (`materialHashOf`, WorkCardStore.ts:576), sorted by card id, serialised canonically; its sha256 is the **cohort digest**. The ids of cards excluded because they are held (today 28) are kept as `pausedIds`.

The request's `change` is `{kind:'board-policy-bound', basePolicyRecordId, cohort, cohortDigest, pausedIds, count, cardTextSha}`, built only by the server. `basePolicyRecordId` is the newest policy record's key, or `none`; **proposal refuses unless the base reads as plain strict** (`every-agent-card` with no `bound`, or no record). All of it is inside `proposalHash`, which the Face ID proof signs. The request, its consumption and its outcome carry `minReader: 2` (row 7), so adding `cohort` inside `change` is safe for older readers.

**Size bound (measured, in bytes).** One cohort entry is 84 bytes plus 3 of JSON. Trust and Work Board records are replicated kinds capped at 80 KB (`REPLICATED_RECORD_MAX_ENTRY_BYTES`, CoherenceJournal.ts:453, applied per kind at :1143-1146 and on receipt at JournalSyncApplier.ts:316-320). Proposal serialises the request record and the record apply would write, and refuses if either exceeds 72 KB (8 KB kept for the envelope): today's 448 cards are about 39 KB. A refusal sends no card and says "too many waiting cards to bind in one approval". No chunking.

### Row 2. The card and the decline path

The card text comes from `boundBoardPolicyCardText` (src/core/trustJourney/boundBoardPolicyCard.ts), unit-tested at 60 words or fewer including the "Details" button label (card standard C13):

> **Let agent-only work cards start by themselves**
> On 22 November you said "agent cards start". That now starts 448 waiting cards (it was 118), then new agent-only cards. Anything sent outside still asks you.
> 28 paused cards stay paused.
> Recommended: Approve. Decline keeps asking card by card; you can say why.
> [Approve] [Decline] [Details]

The quote is checked against 147146's reply before sending (Identity 292545f9). The count is the live cohort; because 448 is a material increase over 118 the card states both, and the tap is his informed assent (292545f9). The count is exact: if any card in the list changes before the tap, the tap is not used and the card is refreshed (row 3). The same text is shown on every surface (C7); the sha of the text is in the change.

- **Approve.** In the app: one tap, then Face ID. In Telegram: the Approve button opens the app's Face ID step for this request (the existing device-approval link), with no PIN fallback for this kind, because the PIN is reachable by an agent (workBoardRoutes.ts:518). End to end: two steps. If the app is not paired, the card says "Open the Instar app to approve" and nothing else changes.
- **Decline.** In the app, the decline action has a reason field (as permission requests already do, mobilePermissionsRoutes.ts:1139-1146); in Telegram, Decline is a button and his next message in that thread is taken as the reason. The reason goes into the existing `request-status` field `detail`. A decline never re-asks.
- **A tap that reaches a machine on the previous release** finds the request closed there (row 7) and is not consumed; that machine's existing reply applies, and the request stays open on current machines.

The Details header (`boundBoardPolicyDetailsHeader`) gives his record on earlier internal cards, "If any of these cards changes before you tap, this card is refreshed with the current list", the paused-card rule, and the expiry.

### Row 3. Wired apply: the exact cohort is rechecked before anything irreversible

- `server.ts` passes a `boardPolicy` port to `createTrustJourneyRuntime`, reading `_workBoardRuntime` (assigned at server.ts:11547, before the trust runtime is built) when called.
- **The plain `board-policy` kind can only narrow.** The port's `set` refuses any value except `every-agent-card`. The "approve and widen" proposal at routes.ts:3493 now proposes `board-policy-bound`. At startup this release closes every open plain `board-policy` request with a `request-status` record (`superseded`, `detail: 'replaced by a bound request'`). A unit test pins that a plain `board-policy` apply of `outward-only` is refused.
- **Exact check before consumption.** `AccountPathService` gains an optional `preflight(change)` dependency, threaded from `createTrustJourneyRuntime` and called in `consumeAndApply` before the consumption write (AccountPathService.ts:475), for `board-policy-bound` only. It recomputes the cohort from the live board and requires it to be **identical** to the signed `change.cohort`: the same ids with the same material hashes, nothing added or removed. It also requires the newest policy record to still be `basePolicyRecordId` and still plain strict, the Work Board to be running here, and the request to be unexpired.
- **A stale board refreshes the card; the tap is not used.** If the live cohort differs in any way, nothing is consumed. The owner is told "The cards changed since this was shown, so nothing was approved. Here is the current list." and the request is superseded by a fresh one built from the live board, which replaces the card in place on the same surface. That is the refresh 50d4ac30 point 6 allows: the bound facts changed and the request is still wanted. It is not a re-ask after a decline. The other failed checks answer "This approval could not be used: <reason>. Nothing changed and nothing started." and close the request (`superseded` for a stale base, `expired`), or keep it open when the only cause is "the board is not running yet". No apply is queued for later (df3a05c0).
- **The same exact check again before release.** Apply repeats the identical-cohort and base checks immediately before writing the record (row 4). If they fail in the milliseconds after consumption, no record is written, the outcome is `not-applied` with `detail: 'cards changed before apply'`, and the owner is told plainly that his tap was used and nothing was released, together with the refreshed card. That window is one durable write.
- **Wiring for the new kind.** It is added to the change parser (routes.ts:1330), to `OWNER_TRUST_CHANGES` (ownerNeedsSources.ts:6-8) so it appears in Needs-you, and to the not-withdrawable check (AccountPathService.ts:520) so an agent cannot withdraw the owner's card. The chat path (beside :457) and the device route each gain the not-consumed answer.
- **A refresh cannot loop silently.** Each refresh is a new request with its own expiry. After three refreshes inside one expiry window, the next stale tap is answered "The waiting cards keep changing; I'll send this again when they settle." and the Chief of Staff decides when to send again (the "when to send" row).

### Row 4. The go list: one record, the exact signed cohort, durable before it counts

After consumption and the second exact check, apply writes one Work Board record:

```
recordType: 'policy', policy: 'every-agent-card',
recordKey: 'wb-policy:bound:<consumptionId>',
by: {kind:'person', personKey, proof:'presence'}, at: <the consumption record's at>,
bound: { requestId, consumptionId, basePolicyRecordId, cohortDigest,
         cohort: ['wc_…:<materialHash>', …], pausedIds: [...] }
```

- `cohort` is the signed cohort, exactly. There is no subset: row 3 refuses to consume or release unless the live board matches it. Apply checks that the written list's digest equals the signed `cohortDigest`.
- The value is always `every-agent-card`. Older machines drop `bound` (unknown field, record kept), so they see a strict record and keep replicating (row 7). **It is never written with `outward-only`.**
- The WorkCardStore schema's policy branch (WorkCardStore.ts:375-379) is extended to validate and return `bound`: `cohort` at most 900 entries, each matching `^wc_[0-9a-f]{16}:[0-9a-f]{64}$`; `pausedIds` card ids only. `bound` is added to `KNOWN_FIELDS`.
- After the record is written, a cohort card that changes is no longer released: the fold compares the live hash with the cohort entry. So a card edited later, or edited and changed back, asks again only if its live hash differs. If it is changed back to exactly the shown content, it is again the shown card.
- **Durable before local effect.** A new service method writes the record, waits for the journal's durable write, and only then applies it to the local index (today `write()` applies on emit, WorkBoardService.ts:529-534). Apply reads it back and checks that it is **in force** under the fold rule (row 6). If it is not (a peer's policy record arrived first), the outcome is `not-applied`, `detail: 'superseded before apply'`, and the owner is told his tap was used and nothing was released. Only then does apply return `applied`, call `afterPolicy`, and poke the pickup controller as the PIN route does (workBoardRoutes.ts:528-529).
- The `apply-outcome` record (`tj:outcome:<requestId>`, minReader 2) carries the cohort count.

### Row 5. Cards created after the approval

The `created` record gains `seenPolicy`, **set only by the server**: it is not in `CREATE_FIELDS` (WorkBoardService.ts:173), and a body-supplied value is refused. The server sets it to the key of the bound record in force on this machine when it writes the card, and **only for a card with a freshly minted random id**. Cards with fixed ids (request-gate cards, WorkBoardRequestGate.ts:243; project-app cards, ProjectAppCustomSource.ts:689) never get it, because a re-run on a lagging machine can rewrite their `created` record with a newer timestamp. A card id in `bound.pausedIds` never qualifies, whatever its marker. Because the key contains the consumption id, no card can carry it before the tap. A card written before the creating machine received the bound record, by an older machine, or under a skewed clock has no marker and keeps asking. Order by timestamp is not used.

### Row 6. Why fold determinism replaces a single dispatcher

The ruling asks to "reuse a verified existing single-writer boundary that covers apply and first dispatch… refuse if exclusive authority cannot be established". **This version replaces that mechanism with fold determinism, and needs Identity's explicit acceptance of that replacement.** The evidence:

- **Who starts cards today.** Pickup runs on whichever machine serves the card's conversation (`ownsConversation`/`admits` = `serves(ck)`, WorkBoardRuntime.ts:139-143), not only on the lease holder, so no existing single dispatcher exists to reuse. Duplicate starts of one card are governed by the existing pickup records, as for every card under every policy; this version does not change them.
- **What decides that a card may start.** `foldCard` (WorkCardStore.ts:929-993) computes `approvalRequired` and `workable` from replicated records alone. This version adds one rule to that pure function. Any machine of this release, partitioned or not, holder or not, can release a card without its own tap only if it is in the signed `cohort` with its signed content, or it carries the server-set marker for the bound record in force. Neither can be a card the owner was not shown or did not approve as a class ("then new agent-only cards").
- **Clock skew** does not enter: content is checked by hash and later cards by the causal marker.
- **Handover**: a new holder folds the same records; a machine without the bound record sees the strict setting.
- **Consumption exclusivity: the one machine that holds the proof.** The pure fold limits which cards may start; it does not choose between two consumptions. That rests on the existing proof path, narrowed:
- **An app approval can be used on one machine only.** The Face ID proof answers a single-use challenge that lives only in the memory of the machine that issued it (`ActionChallengeStore`, mobilePermissionsRoutes.ts:419-440). `take` deletes it before judging (:992), and a peer never has it. The approve route also refuses unless that machine holds the lease (:1339), and `onPresenceApproval` refuses again (AccountPathService.ts:761). So one proof is consumed at most once, on one machine.
- **A chat approval is processed only by the holder.** Receipts replicated from a peer are that peer's claim and are never consumed (SEC-088, TrustJourneyRuntime.ts:335-348).
- **This kind narrows apply to that machine.** `board-policy-bound` is applied only by the machine that consumed the proof, in the same call, and recovery (row 9) only acts on consumptions this machine wrote. No other machine applies it.
- **Two different proofs during a split lease** (the owner taps on two machines that each believe they hold the lease) can produce two consumptions with different ids, and so two bound records keyed by different consumption ids. The fold rule resolves that deterministically and fails closed: once both copies are seen, neither is in force, because the later record's predecessor is the other bound record, not its base. Each machine's receipt states only what it observed, and the late-evidence notice (row 9) tells the owner that the approval was cancelled by a conflict and asks him once more with a fresh card. Before the copies meet, each machine can release only the same signed cohort.
- **Tests:** the same proof presented to two peers is accepted on the issuing holder and refused on the other (challenge unknown there; not holder). Two consumptions of one request on a split lease leave no bound record in force on either machine once both copies have replicated.

**Fold rule.** A bound record is in force only while (a) it is the newest policy record, (b) the policy record immediately before it in fold order is its `basePolicyRecordId`, and (c) no record voids its `consumptionId` (row 9). Otherwise it reads as plain strict. Under a bound record in force, for an agent-carried inward card: `approvalRequired = !(inCohortWithSameHash || markerQualifies) && !allPerson`. Outward cards always need their own approval (WorkCardStore.ts:938); held cards are not workable (:993). The cohort set is built once per policy record, not per fold call, since `derivePickupCauses` folds per record prefix (WorkCardStore.ts:1086-1114).

**Residual, stated.** When the owner later turns the setting back, a machine that has not yet received that record keeps starting released or marked cards until it does. Only shown or class-approved cards can start in that window, it is bounded by replication delay, and it is how every policy change behaves today.

If Identity finds a path where any machine can start an unshown card under this rule, the majority fence (follow-up A) <!-- tracked: CMT-2658 --> is the fallback; that is a design ruling, not an implementation change.

### Row 7. Older readers cannot act on the approval, and keep replicating

- **Work Board.** The bound record's value is `every-agent-card`. An older machine's receiver validates each line with the store schema (JournalSyncApplier.ts:646-653); the record passes (value in `POLICIES`, WorkCardStore.ts:87, :378), its unknown `bound` field is dropped, and the stream keeps flowing. The older machine reads the strict setting; old `policyAt` reads anything but `outward-only` as strict (WorkCardStore.ts:726). This holds for a machine that joins later, is downgraded or restored, or takes over the lease. (Revision 1 used a new policy value; the receiver would have refused the line and stalled the whole stream from the approving machine, JournalSyncApplier.ts:520-529, 611. That is why the value stays strict.)
- **Trust journey.** The `board-policy-bound` request, its consumption and outcome carry `minReader: 2`; `TRUST_READER_VERSION` becomes 2 (TrustJourneyStore.ts:26). The consumption and outcome writes pass it explicitly (they default to 1, :355). An older reader marks them unreadable and closes the request as `superseded` (:262-273), so a tap there cannot be consumed, while consumed ids still count. The trust schema passes fields through (:152-162), so nothing stalls. `recoverBy` is added to `KNOWN` (:130-147).
- **A restored reader whose newest visible record is permissive** is excluded by row 1: the base must be plain strict, and the live board has no plain `outward-only` record (the PIN route refuses raises, workBoardRoutes.ts:517-521; the trust apply was never wired).

### Row 8. Fail-closed rollback

Rolling back the release puts every machine on code that drops `bound` and reads the strict record: every card asks again. Re-upgrading restores the approval from the replicated record, subject to the fold rule. Rollback has no other step.

### Row 9. Expiry and recovery of partial writes

- **Expiry.** The request carries `expiresAt`. A per-kind window replaces the generic `cardTtlDays` (TrustJourneyRuntime.ts:312) for this kind: chosen by the Chief of Staff when sending, default 2 hours, ceiling 12 hours (a code constant; Identity may only shorten it). The preflight refuses an expired request before consumption.
- **Recovery deadline.** `recoverBy` = consumption time + 15 minutes, written in the consumption record before the policy record.
- **Recovery is new code** (today nothing reconciles a consumption without an outcome, AccountPathService.ts:470). It runs when the trust runtime is constructed and then every 60 seconds while any of this machine's `board-policy-bound` consumptions lacks an outcome, stopping at its `recoverBy`. It acts only on consumptions this machine wrote (row 6):
  - no bound record here and `recoverBy` not passed: re-run both exact checks, then apply once.
  - no bound record here and `recoverBy` passed: write a **void record** (a strict policy record with `voids: <consumptionId>`, by the consumption's person) and the outcome `not-applied`. Once a machine has the void record, a bound record for that consumption that arrives later is never in force there, whatever its timestamp. The void does **not** revoke a release that a partitioned machine had already observed and acted on before the void reached it.
  - bound record present, no outcome: write `applied` with counts.
- **What the owner is told when the effect is not applied in time.** This machine cannot see a partitioned peer, so local absence of `dispatched` records is never reported as "nothing started". It reports only confirmed counts, in the trust journey's existing wording for an unknown outcome: "Your approval was not applied in time. On this machine, no card started from it. If another machine applied it before this was cancelled, I'll tell you what started there as soon as it reports." If confirmed starts exist here, it lists them.
- **Late evidence.** When a bound record, or `dispatched` records for cohort cards, arrive later from a peer for a consumption that was voided or reported `not-applied`, the owner gets one correction line naming the cards that started and when. This uses the existing outcome-correction notice. There is no new telemetry.
- Because the bound record enters the local index only after it is durable (row 4), no card starts on this machine from a record that could be lost.

### Row 10. A truthful receipt

One reply after apply, stating only what this machine observed: "Done. The 448 cards you were shown may start now; new agent-only cards will start by themselves. Cards start as machines pick them up; a machine that has not yet received this will catch up." It never promises an immediate fleet-wide start or stop. If a machine on the previous release serves any cohort card's conversation, the reply adds "Some cards wait until every machine is updated." Details shows each cohort card as **released**, **started** (a `dispatched` record with outcome `injected` or `spawned`, as observed here), **changed since approval** (asks again), or, when a newer policy record exists, **superseded at <time>**. Released is never reported as started. Started counts are labelled "seen from this machine".

### Row 11. The PIN route can narrow, never silently

The dashboard PIN route accepts only the strict setting (workBoardRoutes.ts:517-521), so it can never widen. Writing plain `every-agent-card` after a bound record is a narrowing and stays allowed: it is the emergency brake, available to any operator path. It is never silent: when it supersedes a bound record in force, the owner gets one line ("Agent cards ask again: the setting was changed from the dashboard at <time>; N cards had started."), and Details shows "superseded at <time>". The route's raise check compares against `svc.policy()` (:519); a new `boundPolicy()` read is used for the supersession check. No new owner step is added.

### Row 12. Details pinned to what was shown

Details is rendered on demand from the signed `change.cohort` plus the live board. A card whose live material hash equals its cohort entry shows its title and need (escaped; need capped at 500 characters with a link to the card); that content is, by hash, what was shown. A card whose hash differs shows "changed since you were shown it; it will ask you" and its current title. A redacted card shows nothing. No separate stored snapshot is needed, so Details works on any machine that has the request record.

### Display and other readers

`WorkBoardService.policy()` (:268) feeds workBoardViews.ts:244, CapabilityIndex.ts:97, workBoardRoutes.ts:535 and TrustJourneyRuntime.ts:194. They keep returning the plain value. A new `boundPolicy()` returns the record in force, if any. Released cards get `approvedBy` with source `bound-policy` and the request id, so the dashboard (dashboard/console/work-model.js:67, :166) shows "Approved with Face ID on <date>" rather than "No approval required". The iOS app shows the same through `approvedBy`. The app wording change goes to the app's owning session, echo-instar-app, as a tracked handoff in this PR's completion list; until it ships the app shows the existing approval line.

### Spending and other per-action approvals

Released cards keep every existing per-action gate: outward cards need their own approval, and spending, credential, external-operation and one-action trust approvals are enforced at the action, not by the card's approval. This version changes only whether an inward agent card needs a card-level tap.

### What is not in this version

Follow-ups A to G (CMT-2658): <!-- tracked: CMT-2658 --> majority fence, general serving gate and downgrade floor, chunked manifest, model-judged exclusions, duplicate and ledger checks, paced start queue (large releases rely on the existing capacity wait in WorkBoardPickupController), "this works now" notice. None is in the path of Justin's confirmation.

> <!-- tracked: CMT-2658 --> **CMT-2658** — "One Decision Card owns follow-ups A-G of CMT-2278 (docs/specs/bound-board-policy-approval-followups.md) <!-- tracked: CMT-2658 -->: A majority dispatch fence (lift: Identity finds a path where two writers start an unshown card under the version-one fold rule); B general serving gate and downgrade floor (lift: an incompatible peer is shown able to act on the bound record); C chunked manifest (lift: a real cohort exceeds the "

## Tests

### Unit
- Card text: quote, counts, "up to", "(it was 118)", at most 60 words including the Details label at extreme counts, paused line, decline wording (tests/unit/bound-board-policy-card.test.ts).
- Cohort: membership, canonical sort, digest stability, byte bound refusal, base must be plain strict.
- Fold: cohort card with the same hash starts; changed hash asks; a card changed back to exactly its signed content starts again; marker for the bound key starts a random-id card; fixed-id card with a marker asks; a `pausedIds` card asks; no marker or older key asks; outward asks; held does not start; interleaved policy record voids; a newer strict record supersedes; a void record voids regardless of timestamp.
- **Older release**: the current-release receiver (JournalSyncApplier with today's schema) accepts the bound record without marking the stream suspect, later lines from the same stream still apply, and `policyAt` stays strict. A test fails if any path writes `outward-only`.
- Plain `board-policy` apply of `outward-only` is refused; `seenPolicy` in a create body is refused.
- Trust reader: a `minReader: 2` request reads as `superseded` for a version-1 reader and its consumption still counts; tests/unit/trust-journey-proof-check.test.ts:81 changes to `TRUST_READER_VERSION + 1`.
- Preflight: each failed check leaves no consumption; a cohort that differs by one card, one hash, an added card or a removed card refreshes the card and consumes nothing; a third refresh in one window stops refreshing.
- Consumption: the same device proof on two peers is accepted only on the issuing holder; two consumptions of one request on a split lease leave no bound record in force once both have replicated.
- Recovery wording: with a partitioned peer, the owner is told only confirmed counts and "if another machine applied it… I'll tell you"; a late bound record or `dispatched` record triggers one correction line.
- Apply: record not in force after read-back gives `not-applied, superseded before apply`.
- Recovery: each state in row 9, including the void record and the started-cards wording.

### Integration
- Propose, device-proof tap, apply, read back; receipt counts; a bound record sent through the real applier at 448 entries; PIN narrowing supersedes and sends the one line; Details renders changed and unchanged cards.

### E2E (production wiring)
- `server.ts` passes `boardPolicy` and `preflight` (wiring test: not null, delegates to `_workBoardRuntime`); additions to tests/e2e/work-board-alive.test.ts and trust-account-path-alive.test.ts; the propose route returns a card, not 503.

### Live user-channel proof
- On a throwaway agent with demo channels: the card in Telegram and in the app, Face ID approve from each, decline with a reason, an expired card, a stale board that refreshes the card without using the tap, and a second machine on the previous release that keeps asking and keeps replicating.

### Awareness
- `src/data/awareness/bound-board-policy.md` tells agents the card exists, that it is the only ask for this purpose, and that a re-proposal returns the open card.

## Related work

```related-work-json
{
  "observedAt": "2026-12-03T04:18:00Z",
  "paths": [
    "src/core/WorkBoardService.ts",
    "src/core/WorkCardStore.ts",
    "src/core/trustJourney/TrustJourneyRuntime.ts",
    "src/core/trustJourney/AccountPathService.ts",
    "src/server/workBoardRoutes.ts"
  ],
  "keywords": [
    "board-policy",
    "outward-only",
    "approve-and-widen"
  ],
  "mergedLookbackHours": 168,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects (31 items) filtered for board-policy, outward-only, decision card, agent work card",
      "locator": "evidence:get-projects-2026-12-03T04-18Z",
      "matchCount": 1,
      "matches": [
        {
          "ref": "project:one-decision-card",
          "decision": "extend",
          "reason": "This spec is that project's row 5f (CMT-2278); it is built under that project."
        }
      ]
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "docs/specs listing and initiatives (2627) filtered for the same keywords",
      "locator": "repo:docs/specs/agent-work-cards-default.md",
      "matchCount": 2,
      "matches": [
        {
          "ref": "repo:docs/specs/agent-work-cards-default.md",
          "decision": "extend",
          "reason": "Parent spec: it made outward-only a trust raise that only the trust-request path applies and added approve-and-widen; this spec makes that path actually apply, bound to the shown cohort."
        },
        {
          "ref": "repo:docs/specs/owner-needs-work-board-approval.md",
          "decision": "set-aside",
          "reason": "Projects Work Board owner asks into Needs-you; it reads board-policy requests but does not change apply or the fold."
        }
      ]
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "instar dev:claim-check over the five paths and three keywords",
      "locator": "https://github.com/JKHeadley/instar/pull/4178",
      "matchCount": 4,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4178",
          "decision": "set-aside",
          "reason": "Needs-you source adapters edit WorkCardStore/WorkBoardService for owner asks, not policy or the approval fold; a textual rebase only, coordinated with its session."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4191",
          "decision": "set-aside",
          "reason": "Adds a graph-owner trust kind in the same trust files; no board-policy change."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4185",
          "decision": "set-aside",
          "reason": "iPhone approval guidance text in workBoardRoutes; no settings or approve-and-widen change."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4212",
          "decision": "set-aside",
          "reason": "Two lines in WorkBoardService for Codex memory privacy; unrelated layer."
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "claim-check merged PRs in the lookback",
      "locator": "https://github.com/JKHeadley/instar/pull/3827",
      "matchCount": 3,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3827",
          "decision": "reuse",
          "reason": "Approval source on each card; the bound policy's approver is recorded through the same approval-source field."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3887",
          "decision": "set-aside",
          "reason": "Dark owner-decision projection; read-only over the board."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4196",
          "decision": "set-aside",
          "reason": "Threadline paired-send fix in TrustJourneyRuntime; unrelated to board-policy."
        }
      ]
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "GET /initiatives filtered for the keywords",
      "locator": "evidence:get-initiatives-2026-12-03T04-18Z",
      "matchCount": 1,
      "matches": [
        {
          "ref": "initiative:agent-work-cards-default",
          "decision": "extend",
          "reason": "The initiative that owns outward-only; this completes its never-wired apply step."
        }
      ]
    }
  }
}
```

## Maturation plan

- **test-agent-live:** a throwaway agent with demo channels and two machines, one on the previous release: propose, approve with Face ID from the app and from Telegram, decline with a reason, a stale board that refreshes the card, an expired card, the PIN narrowing notice, and the older machine that keeps asking and keeps replicating (the live user-channel proof above).
- **dev-agent-live:** on Echo the code is inert until the Chief of Staff sends the one card, and only once approval delivery reads `accepted`. Before that, the wiring is checked live by reading the bound-kind proposal preview, without sending it.
- **fleet:** ships with the release. On other agents nothing changes until one of their owners receives and approves a card of this kind, and the plain kind can only narrow from the moment the release installs.
- **graduation criterion:** on Echo, the first approved card produces exactly the signed cohort as released. No card outside it starts without its own tap, as checked against `dispatched` records for 48 hours. The receipt's counts match what the board shows.
- **dark-window:** none. There is no switch. Until a card is sent and approved, the bound record never exists, and the only live change is that the plain kind refuses to widen.
- **ladder:** not applicable: one owner-sent card per agent with no switch and no dark phase, so there is nothing to graduate through.

## Decision points touched

| Decision point | Class | Basis | Evidence |
| --- | --- | --- | --- |
| Cohort membership at proposal | `invariant` | basis: enumerable-domain | evidence: a set test on existing fold fields plus "not held" |
| Base must be plain strict | `invariant` | basis: irreversible-consequence | evidence: an older reader keeps its newest readable record; only a strict base keeps it strict (codex finding 3) |
| Preflight before consumption | `invariant` | basis: irreversible-consequence | evidence: a consumed tap with no effect cannot be given back (df3a05c0) |
| Fold rule: cohort hash match, server-set marker, base chain, void check | `invariant` | basis: irreversible-consequence | evidence: started work cannot be pulled back (Identity 47aae967); anything ambiguous asks |
| Single-writer authority replaced by fold determinism | `invariant` | basis: irreversible-consequence | evidence: row 6; pickup already runs on the serving machine, not one dispatcher (WorkBoardRuntime.ts:139-143); needs Identity's acceptance |
| Bound record value stays strict; older readers drop `bound` | `invariant` | basis: external-constraint | evidence: the receiver stalls a stream on a schema-refused line (JournalSyncApplier.ts:520-529) |
| Byte bound of 72 KB per record | `invariant` | basis: external-constraint | evidence: the 80 KB replicated record cap (CoherenceJournal.ts:453) |
| Plain `board-policy` apply only narrows | `invariant` | basis: irreversible-consequence | evidence: an unbound tap would release cards nobody saw (Identity df0f9f42) |
| PIN narrowing allowed and announced | `invariant` | basis: enumerable-domain | evidence: a narrowing only; the owner is told in one line |
| No apply after the recovery deadline; void record at the deadline | `invariant` | basis: irreversible-consequence | evidence: a late apply would rest on a board the owner did not see (50d4ac30 point 4). The 15-minute value is a stated parameter: a lead restart normally takes under 2 minutes |
| Request expiry window | `judgment-candidate` | — | Arbiter: the Chief of Staff, who knows when Justin will read it. Floor: at most 12 hours, the author's reading of Identity's "short, action-specific window" (50d4ac30 point 4); Identity may only shorten it. Fallback: 2 hours. |
| When to send the card | `judgment-candidate` | — | Arbiter: the Chief of Staff. Floor: never on a timer, never after a decline, never while another request of this kind is open, never when the cohort is over the byte bound (an empty cohort was excluded too until 25 December 2026; it may be sent since then, covers later agent-only cards only, and says so); never while approval delivery is not `accepted` (no owner device has turned approvals on; on the Studio today it reads `setup`, AccountPathService.ts:182-194), in which case the Chief of Staff is told the plain reason and no card is raised; the count is recomputed at send; an agent's re-proposal returns the open card. |

## Multi-machine posture

- **The bound policy record is `unified`.** It replicates through the Work Board union store (`WORK_CARD_KIND_REGISTRATION`, server.ts:6436-6437) and folds the same way on every machine of this release. Machines on an older release keep it as a strict record (row 7).
- **The request, consumption, outcome and void records are `unified`.** Trust records replicate through the trust-journey store with `minReader: 2`; the void record replicates with the Work Board.
- **Details is `unified`.** It is rendered on demand from the replicated request and the live board.
- **The `seenPolicy` marker is `unified`.** It is part of the replicated `created` record.
- No surface is machine-local.

## Frontloaded Decisions

- **The record value stays `every-agent-card`, with the approval in `bound`.** Older machines stay strict and keep replicating.
- **One record, no chunking; refuse above 72 KB.**
- **The exact signed cohort is checked at consumption and at release; a stale board refreshes the card** (Identity revision-2 read, amendment 1). After apply, a card whose live content differs from its signed entry asks again (50d4ac30 point 1).
- **The 28 paused cards are excluded and still ask when their pause lifts** (50d4ac30 point 6).
- **The owner's newest word wins; any narrowing is allowed and announced.**
- **Telegram approval goes through the app's Face ID; no PIN fallback for this kind.**
- **The live send belongs to the Chief of Staff after merge.**

## Review round (revision 1 → revision 2)

| Source | Finding | Disposition |
| --- | --- | --- |
| Security F1 | A new policy value stalls an older machine's receive stream | Fixed: value stays strict, approval in `bound` (rows 4, 7) |
| Security F2 | A fixed-id card can gain the marker on re-create and start after its pause | Fixed: marker only on random-id creates, server-set; `pausedIds` never qualify (row 5) |
| Security F3 | "Not applied" told, then a late record starts cards; record counted before durable | Fixed: void record, started-cards check, durable before local index (rows 4, 9) |
| Security F4 | Record superseded between preflight and apply | Fixed: in-force check after read-back; residual stated (row 3) |
| Security F5, integration minor | Wrong citations, two-value assumptions | Fixed: citations corrected; `boundPolicy()` read added |
| Integration 1 | Wiring makes the old plain `outward-only` path live | Fixed: plain kind only narrows; route changed; old requests closed (row 3) |
| Integration 2, codex 4 | No source for the cohort at apply; documents may be off | Fixed: cohort in the signed change; Details rendered from it (rows 1, 12) |
| Integration 3-8 | Validator, readers, fold signature, recovery is new, preflight hook, marker setter | Fixed in rows 3-6, 9 and "Display and other readers" |
| Codex 1 | A changed card that reverts would start | Superseded in revision 3: no subset exists; only the exact signed content is ever released (rows 3-4) |
| Codex 2 | Separate consumption and effect | Partly: preflight, in-force check and recovery bound it; one atomic cross-store commit is not available, residual stated |
| Codex 3, constitution | Restored reader on a permissive base | Fixed: base must be plain strict (rows 1, 7) |
| Lessons 1 | 409 and "Turn off" button blocks the safe direction and adds an owner step | Fixed: narrowing allowed and announced; button removed (row 11) |
| Lessons 2 | How Telegram Approve proves Face ID | Fixed (row 2) |
| Lessons 3 | Row 6 departs from the ruling's mechanism silently | Fixed: stated, needs Identity's acceptance, residual named (row 6) |
| Lessons 4 | Two labels | Fixed (table) |
| Lessons 5, constitution | Follow-ups untracked <!-- tracked: CMT-2658 --> | Fixed: CMT-2658 |
| Lessons 6-8 | Membership function, reserved mapping, card link, send floor | Fixed (rows 1, 2; table) |
| Constitution | Spending on future cards | Answered: per-action gates unchanged ("Spending and other per-action approvals") |
| Constitution | Recovery only at boot | Fixed: also every 60 s until the deadline (row 9) |
| Constitution | 900-card, 12-hour, 15-minute, 60-word limits | 900 replaced by the byte bound; 12 h is Identity's "short window" reading and may only shorten; 15 min is a stated parameter with a void record; 60 words is the agreed card standard |
| Constitution, codex precision | Related-work keyword recall | Left as is: the digest-validated inventory stands; PR 3827's per-card approval source does not represent a policy-derived approval |

### Identity's read of revision 2 (11:37 p.m. Pacific) → revision 3

| Amendment | Disposition |
| --- | --- |
| 1. Exact cohort and policy version at apply before consumption or release; refresh instead of a silent subset | Done: rows 3 and 4; card count is exact again; refresh is bounded at three per window |
| 2. Prove consumption exclusivity or narrow apply to its authority | Done: row 6 "Consumption exclusivity", citing the single-use in-memory challenge (mobilePermissionsRoutes.ts:419-440, :992), holder checks (:1339, AccountPathService.ts:761) and SEC-088; split-lease double consumption fails closed by the fold; tests added |
| 3. No "nothing started" from local absence under partition | Done: rows 9 and 10 report confirmed counts only, with a late-evidence correction; the void does not revoke an already observed release |

## Open questions

*(none)*
