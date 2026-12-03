# Side-Effects Review — app messages: tell the session when a message may be a repeat

## Summary of the change

Spec: `docs/specs/app-send-replicated-repeat.md` (converged in 8 rounds, approved, CMT-131). When the phone resends an app message and the resend reaches a second machine after a takeover, that machine hands it to the agent again (proven by `tests/integration/q4-same-id-real-router.test.ts`). The stored records cannot prove the agent acted on the first hand-off, so nothing is skipped. Instead, when a message about to be handed off already has a `delivered` or `unknown` delivery event on record, the session gets one server-written line inside the conversation tag: it may be a repeat, check before acting, "If it was already done, say so and do not repeat it. If it was not, do it now."

Files:
- `src/core/appSendRepeatNote.ts` (new) — builds the line from the message's delivery events. The earliest `delivered` event wins over an `unknown` one. The machine name is cleaned and capped at 40 characters; unknown or throwing lookups read "another machine".
- `src/core/AppConversationStore.ts` — `deliveryEventsFor(messageId)`, a read of the existing `deliveries` table (indexed).
- `src/core/appInboundDispatch.ts` — `AppDispatchInput.repeatNote`; `appInjectionTag` takes it inside the brackets (brackets and line breaks stripped). The 500-character long-form choice and the long-form message file use the tag without the line.
- `src/core/appConversationPool.ts` — `DeliverStoredInput.repeatNote`, passed to dispatch. `repeatNoteFor()` is called on the owner's `deliverForwarded`, and records `multiMachine.appSendRepeat` evidence rows. The drain does not call it.
- `src/server/mobileConversationRoutes.ts` — the send route calls `repeatNoteFor()` before its local hand-off; `alreadyStored` comes from `append().appended === false`.
- `src/core/AppConversationService.ts` — optional `repeatLine` dependency.
- `src/commands/server.ts` — wires it: `resolveDevAgentGate(multiMachine.appSendRepeat.line.enabled)`, names from the current pool list.
- `src/core/types.ts`, `src/core/devGatedFeatures.ts`, `src/core/machineCoherenceManifest.ts` — the config type, the dev-gated entry and the coherence manifest entry.
- Tests: `tests/unit/app-send-repeat-note.test.ts` (new, 17), and `tests/integration/q4-same-id-real-router.test.ts` (line asserted per case, plus a switch-off case).
- Spec companions: `tests/integration/q4-same-id-two-machines.test.ts` (the earlier route-level proof, unchanged), the spec, its ELI16 and the convergence report.

Tier 2. 10 source files and about 150 added lines. 8 spec review rounds (Tier 2 cap 6, plus one narrow round and a split approved by the Chief of Staff). First commit attempt.

## Decision-point inventory

- Whether to add the repeat line: invariant (enumerable domain). Either a `delivered` or `unknown` event exists for the message, or it does not. The line only adds text; no hand-off is added, removed or rerouted.

## 1. Over-block

No issue identified: nothing is blocked. The line can appear on a message the agent never acted on, when the first hand-off vanished. That is why it ends with "If it was not, do it now", so a false warning never becomes a silent drop.

## 2. Under-block

- No line when nothing has replicated yet. The double then happens silently, as today. Tracked in CMT-133, due Fri 4 Dec 2026.
- No line for a machine on an older build, or with the switch off.
- The line relies on the agent checking.

All three are named in spec section 4.

## 3. Level-of-abstraction fit

