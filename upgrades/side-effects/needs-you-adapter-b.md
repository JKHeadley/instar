# Side-Effects Review — Needs-you owner source adapters, piece 3 (adapter b: Work Board and Chief of Staff asks)

**Version / slug:** `needs-you-adapter-b`
**Date:** `2026-11-30`
**Author:** `Echo (Design Standards build session, Mac M5)`
**Second-pass reviewer:** `Codex (codex exec, GPT family, read-only sandbox), see the Second-pass review section`

## Summary of the change

Piece 3 of the converged, approved spec `docs/specs/needs-you-owner-source-adapters.md` (§6, with §3's answer kind and typed detail, the appendix sample, and the decision-points row for adapter b). Built on piece 1 (`77af1cf7c`, not pushed). Tier 2. Size: 21 files, about 520 lines of source and 640 lines of tests. Effort: Codex review rounds listed below; one design correction found while writing the awareness entry (the project session could not read the wait episode it must name; fixed before review by serving a public episode id and a GET read).

- `src/core/WorkCardStore.ts`: `waiting-on` records may carry a `writer` of exactly `{via:'session', conversationKey}`, `{via:'project-session', conversationKey}` or `{via:'bearer'}`, and a `waitRef` only beside a project-session writer. Any other shape makes the record invalid. The fold carries both onto the question. Records written before the field have none (legacy).
- `src/core/WorkBoardService.ts`: `setWaitingOn` stamps the writer from the principal, never from the input (a scoped session gets its own binding, kept separately when the route maps a source-bound session onto the card; anything else is the bearer). Only the in-process server writer may pass a project session, a deterministic record key and a fence. The private `write` runs an optional fence inside the emit's build callback, at the journal append; a reason from it appends nothing and refuses 409.
- `src/server/workBoardRoutes.ts`: the record route keeps the session's own binding when it remaps a source-bound session.
- `src/core/ChiefOfStaffWaitCards.ts`: `currentWaitRef` (the Chief of Staff's own current wait episode), `waitEpisodeId` (a 16-hex public id), `askQuestion` (the question action) and `questionState` (its read).
- `src/core/ChiefOfStaffLoop.ts`: `projectQuestion` and `projectQuestionState` (lease holder only, "not the holder" elsewhere); a `leaseEpoch` dep; `projectsSummary` serves `waitEpisode` for a waiting project.
- `src/server/chiefOfStaffQuestionRoute.ts` (new), `src/server/routes.ts`, `src/server/memorySessionGuard.ts`: `POST` and `GET /chief-of-staff/projects/:key/question`, open to a memory-scoped session token (path rule), refused unless the session's binding names that project's conversation.
- `src/commands/server.ts`: the loop's `leaseEpoch` is the Chief of Staff lease coordinator's `currentEpoch()`.
- `src/server/ownerNeedsSources.ts`: adapter (b). `workBoard` is now `adapter`. A card the board's own fold says `needs-approval`, not agent-internal, readable and standing, is admitted as `approval` `card:<cardId>:approve:<materialHash>` (presentation `work-card-approval`). An open question whose principal is the owner's person key, whose writer is a session bound to the card's own conversation, or the project session of the Chief of Staff project this server-owned card covers for the card's current open `answer` episode, with 1 to 12 non-blank, distinct (after trimming) options of at most 500 characters, is admitted as `answer` (presentation `work-card-question`). Typed detail carries the untruncated title, its hash, the question text and `cardRead`. The verifier re-reads the board's in-memory index. Everything else stays legacy; the piece 1 hides are unchanged.
- `src/server/needsRoutes.ts`: schema 2's one-row-per-card pass. A Chief of Staff `cos:waiting:<ck>` row is removed only when its server-owned wait card row was classified and survives in the same list and both carry the same `waitEpisode`.
- `src/core/workBoardViews.ts`, `dashboard/console/work-model.js`, `dashboard/console/needs-model.js`: the wait card read and the two Needs-you rows carry the public `waitEpisode` (data, never rendered).
- `src/data/awareness/chief-of-staff-project-question.md`: tells agents the question action exists and how to retry it.
- `dashboard/console/needs-actions.js`, `needs-strip.js`: the console strip signs no Work Board tap in place, so a card approval or answer row is drawn as a link to that card's own page (the board's tap screen, which shows the whole card and takes the same approve or answer). Only when the row's `cardRead` names the same card. Before this, the strip would have dropped such a row to a count (Codex round 1, blocking 1).
- `src/core/WorkBoardRuntime.ts`: `awaitDurable(seq)`, so the question action acknowledges only after the journal says the record is on disk.

## Decision-point inventory

- Owner-admission provider, `workBoard` source (`createOwnerNeedsSourceProvider`): **modify**. From "hide the proven non-asks, keep the rest" to "also admit two proven asks in place".
- Needs-you composer, schema 2 projection: **modify**. Adds the same-episode suppression of a duplicate Chief of Staff row.
- Work Board `waiting-on` write (`setWaitingOn`, record validator): **modify**. Adds the stamped writer and its shape rule; the server writer gains a fence at the append.
- Chief of Staff question action: **add**. A lease-holder write with an idempotency record, an expected-state check and a lease-epoch fence at the append.
- Memory-session path allowlist: **modify**. Two rules added for the question path; the handler checks the binding.

---

## 1. Over-block

The change hides nothing new. An approval card edited, or a question replaced, between building the row and checking it is still an ask: the verifier throws, which the composer treats as "could not confirm" and keeps the row as today with its link (and names it in the could-not-check count). Only an ask that resolved (approved, answered, withdrawn) is dropped. The only removal is the duplicate Chief of Staff row in schema 2, and only when its own card row is in the same list for the same episode, so the ask is still on the list once.

The question action refuses in several states. Each refusal leaves the owner's list exactly as today (the project's "waiting on you" row and its link), so the action can never take an ask away:
- A project whose session runs on another machine cannot use it (spec §6, accepted: a signed forward is a dated follow-up, Design Standards, target Fri 11 Dec).
- After a park or a breaker trip followed by a new wait, the Chief of Staff's current episode (read with no "after" bound) can name a different starting record than the card's mirror, which reads from the close. The action then refuses `wait-episode-changed` until both agree. Rare. The safe side.
- Options outside the admission schema (13 or more, or longer than 500 characters) are accepted by the action within the store's own limits but are not admitted in place; such a row stays as today.

