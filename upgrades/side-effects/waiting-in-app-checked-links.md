# Side-Effects Review — A pointer to an item waiting elsewhere carries that item's link, checked against the card

**Version / slug:** `waiting-in-app-checked-links`
**Date:** `2026-12-04`
**Author:** `echo (echo-one-decision-card)`
**Second-pass reviewer:** `independent reviewer subagent (see Second-pass review below)`
**Change class:** `Change class: correction — corrects: topic:141385#151609 — surface: a message that says something waits for the person in the app or on a card, with no link to that exact item or a link to a card that is not waiting on them, is handed back to the agent instead of reaching the person`

## Summary of the change

Refines the advisory tone-gate rule B26 (`B26_WAITING_ASK_UNLINKED`) per the converged spec `docs/specs/waiting-in-app-checked-links.md`. The rule now also covers a pointer to an item waiting elsewhere (the app, a card, Needs you, an approval page), first mention or not. It also checks a linked Work Board card against who that card is really waiting on.

Files touched:
- `src/core/MessagingToneGate.ts`: the rule text; `AskLinkedCard` gains `waitingOn`, `removed`, `otherMachine`, `notLookedUp` and `notChecked`; the new `serializeAskCardRow` and `b26CardCounts`; card rows render before log rows; the "other link" and HOW TO USE text; `waitingAskCardCounts` on the decision row only when B26 rendered card facts; prompt-id suffix `-b26v2`.
- `src/core/WorkBoardService.ts`: read-only `ownerWaitingState`; `setStoppedAppCardCheck` takes an optional `{ ready, warm }`; `stoppedAppCheckReady` and `warmStoppedAppCheck`.
- `src/server/ProjectAppCustomSource.ts`: `isIndexed()` and a coalesced `scheduleWarm()`.
- `src/commands/server.ts`: warms the project-app index after every commit of the three streams, on every machine, and wires readiness.
- `src/server/routes.ts`: `gatherWaitingAskFacts` computes card rows first, synchronously and from memory, against the shared evidence budget. A cold index means no wait state and a warm-up after the verdict. A card missing here is "not available at this link".
- `src/data/awareness/waiting-ask-links.md`: the agent-awareness entry.
- `docs/specs/waiting-on-you-links.md`: the graduation query now reads both prompt ids.
- Tests.

Tier 2. About 300 changed lines across 6 source files and 4 test files. Six spec rounds (the Tier 2 cap). Proportion: high for an advisory refinement; the outside reviewer kept finding real replication and settling edges, recorded in the convergence report.

## Decision-point inventory

- `B26_WAITING_ASK_UNLINKED` (tone gate, advisory): **modify**. It covers pointers (1b) as well as earlier asks (1a); the new-ask pass is judged per ask; card facts carry who the card waits on.
- `WorkBoardService.ownerWaitingState`: **add**. A read-only fact (invariant mapping over the closed lane set); it decides nothing.
- Project-app index warm-up: **add**. No decision. It rebuilds the project-app index after every project-app or work-card commit, on every machine (see §5 for the cost and the revocation timing).

---

## 1. Over-block

B26 is advisory: a citation hands the message back (`422 tone-gate-advisory`, not sent), and the agent complies or overrides with a reason. Nothing is held. The legitimate shapes that could now be handed back:

- A message that says the agent "added a button to the app". This is not a pointer: the rule requires something to be waiting on the person. It is pinned in the meaning tests.
- A full first ask in the message that also says it shows in the app. This passes; the rule says so explicitly.
- A card link to a card that exists only on another machine. It fires, because the console's card route reads only this machine's board, so the person's tap would show nothing. The hand-back says to link it from the machine that holds it, or to wait until it arrives here.
- A message linking a removed or internal card while saying it waits on the person. It fires, correctly: that card is not on the person's list.

## 2. Under-block

- Only Work Board cards get the "still waiting" check. Approval pages and decision documents need their link, but whether they are still open is not checked (CMT-2743).
- Firing on `'someone-else'` when the recipient is the owner is not done, because B26 has no reliable recipient fact (Left behind, CMT-2743).
- A chat "yes" beside an approval page is suggestion text only, unless the message contradicts itself.
- Permanent agent card links (`instar.sh/a`, `t=card`) stay counted as `other` until PR 3788 merges (CMT-2745).
- A cold project-app index reads UNCONFIRMED for that review, and the count records it.
- Code-built notices and queued redrives are outside B26 (CMT-1422).

## 3. Level-of-abstraction fit

The judgment stays in the existing LLM authority (the tone gate). The new code only adds deterministic facts to its prompt. `ownerWaitingState` reuses the owner board's `lane()`, so the fact matches what the owner sees and there is no parallel status list. The index warm-up lives in the source that owns the index.

## 4. Signal vs authority compliance

- [x] No — this change produces a signal consumed by an existing smart gate.

Card facts are data quoted to the LLM tone gate. B26 stays advisory, and its comply-or-override reaction is recorded as before. No brittle check gains blocking authority.

