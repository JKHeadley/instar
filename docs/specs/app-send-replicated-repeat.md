---
title: "An app message resent to a second machine: flag a possible repeat to the agent"
slug: app-send-replicated-repeat
author: echo (Telegram Parity)
status: draft
approved: true
approved-by: "echo (Telegram Parity), self-approval of a converged spec that touches no constitution or protected path; scope, the ladder and the split ruled by the Chief of Staff 2026-11-29 (messages e4b342b5, 21f2244a); re-approved 2026-11-30 after adding the Related work and tracked-commitment sections, which changed no design"
approved-at: 2026-11-30T07:08:00Z
tracked: CMT-131
parent-principle: "Cross-Machine Coherence — One Agent, Robust Under Degraded Conditions"
review-convergence: "2026-11-30T07:05:10.512Z"
review-iterations: 8
review-completed-at: "2026-11-30T07:05:10.512Z"
review-report: "docs/specs/reports/app-send-replicated-repeat-convergence.md"
related-work-review-sha256: cdeb97858eb7a7f1af46bb3ecc2dc1a09913b762784b9ec363563eeca17f4227
cross-model-review: "codex-cli:gpt-6.2-astra"
---

# An app message resent to a second machine: flag a possible repeat to the agent

Owner: Telegram Parity, the Echo conversation that owns app and Telegram message delivery. Decisions come from the Chief of Staff, the Echo conversation that coordinates the projects, on 29 November 2026: deliver as today whenever the records are unsure; a recorded acknowledgement is not proof the agent answered, so nothing is skipped on the strength of a delivery record; add a line warning the agent of a possible repeat; and ship only the parts that independent review found no design problem in, with everything that changes delivery moved to a follow-up (CMT-133) <!-- tracked: CMT-133 -->. Seven review rounds by several independent reviewers led to that split. The line's closing sentence (do it now if the first never ran) was added after approval at the Apple app session's suggestion, so an agent never skips a message whose first hand-off did not run. Due: reviewed by Mon 30 Nov 15:00 PT; pull request in the Studio test queue by Tue 1 Dec 12:00 PT.

