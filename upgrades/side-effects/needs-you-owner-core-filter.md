# Side-Effects Review — Needs-you owner source adapters, piece 1 (core filter and in-place-v2 plumbing)

**Version / slug:** `needs-you-owner-core-filter`
**Date:** `2026-11-30`
**Author:** `Echo (Design Standards build session, Mac M5)`
**Second-pass reviewer:** `Codex (codex exec, GPT family), see the Second-pass review section`

## Summary of the change

Piece 1 of the converged, approved spec `docs/specs/needs-you-owner-source-adapters.md` (Tier 2). It is the foundation every source adapter needs, plus the visible Thursday change: with the owner-admission flag on, installed apps see a shorter list with the proven noise removed and every real or unsure ask kept as today.

- `src/server/ownerNeedsSources.ts`: the provider now returns a candidate (admit in place), `undefined` (hidden) or `{ legacy: true }` (kept as today); `null` is retired. A declared disposition table covers all 20 composer sources plus the new `action-approvals` rows, and an unknown source is legacy. Rows are hidden only for proven kinds, read from stored source facts: repos, health and context rows flagged `ownerAction: false`, the Chief of Staff lease rows, Chief of Staff waits and wait cards whose stored `waitKind` is `confirm`, agent-internal work cards, and trust requests whose stored change kind is `one-action`.
- `src/server/needsRoutes.ts`: three compose modes. `legacy` (flag off) is unchanged. `filtered` is the schema 1 noise filter for `in-place-v1` and no-header clients. It is the legacy path, with its grace period and `combineNeeds`, where the provider runs on each fresh source row before rows are linked and combined (`surfacedNeeds` `exclude`). So a merged row is made only of kept rows and never keeps a hidden row's words or link, and a row merged with a kept row stays. Rows from a source that failed this read (the grace copy) are never classified and never used as the basis for hiding another row. `strict` is schema 2, sent only to `in-place-v2` clients with the flag on: legacy rows carry `legacy: true` and `parser: 'legacy-v1'`, attention rows carry `askId`, pending owner-approved actions appear as typed legacy rows, and row ids are unique. The 426 response is retired. Schema 2 cursors are bound to the contract, and the schema 2 page digest covers id, action, legacy, title and options; schema 1 keeps today's digest and cursor payload. In schema 2, a candidate whose source cannot confirm its ask right now (`source-unavailable`, for example a trust disclosure that cannot be opened) or whose owner dependency is unknown is kept as today with its link, and is still counted in `couldNotCheckApprovalCount`. An admitted instructions row carries its reviewed `template`.
- `src/core/OwnerNeedsCardAdmission.ts` (§3): the new presentation keys, the `answer` action kind with `cardId`, a closed instruction-template map, the verifier called for every kind (instructions included), and the typed schema 2 `detail`.
- `src/core/ChiefOfStaffWaitCards.ts`, `src/core/WorkCardStore.ts`, `src/core/workBoardViews.ts`, `dashboard/console/work-model.js`, `dashboard/console/needs-model.js`: `mirror.waitKind` is stored on every sync branch. Existing cards are backfilled once, without moving the fence. The card read serves `waitKind` and the work-board row carries it.
- `dashboard/console/home-model.js`: attention rows carry the lead item's raw id (`askId`).
- `src/core/ChiefOfStaffLoop.ts` (`projectsSummary`) and `dashboard/console/needs-model.js`: the Chief of Staff read carries each waiting project's current `waitKind`, using the same rule (`waitKindOf`) the wait-card writer uses. A Chief of Staff waiting row is hidden only when its current record says `confirm`. A wait card is hidden only when its stored `confirm` AND the Chief of Staff's current record in this same read agree. A card that lags, or a Chief of Staff read that failed, hides nothing.
- `src/core/WorkCardStore.ts` (fold): a card's `mirror` never moves backwards. An edit naming an older Chief of Staff record keeps the newer mirror, so a late backfill from a holder that lagged cannot restore an old fence on any machine.
- `dashboard/console/needs-actions.js`, `needs-strip.js`: the console strip sends `in-place-v2` and draws legacy rows with their links beside in-place rows. The diverted note now says the left-out items are agent work.
- `src/server/routes.ts`: wires the pending owner-approved actions registry into the read.

