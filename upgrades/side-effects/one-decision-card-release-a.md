# Side-Effects Review — One Decision Card: the Work Board reads a decision, and bulk PIN approve skips phone-only cards (release A)

## Summary of the change
The third One Decision Card car, stacked on car 2. Two patches from the consolidation-v3 folder ride in this one car: batch1-releaseA-decision-reader (change class capability, ladder not applicable, because it is a reader that nothing writes yet) and bulk-approve-phone-only (change class correction). The bulk fix edits the same line release A adds, so the two land together.

1. **The Work Board reads a `decision` on a card's question (release A).** A `waiting-on` record may carry an optional `decision` (`{ kind, action: { target, params, version }, level, expiresAt }`) beside its question. A new exact-shape validator `vDecision` in `src/core/WorkCardStore.ts` keeps it whole; an unknown key or a bad value inside it rejects the record instead of being dropped, so no two machines can hash the same card differently. A decision with no question beside it also rejects the record.
2. **The fold carries it and the material hash covers it only when present (release A).** `QuestionState.decision` and `CardFold.decision` (the newest standing question, open or answered, that carries one). `materialHashOf` adds `decision` only when set, so every existing card keeps its exact hash, and answering the decision question does not move the hash.
3. **A decision question takes only a shown option, and only before it expires (release A).** `WorkBoardService.tap()`, answer case, refuses `400 not-an-option` and `409 expired` (server clock, at or after `expiresAt`). Questions without a decision are unchanged.
4. **The console PIN cannot settle a decision card (release A).** A new exported `hasOpenDecision` in `src/server/workBoardRoutes.ts`. The single-card PIN tap route refuses such a card with the existing `403 phone-only-card` (withdraw-approval still allowed), and the two bulk PIN approve routes give it a per-card `403 phone-only-card` and no tap. The agent can read the PIN, so this stops the agent recording the owner's decision itself.
5. **Bulk PIN approve skips phone-only cards (correction).** `approveShown` now also checks the existing `deps.phoneOnlyCard` (a custom app's version card), which the single-card route already checked and the bulk routes did not. Both bulk routes add, only when something was skipped, `skipped` (the card ids) and one plain `skippedMessage` line. This closes a gap on main today: the agent could approve a running app's version card in bulk with the PIN.
6. **Nothing writes `decision`.** `setWaitingOn` builds its record from named fields only, so a body `decision`, top level or inside the question, never reaches the fold. No code change was needed; tests prove it.

## Decision-point inventory
- `vDecision` and the `waiting-on` validator: one added accept-or-reject on the optional field.
- `foldCard`: the standing-decision choice (`standingDecision`) that sets or clears `CardFold.decision`.
- `materialHashOf`: one added conditional key.
- `WorkBoardService.tap()`, answer case: two added refusals, inside `if (q.decision)` only.
- `POST /work-board/cards/:id/tap` (PIN): the existing phone-only refusal condition widened by `hasOpenDecision`.
- `approveShown` (both bulk PIN routes): one added per-card refusal on `phoneOnlyCard` or `hasOpenDecision`.
No other decision point is added or changed.

## 1. Over-block
- Items 3 and 4 refuse only on a question that carries a decision, and nothing writes one in this release, so no card is refused today. None of the five harms.
- Item 5: when the custom app source cannot be read, `phoneOnlyCard` fails closed, so a bulk request skips every card it reports; the cards stay for the owner's phone, as on the single-card route. None of the five harms.
- Item 4: the PIN refusal copy says "tap Approve"; on a decision question the owner picks an option. Wording only, dated follow-up (15 Dec).

## 2. Under-block
- The fold does not itself enforce the option and expiry rules; only `tap()` does. A tap written by a machine without this release would still fold as an answer. Every machine runs release A before release B writes, and the PIN refusal covers new machines; fold-level enforcement belongs to release B.
- Item 5: approve-and-widen still begins its message "The cards shown are approved." even when `skipped` is present; the `skippedMessage` beside it says which were not. Rewording that sentence is a dated follow-up (15 Dec).

## 3. Level-of-abstraction fit
Every change sits in the existing Work Board store, service and routes: one optional field on an existing record, one conditional key in the existing hash, two refusals in the existing tap, and one check added at the two places that already refuse the PIN. `hasOpenDecision` is the only new export, beside the existing `phoneOnlyCard` dependency, which is unchanged. No new module, route, store or setting.

## 4. Signal vs authority compliance
Release A adds no authority: it reads a field nothing writes and only narrows who may settle a card that carries it (the owner's phone, not the agent-readable PIN). The bulk fix narrows the bulk PIN routes to the rule the single-card route already applies. Nothing grants an approval that was not granted before.

## 5. Interactions
- Mixed pools: a machine without release A drops `decision`, hashes the card without it and lets its PIN route settle it. That is why release A ships first and release B writes only after every pool machine runs it. Any later key inside `decision` needs its reader shipped first, or older machines will reject the record.
- Adding a decision question to an approved card changes its hash and so voids its approval and evidence. That is the intended binding (spec 1.3) and only matters from release B on.
- The envelope already lists `decision` as a known field for graduation records; its graduation check runs only in the graduation case, so a `waiting-on` record is not misjudged by it.
- The existing bulk route tests assert with `objectContaining`/`arrayContaining`, so the two new response keys do not break them.
- The phone path calls `performOwnerTap` directly, not through the PIN routes, so the new refusals cannot block the owner's phone tap.

## 6. External surfaces
The Work Board PIN tap route and the two bulk PIN approve routes (a new per-card `phone-only-card` result, and `skipped`/`skippedMessage` in the bulk responses); the answer refusals `not-an-option` and `expired` on a decision question, which no card has yet. Two upgrade notes and one side-effects note under `upgrades/`.

## 7. Rollback cost
Revert the one commit. With nothing writing `decision`, a revert loses no data and changes no card's hash. After a revert the bulk PIN routes can again approve a phone-only card. If release B has already written decision records, release B must be rolled back first, and must not be re-enabled until every machine runs this reader again.

## Second-pass review
**Reviewer:** Machine Stewardship (CONCUR at 687c40ba, 8 Dec 22:54, message db3af8d6). A harm-only read found no named real harm: the decision is validated, bound to the question and in the material hash only when present; taps need an unexpired decision and one listed option; single and bulk PIN approval refuse open decision cards; release A writes no decision fields. The aggregate dashboard wording is a dated follow-up (15 Dec), not a harm. Only this section changed after the review.