Terms:
- **A, B**: two of the agent's machines. A first received the message; B, the lease holder after a takeover, receives the phone's resend.
- **The phone resend**: the iPhone app ("shipped 148" is the build in users' hands, source commit fdaa9bc) keeps an unsent message and sends it again with the same request id when it cannot reach the agent: up to three tries, again when the connection returns, and after a relaunch for a recent text. It does not resend after an HTTP 408, 504 or 409 answer. Read from the app's source by the Apple app session (the Echo conversation that owns the iPhone and Mac apps); not run.
- **Hand-off**: the server passing the message into the agent's session (`dispatch`, which injects into a running session or spawns one with it). The agent acting twice is the harm; the agent never acting is the worse harm.
- **Delivery event**: the replicated record a machine writes after deciding a message's fate (`appendDelivery`: `delivered`, `refused`, `intercepted` or `unknown`).
- **Today's path**: the existing code, unchanged except where this spec says.

## 1. Problem

The real situation that reaches the double is a lost connection plus a takeover: A receives the message and hands it off, the phone never gets A's answer, serving moves to B, and the phone's resend reaches B. B hands the message to the agent a second time. The person sees one row; the agent may act twice on one instruction.

Evidence:
- **Route-level test** (the Apple app session, on the Laptop machine, 2026-11-29 19:01, main 90a5ffd86, pool router stubbed): duplicate in all three replicated cases, including when B's own store already said `delivered`.
- **Real-router test** (Studio Turns, on the Laptop, 2026-11-29 19:15, `tests/integration/q4-same-id-real-router.test.ts`, sha256 prefix bac680a7; real SessionRouter, deliver handler and owner receiver, AppLeaseGate, SessionDrainRunner, runAppMove, the production inbound queue, a real ownership move to B). Hand-offs: same id twice on one machine 1; new id on B 1; nothing replicated 2; message only 2; message and delivery 2; saved on A without routing then retried on B 1 (two variants, correct). The test counted calls at a stubbed final dispatch; the mesh transport was in-process; no test exercises real replication ordering.

Why, from the code (main; functions named so line numbers can drift):
- The message id is derived only from the device and the request id (`derivedEventId('msg', seed)`), so a resend has the same id on every machine. The repeat guard is the request record (`MobileChatRequestStore`), per machine; B has none. `AppConversationStore.append` answers `appended: false` for the existing event, and the send route ignores it.
- A delivery event's id is derived from the seed and the state only (`derivedEventId('dl', seed, state)`), so B's `delivered` after A's has the same id and is dropped on insert: the stored row still names A, and no machine can tell its own delivery from another's.
- The parent design (`app-conversations-in-the-pool.md` §2.7) says a phone retry to the new holder cannot duplicate because of the event's id. The evidence refutes that; this PR corrects that sentence.

Why a stored record cannot prove the agent dealt with the message (found in review; the Chief of Staff agreed on 29 November): a `delivered` event only proves `dispatch` returned; the receiving machine can go down mid-turn, and typed input to a session mid-turn or mid-compaction can vanish even though the send reported success. An agent reply in the store has no link to the turn it answers. Nothing records which session received a hand-off. So this spec never newly skips a hand-off because of a `delivered` record.

**One existing path loses messages.** The inbound queue's drain (`createAppDrainDeliver`, `appConversationPool.ts`) skips a message whose reduced delivery state is anything but `pending` or `unknown`, whichever machine wrote it. A `refused` event means different things : the person's stop arrived while the message was on its way (`app-stopped`), the sender was rejected, a team event failed its signature or named no person, or the message was simply undeliverable (no dispatcher on that machine, or the conversation gone). The last kind never reached a session and is lost when the drain skips it. The others must keep being skipped: B cannot re-check most of them (the stop is held in A's memory; a team key may not have reached B). Fixing that loss changes delivery and is not settled by this spec: it moves to CMT-133 (section 4); the recorded reason it needs is part of that work.

## 2. What changes

One change, on the development agent first (a short maturation ladder, see Maturation plan), behind one switch, `multiMachine.appSendRepeat.line`. The Chief of Staff chose the ladder on 29 November: the line changes how every agent behaves on a warning that can be false.

**A possible repeat is said out loud.** When the send route or the owner's `deliverForwarded` is about to hand off a message whose delivery events include an earlier hand-off, it hands off with one fixed, server-written line:
   - an earlier `delivered` event (from any machine, including this one): "This may be a repeat: this message was already handed to the agent at <time> (recorded by <machine>). Check what was done before acting on it again. If it was already done, say so and do not repeat it. If it was not, do it now."
   - an earlier `unknown` event: "This message may already have been handed to the agent at <time> (recorded by <machine>, which could not confirm it). Check before acting on it again. If it was already done, say so and do not repeat it. If it was not, do it now."
   No line when there is no delivery event, or only `refused` or `pending` ones: no evidence of an earlier hand-off is available. The wording names the machine that recorded the event, not where the session ran, since a forwarded message is recorded by the holder and run by the owner. A second forward of a message the owner already received is still answered `duplicate` by `DeliverMessageHandler`'s receipt check, as today, before any line or dispatch. The inbound queue's drain is unchanged: it keeps today's skips.

**Why the ladder can be short.** The line only adds server-written text inside the tag; it never suppresses, never changes routing, never changes the drain, and never changes what the phone shows. Its risk is the agent over-reacting to a false warning, which is why it fires only on a recorded earlier hand-off (`delivered` or `unknown`) and says "check", never "skip". It fixes something the person feels: after a takeover the agent is told the message may already have been acted on, instead of silently acting twice. With the switch off, no line.

## 3. Design details

1. **The line's place.** The line is written inside the conversation tag's brackets (`[app:<alias> … repeat: <the line>]`), which only the server writes, in both branches of `appInboundDispatch.detailed`: the short form and the long-message pointer form. The 500-character test that selects the long form, and the long-form message file, use the tag without the line. The line never goes into the context file or the message file, where history and text are written unescaped. It travels as a new `repeatNote` field on `DeliverStoredInput` and `AppDispatchInput`, separate from the existing `sessionNote`. `<machine>` is the registry display name passed through `cleanConversationTitle` and capped at 40 characters; `<time>` is the event's ISO time. The registry is read once per route call; if it cannot be read (`loadRegistry` throws), the line says "another machine" and nothing else changes. The events are read with a new `deliveryEventsFor(messageId)` (the `deliveries_msg` index already exists), which returns each stored event with its state, time and writer (`machineId`). Today two machines' events for the same state share one id, so the stored row names the first writer; the line then names that machine, which did record an earlier hand-off.
2. **Signal.** One feature-evidence row per message that, at hand-off, already had any delivery event, under `featureId: multiMachine.appSendRepeat`, with the outcome (`handed-off-with-line` or `handed-off-no-line`) and the earliest event's state; plus `stored-without-delivery` when the message was already stored with no delivery event (the case the route's ignored `appended: false` shows). Coverage is counted over distinct message ids. A resend that beats all replication leaves no row; the rows measure coverage only among messages that found an earlier record. These rows are the evidence CMT-133 starts from.

**Agreement between the two stores (Cross-Store Coherence).** Invariant: the replicated delivery events are authoritative; the per-machine request record is a replay cache. This spec does not change how the route answers from either; it only reads the events to choose the line. A scheduled sweep is part of CMT-135 (due Tue 8 Dec 18:00 PT).

**Verify the state, not its symbol.** The line: symbol, a `delivered` or `unknown` event for the message; state claimed, only that a machine recorded an earlier hand-off (or an unconfirmed one), never that the agent acted; corroboration, the event's writer, which must be in the current pool registry for its name to be shown (otherwise "another machine"); unmeasurable (no event, or the read fails): no line, the hand-off happens as today.

## 4. What this does not cover

Moved to CMT-133 (due Fri 4 Dec 18:00 PT), with the review findings and the earlier, fuller design attached:
- **Recording each machine's delivery event and its reason** (writer in the event id, a validated `kind`, never added after storage, `undeliverable` only at the two no-dispatcher branches): nothing uses it until the drain and replay work, so it ships with that work (the constitution's Maturation Path standard).
- **The drain losing an undeliverable message**: today the drain skips another machine's `refused`, including a refusal that only meant nothing there could take it. The fix changes delivery, and review found open design points: a machine's own `undeliverable` (still lost), conversation-gone refusals (kindless here), and what wins when the records disagree.
- **Replaying a recorded handled history command** instead of today's 403: review found that nothing checks the stored message is really a history command, so a forged `handled` record could suppress an ordinary instruction.
- **The drain handing off on another machine's `delivered`**: review found open precedence questions with a recorded stop on a third machine, and how it combines with the line's switch.
- **The double itself when an earlier hand-off is on record**: the message is handed off again, with the line. A suppression needs a turn link (the session recording which inbound message each reply answers, telling an acknowledgement from an answer); the parent's drain ledger (§2.5, `drained` versus `drained-interrupted`) may give part of that proof.
- **Nothing replicated yet**: no record, no line, a silent double.

