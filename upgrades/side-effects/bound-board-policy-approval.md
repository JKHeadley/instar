# Side-Effects Review — one card to start waiting agent-only work cards

**Version / slug:** `bound-board-policy-approval`
**Date:** `2026-12-03`
**Author:** `echo (echo-one-decision-card)`
**Second-pass reviewer:** `fresh reviewer subagent (see below)`
**Change class:**
`Change class: capability — ladder: not applicable: one owner-sent card per agent with no switch and no dark phase, so there is nothing to graduate through`

## Summary of the change

The owner can let the agent-only work cards that are waiting start, and let later agent-only cards start by themselves, with one card and one Face ID tap. The server builds the card from the live Work Board (`POST /trust/board-policy-bound`): it names how many cards start, how many stay paused, and what Approve does. The approval is recorded as a bound policy record (`wb-policy:bound:<consumptionId>`) carrying the exact list of `cardId:materialHash` entries shown. A card is released only if it is on that list with unchanged content, or if the server marked it at creation as made after this approval (`seenPolicy`), and in both cases only if it is agent-carried and inward. Files: `WorkCardStore.ts` (schema, fold rule `boundPolicyAt` / `boundReleases`), `WorkBoardService.ts` (cohort, durable write, void, marker), `WorkBoardRuntime.ts` (durable-write seam), `TrustJourneyStore.ts` (new kind, reader version 2, recovery fields), `AccountPathService.ts` (send floor, preflight, recovery helpers), `TrustJourneyRuntime.ts` (summary, apply, refresh cap, upgrade closure, recovery loop), `boundBoardPolicyPort.ts` / `boundBoardPolicyCard.ts` (new), `routes.ts` (new route), `workBoardRoutes.ts` (strict-write notice), `ownerNeedsSources.ts` (Needs-you), `server.ts` (wiring), one awareness entry, and four test files.

## Decision-point inventory

- `foldCard` approval requirement (`WorkCardStore.ts`) — modify — a bound record in force releases exactly its listed unchanged cards and server-marked later cards; inward agent cards only.
- `boundPolicyAt` (new) — add — the record is in force only as the newest policy record directly after its plain strict base and with no void naming its consumption.
- Send floor in `prepareProposal` — add — the bound kind is sent only when approval delivery is `accepted`; otherwise `no-approver`, nothing sent.
- Preflight in `consumeAndApply` — add — a changed board consumes nothing and refreshes the card (at most 3 refreshes per window).
- `createCard` server-only fields — add — a caller supplying `seenPolicy`, `bound` or `voids` is refused (`server-only-field`).
- Plain `board-policy` apply — modify — can now only narrow (strict); a widening plain request open at startup is superseded.
- Recovery loop — add — every 60 s, a consumption without outcome on this machine is applied before its 15-minute deadline, or voided after it.

---

## 1. Over-block

- A card edited after the owner saw it no longer starts from the approval, even if the edit is trivial. This is by design (the owner approved the content shown). Changing it back to exactly the shown content releases it again (tested).
- A named-id (server) card created after the approval does not get the marker, so it still asks. Named ids can be re-created on a lagging machine with a newer timestamp; the marker is restricted to random ids (security review F2). Owner-request cards that are named-id stay on their existing paths.
- After a cancelled approval (a void record), a fresh card can be built: a voided approval reads as a plain strict base (second-pass finding, fixed and tested).
- A void record is not a setting: it cancels only its own consumption and is skipped when the fold looks for the newest setting and its base. So a late void of an older, never-applied approval does not take a newer approval out of force (second-pass finding: before this, a late void silently undid the owner's newer approval). This refines the spec's row 6 wording ("the newest policy record") without changing what it protects: a voided consumption is never in force (tested both ways in `bound-board-policy-fold.test.ts`).
- If the second check (just before apply) finds the board changed after the consumption was written, the owner gets the generic not-applied answer ("the agent will need to ask again"), not a refreshed card as spec row 3 describes. Nothing starts, so this errs toward asking again; the refresh on this late path is part of CMT-2661's follow-up. <!-- tracked: CMT-2661 -->
- With no device that has turned on approvals, the card is not sent at all. The agent is told `no-approver` and the awareness entry tells it to say so plainly, not resend.

## 2. Under-block

- Two machines consuming the same request on a split lease: each writes its own bound record; once both are seen the fold leaves neither in force (tested). Between the two writes and the merge, each machine may release its own shown cards; those cards are exactly the owner-approved list, so the exposure is bounded to what was approved.
- A card that sends outward is never released by this path, whatever is listed; outward work still asks per card.
- The late-evidence notice of spec row 9 is not in this change: when a cancelled approval was already applied on another machine, the owner is not yet told what started there. The owner's not-applied message makes no promise of such a report. Tracked as CMT-2661 (due 2026-12-07 12:00 PST). <!-- tracked: CMT-2661 -->
- Two owner notices (approval cancelled by recovery; approval taken back by the strict setting) go through `notifyOwner`, which server.ts wires only when Telegram is set up, so an app-only owner does not hear them. The stale-tap answer is not one of them: it is the reply to the tap itself, in the app. The approval itself is unaffected (app, Face ID). Tracked as CMT-2662 (due 2026-12-07 12:00 PST). <!-- tracked: CMT-2662 -->

## 3. Level-of-abstraction fit

The release rule lives in the fold, the single place every surface reads `approvalRequired` from, so no surface can disagree. The approval proof rides the existing trust-journey device path (Face ID signature over `proposalHash`), not a new approval mechanism. The Work Board port is a thin adapter the trust runtime calls; it owns no approval decision.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] Yes — but the logic is a smart gate with full conversational context: the authority is the owner's own Face ID tap on a card whose exact text and list the server built.