Not in this piece (spec pieces 2 to 4, by the Chief of Staff's ordering, msg 2377360b): adapters (a), (b) and (c), the Chief of Staff question protocol action, the Work Board `writer` stamp, the replay route, and the ladder metrics fed by the replay.

## Decision-point inventory

- Owner-admission provider (`createOwnerNeedsSourceProvider`): **modify**. It changes from an allowlist that dropped unknown rows (`null`) to three results, with unknown rows defaulting to kept-as-today.
- Needs-you composer projection (`createFullComposer` finish/owner): **modify**. It adds the schema 1 filtered mode and legacy rows in schema 2.
- Client contract negotiation (`handle`): **modify**. The 426 response is removed and `in-place-v2` is negotiated.
- `admitOwnerNeedsCard`: **modify**. It adds the `answer` kind and requires a verifier for every kind.
- Chief of Staff wait-card sync: **modify**. It adds one field to its existing writes and a fenced backfill write.

---

## 1. Over-block

The only "block" is hiding a row. A row is hidden only on a stored, known-negative source fact (an enumerable domain, listed above). Rows the parent gate used to drop without counting (attention, promises, approvals, plans, secrets, documents and others) are now kept as today. The change therefore over-blocks less than the code it replaces.

Remaining over-block cases:
- (Resolved by ruling 2 below.) The first commit hid the merging source by name, per the spec's §2 row. Design Standards ruled that merging stays legacy, so its row is no longer hidden.
- A Chief of Staff `confirm` wait is hidden by the Chief of Staff's ruling (msg 4ef061c4): a "looks done" confirmation is not an approval, credential or physical step. If the owner wanted to see those, they would no longer appear with the flag on. That is the intended behavior, and the flag off restores them.
- A trust `one-action` request is hidden as agent coordination. If an agent asked the owner to approve a single action through the trust route, the owner would not see it in the list with the flag on. Per the spec's source table, one-off trust operations are agent coordination. The `trust-requests` source page still lists it.

## 2. Under-block

- Noise from sources not yet migrated stays (attention, promises, plans and others are legacy), by design: unsure never hides.
- A wait card past the board's soft-open cut is not in the read, so its Chief of Staff row's wait kind is unknown and the row stays.
- In schema 2, a Chief of Staff waiting row and its wait card both appear (as legacy rows). One row per card is adapter (b), piece 3, which carries the wait-episode data needed to merge them safely. This is noise, not loss.
- Installed iPhones add their own health and attention rows from separate status reads (spec §1). That noise remains until their v2 build.

## 3. Level-of-abstraction fit

The hide decision lives in the provider, which reads source facts, and in the composer, which applies it. These are the layers the parent spec (#3866) put the gate in. Wait kind is stored by the one writer that computes it (`ChiefOfStaffWaitCards`) rather than inferred downstream from wording. The schema 1 filter reuses the legacy composer path (its grace and `combineNeeds`) instead of re-implementing it, so today's rows come through byte for byte.

## 4. Signal vs authority compliance

- [x] No — this change has no block/allow surface over actions or messages.

The Needs-you read is a projection. Hiding a row there never approves, refuses or changes the source, and every hidden item remains on its source page. The hide rule is deterministic over an enumerable set of stored facts (`ownerAction === false`, fixed lease keys, a stored `waitKind`, a stored change kind). It is not brittle text matching: there is no title or wording test. Unknown facts default to keeping the row.

## 4b. Judgment-point check

There is no new static heuristic at a competing-signals decision point. The spec's `## Decision points touched` declares the source disposition and the agent-work/noise decision as invariants over enumerable domains, and that is what this code implements.

## 5. Interactions

- **Shadowing:** the composer's existing agent-work floor (`ownerAction === false` for workBoard, repos, context and health) still runs before the provider, so an injected provider cannot admit such a row.
- **Caching:** schema 1 with the flag on now uses the existing shared 10-second owner cache (`ownerFresh`). Whether a row is hidden never depends on the reader, because the provider is called without a request for schema 1. Schema 2 composes per request, as the gated path did before. The seam comment at `ownerFresh` (ruling 4) keeps it that way: a future hidden check that reads the device principal must bypass the shared cache.
- **Canary:** unchanged. It stays off while the flag is on, as today.
- **Wait-card fence:** the backfill writes only when the card's mirror hlc equals the newest Chief of Staff record. It keeps the same ref and hlc, so the fence never moves, and a holder that is behind writes nothing (tested). The backfill skips held, archived and redacted cards. At the durable boundary, the card fold now refuses to move a mirror backwards, so a stale backfill that replicates after a newer edit converges to the newer mirror on every machine (tested). An older build without this fold rule could fold the stale mirror back. Its own sync then sees a newer record and rewrites the card, so it self-heals. Older builds also never read `waitKind`.
- **Double-fire:** the backfill runs once, because after it the mirror's `waitKind` matches and the next sync writes nothing (tested).

## 6. External surfaces

- **Owner clients:** with the flag off (every agent today), nothing changes for any client. With the flag on, a client that sends `in-place-v1` or no header gets schema 1 minus proven noise instead of schema 2 or a 426. This is what installed Mac and iPhone builds decode today. Only `in-place-v2` gets schema 2, and the console strip now sends it.
- **Persistent state:** Work Board records gain an additive `mirror.waitKind`. Older readers' validator drops the unknown field and keeps the record (`WorkCardStore` validator).
- **`GET /work-board` card JSON:** gains `waitKind` on open server-owned wait cards (additive).
- **Operator surface:** the console strip shows legacy rows with their existing links. Every row stays phone-completable through the link it had today.

## 6b. Operator-surface quality

1. **Leads with the primary action?** Yes. Rows lead with the ask's title, and in-place rows keep their action inline.
2. **Zero raw internals as primary content?** Yes. Legacy rows show today's title and reason. `askId`, `parser` and `legacy` are data only, never rendered.
3. **Destructive actions de-emphasized?** No destructive action is added.
4. **Plain language + phone width?** Yes. The diverted note now reads "N items were left out because they are the agent's own work, not requests for you." Verified at 390 wide.

## 6c. Delight the user

Before (the old console with the flag on), a strict answer drew only the one in-place row under a "4" badge. It added "6 items were left out because they had no verified owner action" and "Some requests cannot be completed on this device", so the real asks were invisible. After, the same answer shows every kept ask grouped as today, with its own "Open details" link beside the in-place row, and one plain sentence about the hidden agent work.

1. **Clear visual hierarchy:** the "Needs you" heading and count lead, and groups are labeled by kind.
2. **One obvious next action:** each row has one link or one in-place action.
3. **Calm spacing and type:** the existing strip styles are unchanged.
4. **No internal ids:** none rendered.
5. **Polish matched across surfaces:** this change touches the dashboard strip only. The Mac and iPhone apps keep schema 1 until their own `in-place-v2` builds (Apple app rebuild session), which follow the frozen appendix contract.

Pictures: the same fixture in both (a schema 2 answer: one in-place instructions row, three legacy rows, six hidden), list opened. Phone at 390x844 and desktop at 1280x728, rendered headless from the console's own `needs-strip.js` and `console.css`, with the strip at its real content width (max 1120px).

- Before: docs/specs/images/needs-you-v2-strip-before-390.png
- After: docs/specs/images/needs-you-v2-strip-after-390.png
- Before: docs/specs/images/needs-you-v2-strip-before-1280.png
- After: docs/specs/images/needs-you-v2-strip-after-1280.png

## 7. Multi-machine posture

**Proxied-on-read**, unchanged. The composer reads each source through the posture already declared in `NEED_SOURCE_POSTURE`, on the machine serving the read. The new `mirror.waitKind` is **replicated** through the existing work-card-record journal. The backfill is written only by the Chief of Staff wait-card sync, which runs on the lease holder under the existing mirror fence. Pending owner-approved actions are **machine-local by design**: the in-memory SEC-018 registry lives on the machine that will apply the action, as today. The change emits no notices and generates no URLs. There is no new status surface.

## 8. Rollback cost

The flag off restores today's list for every client, with no restart needed beyond the flag's own `restartNeeded`. Reverting the code leaves `mirror.waitKind` on some cards, which older readers drop as an unknown field, so no migration is needed. The console strip sending `in-place-v2` to an older server gets schema 1 (that server ignores the unknown header value unless its flag is on, when it would answer 426). Agents run with the flag off, so there is no user-visible regression during a rollback.

## Conclusion

The change implements piece 1 exactly as the converged spec's §1 to §3 and appendix lay it out, with clean seams for pieces 2 to 4: the adapters return candidates through the same provider, `answer` and the typed `detail` are already validated, and the provider receives this read's rows. Tests: one new file, five changed unit files and fourteen dependent unit files, all passing. Two e2e files were updated to the retired-426 contract and await a test-line run, because they start a server. The change is clear to commit locally. Pushing waits on the Chief of Staff's line rule (#4168 merged).

## Design Standards rulings applied after the first commit (2026-11-30)

Design Standards answered the two design questions this review raised, and gave two more instructions. Each is its own commit with a test.

1. **A judgment-only project's wait is `answer`.** `waitKindOf` returns `confirm` only when the project has at least one automatic done item, every automatic item passes, and a judgment item is left. A project whose done list has only judgment items has no automatic evidence of being finished, so its wait may be a real question, and it is never hidden. Reason: the Chief of Staff's rule that hiding a real ask is worse than noise. A wait card that stored `confirm` under the earlier rule is still kept, because a card hides only when the Chief of Staff's current record also says `confirm`, and that record now says `answer`. No such card exists outside this unpushed branch.

2. **The merging source stays legacy (kept as today), not hidden. This is a correction to the design's §2 row**, which said "merging: hidden (agent work)". Reason: agent-only stops are already dropped by `agentOwnedStop` in the composer before the provider runs, so a merging row that reaches the list is an operator-class, mixed or unclassified stop, and its re-arm waits on the owner's PIN. That is a real ask. Test: a composed read keeps the operator-stop row with its link for schema 1 and schema 2, and an agent-only stop never reaches the list.

   **Stated deviations from the approved design, with reasons** (recorded at Design Standards' instruction):
   - **§6 backfill, narrowed on finished cards.** §6 says the wait kind is recorded "on every sync branch including brief-only edits". This build does not write the kind on the brief-only branch for a finished card. Reason: that branch runs against a card whose mirror names an older Chief of Staff record than the kind computed now, so writing the kind there would pair a kind with the wrong revision (Codex round 2, should-fix 4). A finished card is not in the owner's waiting lane, so it has no Needs-you row to decide. Open cards are still backfilled once, at the same revision, without moving the fence. A new wait episode reopens the card and writes the kind with its own record.
   - **Schema 2 one-row-per-card suppression, removed from this piece; it moves to adapter (b).** §6 ("One row per card") suppresses a Chief of Staff waiting row once its wait card's row survives. This piece does not suppress it. Reason: matching wait kinds cannot tell two `answer` episodes apart, so a card that lags a new episode could suppress the new ask's link (Codex round 3, blocking 1). Adapter (b), piece 3, has the wait-episode data (`waitRef`) to merge them safely. Until then both rows stay as today, which is noise, never a lost link (tested).

3. **Ladder metric `negotiated-owner-read`.** Each in-place-v2 owner page that the gate delivers as a schema 2 body (a GET answered 200) appends one row to the feature-evidence log (`logs/feature-evidence.jsonl`, featureId `needsYou.ownerAdmission`, kind `fired`, reason `negotiated-owner-read`), exactly the `where` the ladder's metric in `src/data/feature-ladders.json` counts. The row is written when the response finishes. A HEAD, a conditional GET answered 304, a refused cursor and a reader that went away before the body was sent delivered no list, so they record nothing (Codex findings, delta rounds 1 and 2, tested). The row's context carries only the caller kind, schema version, page start, the list's total row count, the hidden count and completeness: no row ids, request ids or titles. Schema 1, gate-off and team reads record nothing (tested with a team member's phone against the gated handler). Each served page is one row; with the console strip polling, that is a few thousand small rows a day on an agent with the flag on, inside the log's rotation cap (10 MB active, 8 segments). The append is best effort: it never throws and never changes the answer, and a failed append drops that sample. `owner-ask-preservation` and `owner-ask-lost` will be recorded by the replay route (piece 4), the only code that can know whether a real ask was lost.
4. **The schema 1 cache seam is documented.** A comment at `ownerFresh` states that the shared schema 1 cache may hold only hidden verdicts that do not depend on the principal, and that any hidden check reading the device principal must bypass it and compose per request, as the in-place-v2 path does. A test proves schema 1 composes once for every owner reader without showing the provider a request, and schema 2 composes per request with it.

**Not changed, by decision: the Chief of Staff's daily note.** `ChiefOfStaffLoop.derivedNeeds` still offers its "confirm done" item for a waiting project whose automatic items pass, including a judgment-only project. Ruling 1 is about whether a Needs-you row may be hidden; the note hides nothing, and for a judgment-only project the owner's confirmation is the only way the project can finish, so removing that offer would take an action away. The list row and newly written wait-card kinds now say `answer` while the note offers to confirm. (A card that already stored `confirm` at the current revision keeps it, because the backfill fills only a missing kind; it still shows, because a card hides only when the Chief of Staff's current record also says `confirm`.) This is reported to Design Standards as a question rather than changed here (Codex, delta round 1).

## Second-pass review (if required)

**Reviewer:** Codex (codex exec, codex-cli 0.172.0, GPT family, read-only sandbox)

Round 1 (2026-11-30 06:39 PT): **concern**, with 3 blocking and 4 should-fix findings. All seven were accepted and fixed in this change:
- Blocking 1: a stale `confirm` mirror could hide a current answer wait, and grace rows could serve as the basis. Fixed with the Chief of Staff's current `waitKind` plus agreement with the card, and only fresh rows are classified.
- Blocking 2: a schema 2 trust ask whose disclosure check threw was dropped. It is now kept as today and counted.
- Blocking 3: a late backfill could restore an older fence. The fold's mirror is now monotonic.
- Should-fix 4: a mixed repeat group used the hidden row's link. Rows are now classified before combining.
- Should-fix 5: duplicate Chief of Staff and card rows in schema 2. Now one row per card.
- Should-fix 6: schema 1 paging digest changed. Schema 1 keeps its digest.
- Should-fix 7: `template` was missing on instructions rows. It is now carried.
Each fix has a regression test.

Round 2 (06:46 PT): **concern**, with 2 blocking, 4 should-fix and 1 nit.
- Blocking 2: the schema 2 dedupe dropped the Chief of Staff link behind a lagging card. Fixed: a card stands in only when its kind equals the current kind.
- Should-fix 3: rows from a source that went off could serve as a basis for hiding. Fixed: only rows built on this read (`rowsAt === t`) count.
- Should-fix 4: a same-revision copy could erase or change the kind. Fixed: the fold keeps a set kind for the same record. The brief-only branch on a finished card no longer writes a kind against an older revision.
- Should-fix 5: same-key rows. Fixed: exclusion is per row (`source#index`).
- Should-fix 6: a provider exception was silent. Fixed: the row is kept and its source named as not checked.
- Nit 7: added a test proving the digest covers an answer row's options.
- Blocking 1 is a design question about the approved spec's rule (`confirm` for a judgment-only project's wait). It was reported to Design Standards at 06:48 PT. The approved rule is kept until they rule. Design Standards then ruled such a wait `answer` (ruling 1 above).

Round 3 (06:49 PT): **concern**, with 1 blocking and 3 should-fix.
- Blocking 1: matching wait kinds cannot tell two answer episodes apart, so a lagging card could still suppress the new ask's link. Resolved by removing the schema 2 one-row-per-card suppression from piece 1. It is adapter (b)'s rule (§6), and adapter (b) has the episode data. Until then both rows stay as today: noise, never a lost link (tested).
- Should-fix 2: the backfill now fills only an unset kind, so a stored differing kind causes no repeated writes (tested).
- Should-fix 3: "built on this read" now comes from `surfacedNeeds` itself (`built`), not from a timestamp (tested at a fixed clock).
- Should-fix 4: the production-provider e2e now asserts that each unconfirmable trust ask keeps its legacy row and link.

Round 4 (06:52 PT): **concern**, with 2 blocking and 1 should-fix.
- Blocking 2: the owner-approved `actionKey` was truncated to 200 characters, so the phone's challenge would miss it. Fixed: the exact registered pair is kept (validated to the route's own 512 limit) and the id is the exact pair (tested with a 300-character key).
- Should-fix 3: a same-revision backfill could undo a clear. Fixed: same-revision mirrors merge field by field, so a clear is never undone and a set kind is never changed (tested).
- Blocking 1: the merging source's remaining row is an operator-class stop. This is a design question against the brief's explicit "merging hidden" ruling. It was reported to Design Standards at 06:54 PT with a recommendation to keep merging as legacy; the brief's rule is built until they rule. Design Standards then ruled merging legacy (ruling 2 above).

Round 5 (06:55 PT): **concur**, with 2 should-fix items, both applied:
- A cleared mirror now keeps its own episode fields (`waitRef`, `waitSince`, `note`) against a same-revision open copy, in either order (tested in both orders).
- The action-approval test now uses the registered `thread-delete` purpose and a 512-character key.

Delta review of the Design Standards rulings (commits since fcb4cb58f), Codex (codex exec, codex-cli 0.172.0, GPT family, read-only sandbox):
- Delta round 1 (07:10 PT): **concern**, 1 blocking, 3 should-fix, 1 nit. Blocking: a HEAD or a 304 reached the evidence call; fixed (GET answered 200 only, tested). Should-fix: team-device, continuation and refused-cursor tests, added; artifact wording on the count, best effort and future tense, fixed; the Chief of Staff daily note's confirm-done offer, not changed by decision (recorded above and raised with Design Standards). Nit: the merging link is now asserted in both schemas.
- Delta round 2 (07:14 PT): **concur**, 1 should-fix and 2 nits, all applied: the row is written on the response's finish, so a reader that disconnects mid-compose is not counted (tested, and the test fails against the earlier code); this wording about existing cards; temporary test directories are removed.
Tooling: both delta rounds ran to completion (exit 0); no tooling-failed run. Logs: /tmp/nc2/codex-review-{1,2}.log on the M5.

**Independent read of the artifact: concur** (round 5). The two design questions it raised (merging hidden by name, and `confirm` for judgment-only projects) were since ruled by Design Standards and applied (rulings 1 and 2 above).

Picture review (Codex with the four images attached, 07:03 PT): it named and reviewed needs-you-v2-strip-before-390.png, needs-you-v2-strip-after-390.png, needs-you-v2-strip-before-1280.png and needs-you-v2-strip-after-1280.png. **Concur**: "The After reads better at both widths", with no ids or raw formatting shown. The first picture run's 1280 pair came from a harness that squeezed the strip into a narrow column, so the pictures were retaken at the real width and the review rerun (concern on the squeezed pictures, concur on the real ones). The reviewer's should-fix is a visible scroll cue for the expanded list's fixed-height region. That region is the strip's existing styling (`.needs-groups`, max-height), so the cue is recorded for Design Standards as a separate improvement and not changed here.

Tooling: one picture run failed on tooling before reviewing anything (the image flag swallowed the prompt: "No prompt provided via stdin"); it was rerun with `--` (log codex-pictures.log, then codex-pictures-2.log). Otherwise, every round ran to completion (`exit 0`). No tooling-failed run needed a rerun. Logs: /tmp/needs-core/codex-review-{1..5}.log on the M5.

## Evidence pointers

- Unit runs (all through the M5 heavy-job wrapper): `tests/unit/needs-owner-source-adapters.test.ts`, `needs-read`, `owner-needs-card-admission`, `chief-of-staff-wait-cards`, `console-needs-pages`, `console-dom`, plus the dependents listed in the summary.

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect: not applicable. No self-triggered controller is added. The wait-card backfill is one more write inside the existing Chief of Staff sync tick, bounded to once per card by the equality check.