Also not covered:
- **Agent judgment**: the line relies on the agent checking; after an unplanned takeover the new session may see only the replicated conversation, so a session that does not check can still act twice.
- **Mixed versions and per-machine switches**: older machines add no line; two machines' switches can differ.
- **Telegram** (reading only): a planned handoff passes the exact poll position (`TelegramAdapter.stopConsuming`); an unplanned change can re-read an update the old machine handled but had not confirmed, guarded only per machine (`InboundDeliveryStore`): CMT-134, due Mon 7 Dec 18:00 PT.
- **Slack**: the Socket Mode client acknowledges each envelope on receipt, so Slack does not resend an event the old machine already took. The parent design (§2.4) says the inbound queue's drain closes Slack's acked-then-lost gap; not re-verified here.

## 5. Tests

- conversation moved to B, A's `delivered` replicated, resend on B: handed off with the delivered line, inside the tag, in the short and in the long-message form; the 500-character choice is unchanged by the line; the person's history shows one row.
- an `unknown` event: the unknown line; only `refused`: no line.
- A answered 503 owner-unavailable (no delivery event), retried on B: one hand-off, no line, a `stored-without-delivery` row.
- a message whose text imitates the line, short and long: the session sees the server's line only inside the tag; the text's copy is outside it.
- a registry that cannot be read, or a writer outside the pool: the line says "another machine"; the hand-off happens.
- a second forward the owner already received: `duplicate`, no line, no dispatch.
- this machine's own retries never carry the line, because they never hand off a second time: the same id twice on one machine is answered from the request record, the drain skips its own earlier delivery, and a repeated forward is answered `duplicate`. The line from this machine's own `delivered` event appears only when its request record was lost (for example a restart) and the message really is handed off again.
- exact stop words, resent to B with an earlier `delivered` on record: the stop path runs as today and nothing is handed off, so no line.
- the drain: unchanged for every state (today's tests pass as they are).
- the switch off: no line.
- same id twice on one machine unchanged; a new id on B hands off with no line.
- the two tests that first showed the double (`q4-same-id-two-machines`, `q4-same-id-real-router`, which resend the same message to a second machine) still show it, now with the line.

**Live proof before done** (Live-User-Channel Proof): before the change is called done, a run on two throwaway test agents on two hosts (a same-host pair cannot prove a takeover): a message sent through the real app send route on the first, the serving role moved to the second, the same request resent; the second agent's session must receive the message once, with the line inside the tag, and the person's history must show one row. A signed pass or fail record of that run goes with the PR.

## 6. Decision points touched

- Add a repeat line — invariant; basis: enumerable-domain; evidence: the message's delivery events either include a `delivered` or `unknown` event or they do not; the line only adds text and never suppresses or reroutes.

## 7. Multi-machine posture

- **The evidence is `unified`**: delivery events and the stored messages live in the replicated app conversation store (events arrive by `ingestReplicated`). Coverage is exactly as good as replication (section 4).
- **The switch is meant to agree on every machine**: it is listed in the machine-coherence manifest (`machineCoherenceManifest.ts`), so a machine whose setting differs raises the existing skew alarm. During a rollout, a machine on an older build simply adds no line; that only removes the warning, never a message.
- **The feature-evidence rows** are per machine, read through the existing pooled evidence reads.
- The per-machine request record is an existing surface this spec does not introduce or change; its posture is CMT-135's decision.

## 8. Frontloaded Decisions

- No new skipped hand-off, and no change to the drain (Chief of Staff, 29 November).
- The repeat line goes through a short maturation ladder (Chief of Staff, 29 November): development agent at merge, fleet once the live two-host proof passes there. One switch: `multiMachine.appSendRepeat.line`, listed in `DEV_GATED_FEATURES` with that justification.
- Everything that changes delivery, the replay, and the recording of writer and reason, is CMT-133 (Chief of Staff, 29 November: ship only what the verification round left quiet).
- No phone change; the phone rule and the turn link are CMT-133.

## Maturation plan

- **test-agent-live:** before merge, the live two-host proof in section 5 on two throwaway test agents, switch on.
- **dev-agent-live:** this development agent, switch on at merge (PR in the Studio test queue by Tue 1 Dec 12:00 PT).
- **graduation criterion:** the same live two-host proof run on the development agent's machines passes on both sides: the line shown on a true repeat after a takeover, and absent on an ordinary message (a new request id, and a first send). The two Q4 tests and the section 5 tests stay green. No waiting period; the counts in section 3.2 are evidence, not a gate.
- **fleet:** a dated follow-up PR <!-- tracked: CMT-131 --> switching the default on for the fleet, in the Studio test queue by Fri 4 Dec 12:00 PT, opened as soon as the criterion holds; if the proof fails, the reason and a new date are recorded on CMT-131 the same day.
- **dark-window:** the fleet stays off from the merge until that follow-up <!-- tracked: CMT-131 --> merges, planned at under four days.
- **ladder:** multiMachine.appSendRepeat.line

## 9. Left behind (wording-level review notes, not design)

- Putting the message id in the line so a session can match a repeat itself: useful, and taken to CMT-133 together with the turn link.
- The `loadRegistry` read is synchronous, so there is no slow case to bound.
- A second `undeliverable` from a re-forward is once per queue row: relevant to CMT-133's drain work.

## Tracked commitments

> **CMT-131** — "Date for the fix PR to the Chief of Staff by Sun 29 Nov 21:00 PT"

> **CMT-133** — "Design note with the Apple session by Fri 4 Dec 18:00 PT, after the CMT-131 fix merges"

## Related work

```related-work-json
{
  "observedAt": "2026-11-30T07:10:00Z",
  "paths": [
    "src/core/appInboundDispatch.ts",
    "src/core/appConversationPool.ts",
    "src/server/mobileConversationRoutes.ts",
    "src/core/AppConversationStore.ts"
  ],
  "keywords": [
    "repeat",
    "resend",
    "duplicate"
  ],
  "semanticScope": "an app message resent to a second machine after a takeover being handed to the agent twice",
  "mergedLookbackHours": 72,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "Studio project registry (GET /projects, 28 items) searched for resend, duplicate, repeat, app conversation, no-loss and Telegram parity",
      "locator": "evidence:studio-get-projects-2026-11-30T07:08Z",
      "matchCount": 2,
      "matches": [
        {
          "ref": "telegram-parity",
          "decision": "extend",
          "reason": "This is that project's own work (CMT-131); it owns app and Telegram message delivery."
        },
        {
          "ref": "machine-stewardship",
          "decision": "set-aside",
          "reason": "Matched on 'no-loss' wording about disks; it runs the test machines, not message delivery."
        }
      ]
    },
    "open-specs": {
      "coverage": "partial",
      "limit": "The keyword scan matched about 100 specs on generic words (repeat, duplicate); only the app-conversation and inbound-dedup specs were read and dispositioned.",
      "evidence": "instar dev:claim-check over the four paths with keywords repeat, resend, duplicate",
      "locator": "repo:docs/specs",
      "matchCount": 3,
      "matches": [
        {
          "ref": "docs/specs/app-conversations-in-the-pool.md",
          "decision": "extend",
          "reason": "The parent design; its §2.7 claim that a retry to the new holder cannot duplicate is refuted by the Q4 tests and corrected here."
        },
        {
          "ref": "docs/specs/a2a-inbound-id-ledger.md",
          "decision": "set-aside",
          "reason": "Agent-to-agent inbound dedup by message id; a different channel with its own ledger."
        },
        {
          "ref": "docs/specs/THREADLINE-RELAY-CONTENT-DEDUP-SPEC.md",
          "decision": "set-aside",
          "reason": "Threadline relay content dedup; not app conversations."
        }
      ]
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "instar dev:claim-check open PRs touching the four paths",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 3,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4146",
          "decision": "set-aside",
          "reason": "Daily purpose review; touches appInboundDispatch.ts in unrelated lines, so at most a textual merge."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4138",
          "decision": "set-aside",
          "reason": "Spawn cap PR B; touches AppConversationStore.ts elsewhere; no overlap with the delivery-events read."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4039",
          "decision": "set-aside",
          "reason": "Replays saved mobile messages after a reconnect on one machine; it does not involve a second machine's delivery record. Its replayed hand-offs pass through dispatch unchanged."
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "instar dev:claim-check merged PRs touching the four paths in the lookback",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Amerged",
      "matchCount": 1,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4080",
          "decision": "reuse",
          "reason": "The app origin line; this branch is cut from main after it merged and keeps its tag shape, adding the repeat line inside the same brackets."
        }
      ]
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "Studio initiatives and projects read 2026-11-30 07:08Z; local initiatives (25) searched with the same words",
      "locator": "evidence:initiatives-2026-11-30T07:08Z",
      "matchCount": 1,
      "matches": [
        {
          "ref": "conversation-effort-hierarchy-build",
          "decision": "set-aside",
          "reason": "Matched 'app conversation'; it builds the conversation tree, not delivery."
        }
      ]
    }
  }
}
```

## 10. Open questions

*(none)*