## 4b. Judgment-point check

Whether a message points at an item waiting elsewhere, and which links count, is judged by meaning by the model. The floor is advisory. The arbiter is the graded reactions under prompt id `-b26v2`. The card fact is an invariant mapping. No static heuristic is added at a competing-signals point.

## 5. Interactions

- **B19_PARKED_ON_USER:** the existing de-confliction line is unchanged.
- **`waitingOnOwnerCount`:** not changed. It keeps its own loop, and a test pins agreement with the new method.
- **`settle()` on the lead:** unchanged. The new warm-up is coalesced, and on the lead it finds the index already built.
- **`invalidate()` racing a warm-up:** harmless. The rebuild recomputes from scratch.
- **Cost of the warm-up (raised by the second pass).** Each commit of the three streams (project-app records, blobs and work cards) is followed by one coalesced, synchronous `index()` on every machine. That rebuild:
  - merges the app records and blobs;
  - checks revision chunks on disk, memoised per chunk in `diskKnown`, so a warm rebuild does almost no new disk reads;
  - applies revocations.

  On the lead this is not new: `settle()` already calls `apps()`, which calls `index()`, after every such commit. Standbys now pay the same rebuild instead of building lazily on the first read. Work-card commits are frequent (progress notes, taps), so a standby does one extra rebuild per commit burst. `setImmediate` plus the pending flag folds a burst within one turn into one rebuild. The size is the same as the lead's existing per-commit rebuild, which runs today without a reported stall.
- **Revocation timing on standbys (raised by the second pass).** `index()` applies revocations: it deletes the disk data of revoked keys, erased watermarks and deleted apps. A standby used to apply them on its first read after the commit; it now applies them right after the commit. These are the same deletions, already required, done sooner, so an erasure is honoured on every machine without waiting for a read. A failed deletion is still reported through the existing `applyRevocations` failure path.
- **The review budget:** the card work is in-memory and runs before the Telegram read, so the 750 ms race still bounds the log read only.
- **The decision row:** byte-identical unless B26 rendered card facts (pinned).
- **`tests/unit/project-app-custom-wiring.test.ts` (found after the first push).** Two of its assertions pinned the old wiring, and the M5 run had not included that file. (1) The regex required both commit observers to end at `scheduleSettle(); }`. Adding `scheduleWarm()` to both made it find 0 instead of 2. It now pins both with `scheduleWarm()` and still requires exactly 2 matches, so a dropped observer, or a dropped settle or warm-up in either one, still fails it. (2) The literal `setStoppedAppCardCheck(... === true);` no longer matched once the call took `{ ready, warm }`. It now pins the call together with both the `ready` and the `warm` lines.

## 6. External surfaces

- The prompt the tone gate sees on development agents changes (switch `toneGate.waitingAskLinks.enabled`, already live there).
- The decision rows gain `waitingAskCardCounts` and the new prompt id.
- The agent-awareness entry text changes and reaches agents on update through the awareness registry. No migration is needed.
- No new endpoint, config key or stored state.

## 7. Multi-machine posture

- **Card facts:** read from this machine's board view, which is replicated.
- **Not available at this link:** a card absent here reads this way because the link opens this machine's console. The hand-back wording uses this agent's registered, unrevoked machines (`getActiveMachines`), and an unreadable registry gets the peer wording.
- **The project-app index:** machine-local by design (a cache). It is now warmed after every commit on every machine, standbys included, which also applies revocations there at commit time instead of at first read (§5).
- **Status surfaces:** none new.
- **User-facing notices:** none new; B26 hand-backs go to the sending session.

## 8. Rollback cost

Code revert only: rule text, the optional fact fields, the shared method, the serialiser and count function, the warm-up, the decision-row field, the prompt suffix, and the graduation sentence in the parent spec. Turning `toneGate.waitingAskLinks.enabled` off removes the rule at once. No state or migration to undo.

## Second-pass review

**Reviewer:** an independent subagent. It read the code without running anything.

**First pass:** Concern raised. Every machine now rebuilds the project-app index after each work-card commit, which includes `applyRevocations` disk deletions on standbys, and this artifact did not state that cost or the change in timing. Smaller points:
- The gather could record a card row as looked up that the renderer then dropped for budget, so the recorded counts could disagree with what the judge saw.
- Spec tests for the owner start decision and for a full budget were missing.
- The waiting-state tests derived their expected values from the lane under test, and did not check that the taps succeeded.

**Fixes:**
- The gather records an over-budget row as `notLookedUp`.
- §5 and §7 here state the per-commit rebuild cost and the earlier revocation timing on standbys.
- The tests pin literal states and assert `.ok` on the taps.
- A guard test pins that no server code passes an owner start decision.
- A route test covers a full evidence budget.

**M5 run (d656361e, tree 7ba94030):** tsc 0; unit 72/72; integration 18/18.

**Recheck:** "Each one fixes what I raised. ... Nothing I read gives the gate any new blocking power." The reviewer judged the Change class line correct.

Concur with the review