## 2. Under-block

- An agent that writes many approval cards puts them all on the owner's list in place, exactly as the board's waiting lane already does (spec §6, accepted risk; the answer is the board policy).
- Admission reads the board's live in-memory index at compose time. A tap that lands between the read and the owner's tap is refused cleanly by the tap route's own live check (`409 stale-card` / `question-replaced`), as the spec's appendix says.
- A question from a session bound to the card's SOURCE conversation (a Telegram topic that recorded the request) is a real ask that is not admitted in place. It is stamped with the session's own binding and stays as today. Reported to Design Standards as a design question; the conservative reading (keep as today) is built.

## 3. Level-of-abstraction fit

The writer is stamped in the one service every `waiting-on` write goes through, from the principal the route resolved, so no caller can supply it. Admission reads the board's own folded state (`needs-approval`, `isAgentInternalCard`, `materialHash`, `openQuestion`), the same rules the board's tap screen uses, instead of re-deriving them from the console row. The question action lives in the wait-card writer that already owns the wait card's records and runs under the Chief of Staff loop's lease check. The fence reuses the board's single append path instead of a second writer (the spec's related-work note on #3829).

## 4. Signal vs authority compliance

- [x] No new brittle check holds blocking authority.

Admission is an allowlist over enumerable, stored facts (board status, a stamped writer shape, a stored wait episode, option counts). There is no wording test. A row that fails any fact stays as today; nothing is hidden on judgment. The question action's refusals are structural state checks (lease, epoch, episode, expected question id, idempotency key) on the agent's own write. They gate the agent, never the owner, and the owner's existing path is unchanged by a refusal. Executing an admitted row still goes through the Work Board tap route, which re-checks the material hash or the question live and requires the owner's signed tap.