The deterministic checks here (digest match, base match, list match, hash match) are invariants that refuse; they never approve anything on their own. Approval comes only from the person.

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point. Every check added is an invariant on an irreversible authority grant (exact list, exact content, exact base), deterministic by design and classified `invariant` in the spec's `## Decision points touched`.

---

## 5. Interactions

- **Shadowing:** the bound check runs after the existing per-card approval and owner-pick checks in `foldCard`, so an explicit owner decision on a card still wins. `policyOverride` (used to compute the cohort) skips the bound record so the cohort is computed against the plain policy.
- **Double-fire:** the recovery tick does not overlap itself (a `recovering` flag); it skips a request the live path holds in flight (`isInFlight`) and only recovers consumptions written by this machine (`machine` field). `writeBoundPolicy` is idempotent by key.
- **Races:** the durable write is awaited before the local index applies the record, so no card starts from a record that could be lost. The preflight runs before the consumption write and again before apply.
- **Feedback loops:** a stale tap refreshes the card at most 3 times per window, so a churning board cannot produce a card storm. After the third, the owner is told no new card is sent for now and agent cards keep asking one by one; nothing promises a later resend.
- **Uncertain save:** if the bound record was queued but not confirmed durable (`not-durable`, or the journal's `unconfirmed`), the approval writes no outcome and the owner is told the result is unknown. Recovery on this machine then applies it (if it is saved and in force) or cancels it with a void by the deadline. Before this fix the owner could be told "did not take effect" while the queued record later took effect.
- **Write domain:** `POST /trust/board-policy-bound` is classified `cluster-shared` in `WriteDomainRegistry`, like `/trust/requests`: it writes a request into the same replicated TrustJourneyStore (found by the pre-push write-domain ratchet).
- **Plain policy fold:** `policyAt` also skips void records, so a void never acts as a setting anywhere (bound fold, base, plain policy agree).
- **Recovery notice:** only the cancel branch (deadline passed, void written) tells the owner. A saved record later superseded by the owner's own strict save is recorded `not-applied` without a second notice, because cards may have started before that save and the save already told him.
- **Dashboard strict write:** saving the strict setting over a bound approval in force supersedes it; the owner gets one line ("Agent cards ask again…").

## 6. External surfaces

- **Owner:** one new card kind, sent to the paired app only, approvable only by Face ID. Words: server-built from the board (`boundBoardPolicyCard.ts`). The optional quote of the owner's earlier words is read by the server from the Telegram message log by topic and message id; the caller supplies only the reference. It is used only if the row is the owner's own, non-forwarded, not from the app or a team phone, at most 200 characters, with no control or hidden direction characters; otherwise `409 quote-not-verified` and the agent sends without it (spec row 2). App rendering of the card's lines is handed to the app session (echo-instar-app) as a tracked handoff.
- **Other agents/machines:** the bound record replicates through the existing Work Board journal kind; the trust records carry `minReader: 2`, so an older reader skips them rather than misreading them.
- **Persistent state:** new policy records in the Work Board journal, new trust-journey records. Both append-only.
- **Operator surface (Mobile-Complete):** the one operator action (approve) is completed on the phone with Face ID. Taking it back is the existing strict setting on the Work page.
- **Generic change parser:** the bound kind is deliberately NOT accepted by `POST /trust/requests` (`parseTrustChange`), a deviation from the spec's row-71 wording: accepting it there would let a caller supply the card's words. The change carries `cardText` (with its sha inside `proposalHash`) so the summary is derived from what the server built. Tested.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No dashboard renderer or approval-page file is touched — not applicable. The card's words are plain-language lines tested in `bound-board-policy-card.test.ts`.

## 6c. Delight the user (Delight the User standard)

- Screenshots: no visible change — no dashboard, pairing, site or approval-page file changes; the new card's words render through the app's existing trust-card view, handed to the app session.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

**replicated.** The bound record and void record are Work Board policy records on the existing replicated Work Board journal kind; every machine folds the same records to the same answer. Trust-journey request, consumption and outcome records replicate on the existing trust-journey kind with `minReader: 2`. Recovery is owned by the consuming machine only (`machine` + `recoverBy`). Notices: the owner notices (stale refresh, not-applied, strict-supersede) are sent by the machine acting, once; the not-applied notice reports confirmed local counts only. No URLs generated. No status surface added.

## 8. Rollback cost

Revert and ship a patch. Records already written remain in the journals: a reverted reader ignores `bound`/`voids`/`seenPolicy` as unknown fields and the policy reads as plain strict (`every-agent-card`), so every card asks again — the safe direction. Trust records with `minReader: 2` are skipped by older readers. No data migration.

---

## Conclusion

The review confirms the design's safety rests on the exact list, the durable-before-local write, the send floor and Face ID only. One deliberate deviation from the spec wording (no generic-parser path) is recorded above. Clear to ship once the focused tests and the second pass concur.

---

## Second-pass review (if required)

**Reviewer:** four independent reviewer subagents in sequence (2026-12-03 06:11 to 06:23 PST), each reading the staged tree fresh.
**Independent read of the artifact:** concur on the code (fourth read, tree d7987e11): no path starts a card without the owner's Face ID approval of exactly that card and content; outward and non-agent cards never released; local apply only after the durable write; voided consumptions never in force; voids skipped as settings in every fold; uncertain save writes no outcome; the server-read quote accepts only the owner's own non-forwarded words. Change class and Class-Closure mirror confirmed. Unauthenticated-call proof: `tests/e2e/bound-board-policy-alive.test.ts` (no token 401, wrong token 403, nothing sent).

Findings across the four reads, all resolved in this change: a late void undid a newer approval (voids are no longer settings); a not-applied notice could be false (only the cancel branch notifies; uncertain saves write no outcome); a voided approval blocked new cards (a voided approval is a strict base); recovery reported superseded records as applied (checks in force); the quote was caller-written (now read by the server from the log); owner messages and the release note promised resends or claimed evidence that did not exist (reworded). Tracked, not built: CMT-2661, CMT-2662.

---

## Evidence pointers

- Studio type check before rebase: exit 0 (2026-12-03 00:0x, odc-bound-tsc).
- Mac Mini focused run before rebase (54bd3c14): 3 files, 62/62 passed.
- New tests: `tests/unit/bound-board-policy-port.test.ts`, `tests/unit/bound-board-policy-approval-service.test.ts`, `tests/integration/bound-board-policy-route.test.ts`, `tests/e2e/bound-board-policy-alive.test.ts`.

---

## Class-Closure Declaration (display-only mirror)

`defectClass: unbounded-self-action`, `closure: n/a`, reason: the recovery loop is a bounded per-consumption re-drive, not an unbounded controller. Each consumption is acted on at most until it has an outcome: if the record is already saved it is reported `applied` only when it is the approval in force (`inForce`), otherwise `not-applied` (superseded); before its 15-minute deadline it retries apply on a 60-second tick, and after the deadline it writes one void and one outcome, which removes it from `consumptionsWithoutOutcome()`. While the board is off on this machine or the owner is unknown here, the void is retried each minute instead, so the consumption stays unsettled until the board returns. Steady state is zero work. The stale-card refresh is capped at 3 per window. The loop never restarts, spawns or kills anything.