The line is computed at the two hand-off points that can carry a cross-machine repeat (the send route, and the owner's forward receive). It is rendered at the single injection builder, `appInboundDispatch.detailed`, which both paths reach. The drain is deliberately unchanged (spec section 8).

## 4. Signal vs authority compliance

Pure signal. The line is text for the session's judgment and holds no blocking authority. Every failure (switch unreadable, store read throws, name lookup throws) means no line, or "another machine", and the hand-off proceeds exactly as before.

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point. The line's presence is an enumerable fact about stored events, and the judgment stays with the agent.

## 5. Interactions

- `sessionNote` (the SEC-164 key-removed note) is unchanged and stays a context-file note. `repeatNote` is a separate field.
- `DeliverMessageHandler`'s receipt check answers a repeated forward `duplicate` before `deliverForwarded`, so there is no line and no dispatch.
- The same id twice on one machine is answered from the request record and never reaches dispatch.
- Exact stop words take the stop path before dispatch.
- Evidence rows use the existing `featureEvidence.record`.

## 6. External surfaces

- What a session receives changes only when the switch is on (development agents) and an earlier hand-off is on record.
- The phone, the web console and stored history are unchanged: the line is never stored. The Apple app session confirmed the apps draw the stored message (not tested by them).
- No new route, and no config default written: dev-gated with `enabled` omitted.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface — not applicable.

## 6c. Delight the user (Delight the User standard)

- Screenshots: no visible change. The line goes only into the text handed to the agent's session; no screen a person sees changes.

## 7. Multi-machine posture (Cross-Machine Coherence)

- **The evidence is replicated.** Delivery events live in the replicated app conversation store, via `ingestReplicated`, so a machine sees another machine's earlier `delivered` once it replicates. That is the whole mechanism.
- **The switch is per-machine config**, listed in `machineCoherenceManifest.ts` (`appSendRepeat.line.enabled`, dev-gate, live read), so a mismatch raises the existing skew alarm.
- **Evidence rows** are per machine, read through the existing pooled evidence reads.
- No user-facing notice, no durable state of its own, no URL.
- No status surface changed.

## 8. Rollback cost

Pure code change, with no persistent state, no migration and no stored text. Turning the switch off (or omitting it on the fleet, which is the default) removes the line immediately. A revert is a normal patch.

## Conclusion

A small, additive signal. The review produced the line's closing sentence (from the Apple app session), the plain tag for the 500-character choice, and the "another machine" fallback. Clear to ship to development agents. The fleet promotion is a dated follow-up after the live two-host proof (spec Maturation plan; in the queue by Fri 4 Dec 2026).

## Second-pass review (if required)

**Reviewer:** independent general-purpose subagent (Claude), fresh context, read-only, 2026-11-29 22:55 PT.
**Independent read of the artifact: concern, then resolved.**

- First read: the code paths are correct (computed once, before the hand-off's own event, at both sites; nothing can get inside the brackets; the 500-character choice and message file exclude the line). Concern: several tests the spec's section 5 names were missing: an exact stop resent with an earlier delivered event, a second forward answered duplicate, the stored-without-delivery evidence row, and an unknown event's line.
- Resolution:
  - Added to `tests/integration/q4-same-id-real-router.test.ts`: the exact stop resent to B (never handed off, so no line); a second forward to the owner after the holder lost its request record (reaches B's deliver handler again, answered by the receipt check, no second hand-off, no line); and own request record lost (handed off again on that machine, with the line naming it).
  - Added to `tests/unit/app-send-repeat-note.test.ts`: four `repeatNoteFor` cases (the unconfirmed line plus its row; stored-without-delivery; refused-only; switch off, no dependency or a throwing store means no line and no row).
  - Second read: the exact-stop test had no earlier `delivered` on B (A records a stop as `intercepted`) and did not check B's answer. Fixed: the test now writes a `delivered` event for the message on B before the resend, asserts it is on record, and asserts that B answers the resent stop with A's status and outcome and never hands it off. Real-router file: 11 of 11 pass (23:10 PT). Third read: concur, with one non-blocking note (the outcome compared only B with A); closed by asserting A's stop outcome is present.
  - The first attempt at the duplicate-forward test handed the message off twice. That was a setup error (no ownership record, so the holder served it itself), not a defect, and it became the own-record-lost test.

## Evidence pointers

- `tests/unit/app-send-repeat-note.test.ts`: 17/17 (wrapped run on the M5, 2026-11-30 00:40 PT).
- `tests/integration/q4-same-id-real-router.test.ts`: 11/11, including the healed case with the line, the switch-off case, the no-line controls, the resent stop, the duplicate forward and the own-record-lost case (23:08 PT).
- `tests/integration/q4-same-id-two-machines.test.ts`: 5/5.
- Unit files: devGatedFeatures-wiring 344, machine-coherence-manifest 22, machine-coherence-evaluate 33, app-dispatch-engine 16, device-client-wording 9, app-conversation-identity 7, app-conversations-pool-consumers 14, documents-app-notes 2, work-board-wiring 19 — all pass.
- `tsc --noEmit`: clean.

## Follow-up after the second reader (Pipeline Strategy, 2026-11-30 00:35 PT): concur, three non-blocking points, all taken

- Wording: the release note's "What to Tell Your User" now says plainly that the change warns and does not stop the duplicate. The agent can still receive a message twice, and act twice if it does not check, until CMT-133.
- Measure for CMT-133: each `multiMachine.appSendRepeat` row carries `deliveredElsewhere`, true when a delivered event was written by another machine. That is the size of what a suppression would remove. A unit test covers both sides.
- Tests: the real-router file now asserts two hand-offs in every repeat case, so CMT-133 turns these tests red on purpose. Re-run on the new tree: `tsc` clean, unit 17/17, real-router 11/11.