## 4b. Judgment-point check

The spec's decision-points row for adapter (b) is a judgment-candidate with a floor and a conservative default. This change implements exactly the floor: (i) and (ii) as written, the project session as the arbiter for a Chief of Staff wait, and "as today, never hidden" for everything else. No new heuristic.

## 5. Interactions

- **Piece 1 hides run first.** The composer's agent-work floor and the provider's `ownerAction === false` and confirm-wait-card hides still run before the adapter, so an agent-internal or confirm card can never be admitted. Tested.
- **Admission failures never hide.** Every candidate passes the admission schema's own bounds before it is returned (options capped at 12 and 500 characters, distinctness after trimming), so `admitOwnerNeedsCard` cannot answer `invalid-action` for an adapter (b) row, which the composer would hold. A candidate that the live re-check no longer verifies (`request-unavailable`) is dropped, which is the resolved-since-read case.
- **Schema 1 cache.** The provider reads no request principal, so the shared schema 1 cache seam from piece 1 still holds. In schema 1 an admitted candidate is simply kept (not hidden).
- **Wait-card sync.** The sync never writes `waiting-on`, so it cannot clash with a project question. A close (evidence and claim) is not blocked by an open question; a closed card's question is no longer admitted (`done`). A new episode does not reopen the old question; the old question stays open but bound to the old episode, so it is not admitted, and the project's next question supersedes it.
- **Fence, emitter and durability.** The fence runs inside the emitter's build callback, the last step before the journal accepts the record; returning nothing makes the emitter skip the append (`skipped`), and the service reports the fence's reason, not "store unavailable". The journal then flushes asynchronously, so the action awaits `awaitDurable(seq)` before it answers. If the record is not confirmed on disk, it answers a named, retryable 503 carrying the id; a retry returns that id once the record is there, or writes it if it was lost. A lease lost after the journal accepted the record and before the flush still lets the record land, so the fence is completed in the fold: each project question carries the lease epoch it was written under, and a project question with an older epoch than ANY of that project's questions on the card (open or already answered) never becomes open, whatever the clocks say (it folds as replaced, with the reason "written under an older Chief of Staff lease"). An answer signed against it is refused by the tap route (`question-replaced`). A record from the old holder that lands while no newer question exists is the project's own question on its own open wait, decided under the lease it held, and the owner sees exactly that question. Older machines ignore the epoch and fold by clock, but they also see no writer, so they never admit such a question in place. A replay of a record this process has not yet seen on disk waits for that confirmation too; after a restart the index is rebuilt from disk.
- **Current wait read completely.** The current-wait read uses the Chief of Staff journal's complete read that first writes this machine's queued records to disk (`loadUnionComplete`, the same read the phone project confirm uses), so an owner pause or close this holder accepted a moment ago is seen, merged with the live read; the folds keep the newest record per key. It refuses when no complete read is available: "not closed, not paused" is never inferred from a partial read. Residual: a pause written on ANOTHER machine that has not replicated here yet is unseen by any read on this machine; the question then lands on an episode the pause clears at the holder's next sync, and the card closes as usual. The owner never loses an ask from this.
- **Unconfirmed records are bounded, never forgotten.** At most 1,000 question records may wait for the on-disk confirmation on one machine; past that the action refuses (`too-many-unconfirmed`) instead of forgetting one, which would let it be replayed from memory.
- **Idempotency across machines.** The record key derives from the project, the idempotency key, a hash of the request (text, options, expected episode, expected question) AND the lease epoch. The same request accepted under two epochs is two records, and the fold fences the older; a retry returns the newest epoch's record. A retry on the holder after a restart finds the record and returns its id; the same key with another request is refused while the first is visible. Two holders of a split lease that each accept the same key with different text write two records with two ids, never one id with two texts: the fold shows the newer, marks the older replaced, and an answer signed against the older is refused (Codex round 1, blocking 3).
- **Current wait, not a lagging card.** The action and its read decide from the Chief of Staff's own records read fresh (the same wait-kind rule the writer uses, plus binding closed or paused, parked, breaker tripped) AND the card's mirror; both must name the same open `answer` episode. A verdict that turns the wait into a confirm, clears it, or parks the project refuses at once, before the card syncs (Codex round 1, should-fix 5).

