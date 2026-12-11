# Side-Effects Review — an agent withdraws its own unacted Work Board card

**Version / slug:** `agent-withdraw-own-card`
**Date:** `2026-12-11`
**Author:** `Gap Fixes Go Live (echo)`, author helper
**Second-pass reviewer:** see the Second-pass review section

**Change class:** correction — corrects: an agent being unable to take a finished card it opened off the owner's Needs You list — surface: Work Board records, reader fold and card view

## Summary of the change

Chief b4bb2b9e / c6a9fa4c / ed4a45d4 (rung 6). Project Momentum has three finished cards stuck on the owner's list; the owner's rule is that anything an agent can fix is never shown to him. Search first: absent on main and in open PRs; CMT-155 covers phone pairing only (Telegram Parity 6057df13); POST /needs/withdrawals covers Chief-of-Staff asks only and stays out of this car.

- Reader (`src/core/WorkCardStore.ts`): an agent tap is accepted only as `archive` with a non-empty reason (2000 max) or `unarchive` naming an archive, with an optional claimed caller label. One shared rule, `agentArchiveBar`, bars `not-agent-opened` (a person opened it or it came from a person's request), `person-acted` (any person-written record on the card) and `not-withdrawable` (inward, server-owned, phone-only or removed). The fold keeps agent archives in their own list, `agentWithdrawals` (standing, restored, overridden or rejected); they never enter taps, closeout, approvedBy or lessons. An agent archive with a person write before it is rejected; a person write after it overrides it. An agent unarchive restores only a standing agent archive. A standing withdrawal joins `archives`, so the card leaves Needs You through the same paths as a person's archive. Shape failures stay rejected and stall the stream as today; context failures are inert, so an agent record can never make an approved card unreadable.
- Writer (`src/core/WorkBoardService.ts`, `src/server/workBoardRoutes.ts`): `agentWithdraw` and `agentRestore`, bearer agent only (a person, scoped session or server writer gets 403); reason required, capped at 500, credential-checked; refusals 409 `person-acted`, `not-agent-opened`, `not-withdrawable`, `already-withdrawn`, `not-agent-withdrawn`; the check and the write happen in one synchronous call, so a person's tap that lands first wins. The claimed caller (body.session or X-Instar-Session) is stored as a claim. `agentWithdrawalsByDay` (14 days) is added to GET /work-board.
- Gate (`src/server/routes.ts`, `src/commands/server.ts`, `src/core/types.ts`): every build with this reader advertises `seamlessnessFlags.agentArchiveReader: true`. Withdraw and restore refuse 409 `mixed-versions` unless every other active machine advertises it in a report received within 15 minutes; unknown, stale or unreadable means refuse.
- Card view and awareness note: "Withdrawn by the agent: <reason>"; `src/data/awareness/agent-withdraw-own-card.md`.

Harm removed: finished agent cards waiting on the owner.

## Decision-point inventory

- Which agent taps the reader accepts (widened narrowly, with barring rules in the fold).
- Whether an agent withdraw is allowed (the bar rules plus the peer gate).

## 1. Over-block

Any person-written record bars withdrawal, including an edit or answer, which is stricter than "no tap". A machine asleep for 15 minutes keeps the gate closed.

## 2. Under-block

Every Echo session holds the same bearer and createdBy records only agent or person, so any Echo session can withdraw any unacted agent-opened card, including one another session is waiting on. Covered by the stored reason and claimed caller, the one-call restore and the daily count on GET /work-board (Chief c6a9fa4c). A peer that rolls back to an older build looks current until its first report after the restart, at most 15 minutes if it stays unreachable.

## 3. Level of abstraction

The limits sit in the reader's fold, so a faulty or older route on any machine cannot hide a person-decided card; the route repeats them for a clear refusal.

## 4. Signal vs authority

Narrows nothing a person holds: person taps keep full authority and override any agent record.

## 5. Interactions

Replication: older readers reject agent taps and would stall the stream, which is why the writer waits for every peer's reader advert. `writerBinding` is an existing field. Restore uses the existing unarchive fold. Existing tests asserting exact card-view keys or the unknown-kind error list may need an update.

## 6. External surfaces

The owner's Needs You list loses finished agent cards; a new count on GET /work-board; a new awareness note.

## 7. Multi-machine posture

Replicated: work-card records already replicate through the journal stream; the reader rules run on every machine, and the writer is gated on every peer advertising the reader.

## 8. Rollback cost

Revert and ship a patch. Agent archives written before a rollback would stall the stream on reverted machines, so roll back only after an agent restore of each standing withdrawal, or roll forward.

## Second-pass review

**Reviewer:** Identity (echo-identity-and-security-levels), the one non-author pass named by the Chief for the person-tap boundary, read only (CONCUR 02:59 PT Fri 11 Dec 2026 on tree d8284ba8, message 20575aad, sent under the label 'identity-review' and confirmed as Identity's own in 95b66bb0). Test applied: nothing a person decided can be changed, hidden or imitated by an agent record. Finding: agent withdrawals stay separate from person decisions, cannot withdraw a card after any person write, and a later person write overrides them; an agent restore names only its own withdrawal; the writer label is a claim, not proof; the recent-peer reader gate limits mixed-version writes. Nothing was run.

Tests a screen should run: tests/unit/work-card-agent-withdraw.test.ts, tests/unit/work-card*.test.ts, tests/unit/WorkCardStore*.test.ts, tests/unit/work-board*.test.ts, tests/unit/WorkBoardService*.test.ts, tests/unit/JournalSyncApplier*.test.ts, tests/integration/work-board*.test.ts, tests/e2e/work-board*.test.ts, tests/unit/awareness*.test.ts, tests/unit/MachinePoolRegistry*.test.ts.