## 6. External surfaces

- **Owner clients:** flag off, nothing changes for anyone. Flag on: `in-place-v2` clients (today, the console strip) may see `work-card-approval` and `work-card-question` rows with typed detail per the frozen appendix, and one fewer duplicate Chief of Staff row. Schema 1 clients see no change from this piece.
- **Agents:** a new route pair for project sessions (awareness entry added). Scoped session tokens reach it through the memory-session path allowlist; the handler checks the binding.
- **Persistent state:** `waiting-on` records gain `writer` and (project questions only) `waitRef`. An older build's validator drops unknown fields and keeps the record, so an older machine folds the question without a writer, which reads as legacy. Never admitted from a lossy copy.
- **Reads:** `GET /work-board/cards/:id` and `GET /chief-of-staff` gain `waitEpisode` (16 hex, a hash of the record ref; the ref itself is not exposed).

## 6b. Operator-surface quality

The visible change is two in-place row kinds whose copy is the fixed presentation copy already reviewed in piece 1 (`OwnerNeedsCardAdmission.ts`). The console strip cannot sign a Work Board tap, so it draws these rows exactly like today's card rows: the fixed title, the reason, and "Open card" to the card's own page, where the board's tap screen takes the approve or answer. No new layout. Rows lead with the ask, show no internal ids, add no destructive action, and the detail is quoted card data. No new pictures: there is no new layout.

## 6c. Delight the user

1. **Clear visual hierarchy:** unchanged strip; the in-place row reads "Approve a card before the agent starts" or "Answer a question about your project".
2. **One obvious next action:** one Approve, or one tap per option.
3. **Calm spacing and type:** unchanged.
4. **No internal ids:** `waitEpisode`, `cardRead` and the request id are data only.
5. **Polish matched across surfaces:** the Mac and iPhone apps get these rows from their own `in-place-v2` builds (Apple app rebuild session), against the frozen appendix sample.

Pictures: the same schema 2 answer in both (an admitted EVO-001 approval row, an admitted project question row, two legacy rows, six hidden), list opened, rendered headless from the console's own `needs-strip.js` and `console.css` at the base commit (Before) and on this branch (After), phone 390x844 and desktop 1280x728. Before, the badge says 4 but only two rows show, with "Some requests cannot be completed on this device": the two card asks are reduced to a count. After, all four show; the two card rows open their cards.

- Before: docs/specs/images/needs-you-adapter-b-strip-before-390.png
- After: docs/specs/images/needs-you-adapter-b-strip-after-390.png
- Before: docs/specs/images/needs-you-adapter-b-strip-before-1280.png
- After: docs/specs/images/needs-you-adapter-b-strip-after-1280.png

## 7. Multi-machine posture

- **Question writer and wait episode:** replicated, through the existing work-card-record journal (the record's own fields).
- **Question action:** lease-holder write. It runs only where the Chief of Staff loop holds the lease (`checksHere`), under the coordinator's lease epoch captured at the check and re-checked inside the append; any other machine answers "not the holder" and never forwards or writes locally. Its read (`GET`) is holder-only too, so a caller never acts on a non-holder's view.
- **Admission:** proxied-on-read through the existing composer on the serving machine, reading that machine's replicated board index (`NEED_SOURCE_POSTURE` unchanged).
- No notices, no generated URLs (`cardRead` is a path the client checks, never follows as an address).

## 8. Rollback cost

The flag off restores today's list for every client. Reverting the code leaves `writer` and `waitRef` on some question records; an older reader drops them, so no migration. A project question already written stays an ordinary open question on its wait card, visible on the board and answerable there as today.

## Conclusion

Implements §6 as converged, with one stated design question (source-bound session questions kept as today) and one stated adjustment (the caller names the episode by its public id, read from a GET the spec did not list, because the project session cannot read the wait card itself). Tests: one new unit file (53 tests) and 36 affected unit files, all passing through the M5 heavy-job wrapper; type check clean. No server-starting suite was run (line rule). Clear to commit locally; no push, no pull request.

## Second-pass review (if required)

**Reviewer:** Codex (codex exec, codex-cli 0.172.0, GPT family, read-only sandbox, stdin closed)

Round 1 (2026-11-30 07:33 PT, on the whole change): **concern**, 4 blocking and 3 should-fix. All accepted:
- Blocking 1: the console strip had no adapter for `answer` or a card `approval`, so it would have reduced EVO-001 and every admitted question to a count. Fixed: such a row opens its card's own page (`drawableStrictRows`, tested).
- Blocking 2: the fence ran before the journal's asynchronous flush, and the action acknowledged before durability. Fixed: the action awaits `awaitDurable(seq)` and answers a named 503 with the id when not confirmed (tested); the residual lease-loss-after-accept window is stated in section 5.
- Blocking 3: in a split lease, the same idempotency key with two texts converged to one id with one of two texts. Fixed: the request's hash is part of the key (tested with two holders replicating into each other).
- Blocking 4: an approval card edited between building and verifying the row was dropped as resolved. Fixed: a changed but still open ask throws and is kept as today (tested at the candidate and through the composer).
- Should-fix 5: the action trusted the card's mirror for the wait kind. Fixed: a fresh current-wait read from the Chief of Staff records (tested: confirm and cleared verdicts before the card syncs, and through the real loop). The note that the finished-card brief-only branch skips the wait-kind backfill is piece 1's recorded deviation (finished cards are not in the waiting lane), unchanged here.
- Should-fix 6: an exact retry after the project closed returned 404 before the replay. Fixed: the replay lookup comes first (tested).
- Should-fix 7: route-level forged writer and older-receiver coverage. Added: the whole path from the real board read through the console model, composer and provider (a forged bearer question is present as today in schema 1 and 2; a bound session's question and an approval are admitted in the appendix shape), and a question stored by an older machine without the new fields is legacy.
Codex judged the two stated deviations (public episode id with a GET read; source-bound session questions kept as today) sound.

Round 2, first attempt (07:39 PT): **tooling failed**. The prompt pointed at the round 1 log, and Codex printed that log's findings back verbatim (identical text and stale line numbers, for example a 404 at a line that no longer exists) without reviewing the current code. Recorded and rerun with a prompt that names the claimed fixes and forbids relying on earlier review text. Log: /tmp/needs-b/codex-review-2.log on the M5.

Round 2 (07:42 PT, rerun): **concern**, 3 blocking and 3 should-fix. Codex confirmed the console link, the request-hashed ids and the edited-approval fallback each have a regression test. All six accepted:
- Blocking 1: a replay could acknowledge a record still only in memory. Fixed: the replay waits for the journal's confirmation of a record this process has not seen on disk (tested: a retry while still unflushed answers 503, then the confirmed retry returns the id).
- Blocking 2: an `answer` wait with a project question that later turned `confirm` would have hidden both the card and the Chief of Staff row. Fixed: the work-board row carries `hasQuestion`, and a confirm wait card with an open question is never hidden (tested at the provider and through the real console row).
- Blocking 3: the lease-loss window relied on clock order. Fixed: the lease epoch on the record and the fold's epoch fence (tested in both arrival orders, including the old holder's clock running an hour ahead).
- Should-fix 4: the current-wait read used the tail. Fixed: the complete read, refusing when incomplete (tested).
- Should-fix 5: the replay-after-close test did not close the binding. Fixed: it closes the binding and replays through the real loop.
- Should-fix 6: the forged-writer case bypassed HTTP. Added: the real record route mounted with a bearer caller (forged `writer`, `waitRef` and `leaseEpoch` are dropped; stamped bearer; not admitted) and a bound session (stamped with its binding; admitted).

Round 3 (07:47 PT): **concern**, 2 blocking and 2 should-fix. Codex confirmed fixes 5 and 6 and that the bearer route discards `writer`, `waitRef` and `leaseEpoch`. All four accepted:
- Blocking 1: the pending-durability map evicted its oldest entry at 1,000, which could then be replayed from memory. Fixed: no eviction; the action refuses past the bound (tested).
- Blocking 2: the epoch fence compared only against an open question, so a late older-epoch question could reopen an ask after the newer one was answered. Fixed: it compares against every question of that project on the card (tested: answer the epoch 8 question, then apply a later-clocked epoch 7 record; nothing reopens).
- Should-fix 3: a disk-only complete read missed an accepted but unflushed pause or close, and the code fell back to the tail without a complete reader. Fixed: complete read merged with the live read, and no complete reader refuses (tested with a close in the live read only). The residual cross-machine case is stated in section 5.
- Should-fix 4: no composer-level test for a confirm wait with an open question. Added: through the real board, console model and composer, the card row stays in schema 1 and 2 and only the Chief of Staff confirm row goes.

Round 4 (07:50 PT): **concern**, 3 blocking and 1 should-fix. Codex confirmed fixes 1 and 4 and found no route that admits a non-owner or a forged writer. All four accepted:
- Blocking 1: the production live read is the journal file, so a pause or close queued but not flushed on this holder was unseen. Fixed: the current-wait read uses the flushing complete read (queued records are written first).
- Blocking 2: the fence checked the lease before the (slow) complete read. Fixed: the lease and epoch are checked last, after every read (the existing takeover test exercises the call inside the append).
- Blocking 3: the same request accepted on two holders across a takeover had one record id, so the store could keep the older epoch's copy and lose the fence. Fixed: the epoch is part of the key (tested: old holder's clock an hour ahead; the newer question stays open; a retry returns the newest record).
- Should-fix 4: added a test with no complete reader at all (refused despite an open wait in the live read) and one where only the complete read holds the close (refused).

Round 5 (07:54 PT): **concur**. Codex verified all four round 4 fixes and found no blocking §6 defect; the remaining remote-close timing case is the documented residual and hides no ask. One should-fix, applied: the GET read answered with an unhandled error when the complete journal read failed; it now answers 503 `could-not-check` (tested).

Tooling: rounds 1, 2 (rerun), 3, 4 and 5 ran to completion (exit 0). The first round 2 attempt is the one tooling-failed run (it echoed the round 1 log instead of reviewing); it is recorded above beside its rerun. Logs: /tmp/needs-b/codex-review-{1..6}.log on the M5 (2 = the failed attempt, 3 = its rerun).

Picture review (Codex with the four images attached, 07:58 PT): it named and reviewed needs-you-adapter-b-strip-before-390.png, needs-you-adapter-b-strip-after-390.png, needs-you-adapter-b-strip-before-1280.png and needs-you-adapter-b-strip-after-1280.png. **Concur**: "After reads better at both widths. All four visible rows match the badge count, the footer accounts for the six hidden items, and there are no internal IDs or raw formatting." Ran to completion (exit 0). Log: /tmp/needs-b/codex-pictures.log on the M5.

**Independent read of the artifact: concur** (round 5).

## Evidence pointers

- Unit: `tests/unit/needs-adapter-b.test.ts`; affected files run through `with-heavy-turn.sh needs-b` in batches of five (memory-session-guard, needs-owner-source-adapters, chief-of-staff-wait-cards, ChiefOfStaffLoop, work-board-wiring, work-board-cards-appear, work-board-my-board, work-card-closeout, internal-work-owner-surfaces, console-chief-of-staff-needs, WorkBoardService, WorkCardStore, agent-work-cards-store, agent-work-cards-runtime, phone-work-cards, console-work-model, needs-read, owner-needs-card-admission, work-projects-read, cos-owner-pause, work-front-doors-graph, console-work-my-board, ProjectAppCustomSource, team-confinement, peer-place-admission, agent-work-cards-gate, WorkBoardRuntime, work-source-cards, internal-work-conversation-lifecycle, work-board-creation-context, maturation-registered-features, documents-readable-pages, team-requests, console-needs-first-screen, chief-of-staff-surfaces-wiring, awareness-entry-registry).

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect: not applicable. No self-triggered controller is added: the question action runs only on a caller's request, writes at most one record per idempotency key, and an exact retry writes nothing.
