# Side-Effects Review — Project Momentum S12b (owner waits, Chief of Staff requests, instruction cards, agent-fixable waits)

**Version / slug:** `project-momentum-s12b-cards`
**Date:** `2026-11-29`
**Author:** `echo (Project Momentum session)`
**Second-pass reviewer:** `independent code-review subagent, no author context, four reads; verdict recorded below`

## Summary of the change

This is the second half of docs/specs/project-momentum-s12-states.md, built on S12a (abfd7ec0). It stays dark behind `projectMomentum.enabled` and the `stateSync.projectMomentumS12` gate.

- **§0 inventory and judge.** `HeldAccessInventory` reads four sources once per pass, with a 10-minute time-to-live:
  - every pool machine's accounts listing (masked);
  - vault reference names;
  - the capability registry;
  - the subscription accounts held.

  With the gate open, the wait-judgment call asks the owner and fix answers in the same call, with the inventory fenced. The server then applies its floors:
  - during the away hold, the answer is couldn't-check and no action is kept;
  - with no inventory, a confirmation is couldn't-check;
  - an agent-fixable answer is rechecked at 5–30 minutes, and the look that is an open episode's recheck sets no timer.

  Provenance (relevant item names, a presence digest, machines and lead ages, completeness or the aged-leads limitation, prompt version) is stored and validated on write and receive. Invalid answers are recorded as `droppedAnswers`.
- **Away machines.** `machine-away` records cover an episode's away, back and reassessed states, and store the last listing's services. Rules:
  - only machines whose last listing held the service hold the card;
  - a never-read machine is measured from the time it joined;
  - exactly one reassessment happens at the end of the hold.
- **§1 facets.** There are now `owner` and `fix-in-progress` facets. Owner-held nodes are never restart targets, and delivered remedies alone never cause a restart.
  - The `owner` facet is applied before the judge when nothing else is uncovered.
  - The Chief of Staff judge omits `waiting-on-user` when a Momentum owner wait exists, and a returned `waiting-on-user` is recorded as `moving` plus `owner`.
  - The legacy answer card closes once.
- **§2a requests.** A `cos-request` is sent through the agent-message route to the conversation bound to the Chief of Staff role, resolved at send time (falling back to the operator-facing conversation). Behaviour:
  - a failed send is retried once per pass, up to 3 times;
  - after 3 passes without acknowledgement, the request falls back to the daily note;
  - acknowledgements are idempotent, through `POST /work/projects/momentum/requests/:id/ack`.
- **§2b cards.** Cards are answer-kind cards on the real Work Board, with the namespace `momentum-owner:<key>:<lineage>`. Rules:
  - one card per project, earliest horizon first;
  - a 24 h reopen per lineage;
  - a card stays open on couldn't-check or a stale digest;
  - a Done tap triggers at most one look, at least 15 minutes apart and at most 3 a day;
  - the project is marked dirty when a wait becomes eligible, and re-derived at boot and on a lease move.
- **§3 fixes.**
  - `resource:<id>` evidence is accepted from a session only under the gate, and the server attaches it from the turn-end capture.
  - The lease holder writes the `resource-registry` record when the configured list changes.
  - Fix episodes key on the lineage (root-idle: key, root and resources).
  - The fix wake is outside the Chief of Staff attempt path and is capped per week.
  - Handoffs are deduped per resource and fix kind, limited to 6 per receiver per day, escalated after 30 minutes without acknowledgement, and retried 3 times.
  - A non-`none` security category becomes a request marked `owner-decision-required: security-trade-off`.
  - Scope downgrades, unresolved and remedy-not-started records, and release wakes (only when a node becomes runnable after all holds, once) are all built.
- **Audiences.** Bearer views show fixed text for the fix kind. The `fixStep` text appears only on the owner's dashboard screen.

## Version gate (review B1)

An S12a build already advertises `stateSync.projectMomentumS12`, but it refuses S12b's shapes:
- `resource` evidence;
- the registry and away records under the agent-wide key;
- the new request causes;
- card ids over 120 characters.

It also drops S12b's new optional fields. So S12b has its own capability, `stateSync.projectMomentumS12b`, advertised only by an S12b build. Every S12b write and behaviour needs both gates, re-read on every write:
- the pass and its records;
- the judge's inventory, floors and provenance;
- attached evidence;
- turn-end resource references and their carry-forward;
- session `resource` evidence;
- the acknowledgement routes;
- the owner facet.

With an S12a peer in the pool, the agent behaves exactly as S12a. The replay case `S12B-MIXED-POOL` and the records gate tests check this.

## Known limit: resource verification (review S4)

No production reader for `resource` evidence is wired yet, so `S12bRuntimeDeps.readResource` is absent. Until one is:
- a `resource` source with no reader writes no failed `source-probe`, so it never builds an unknown streak;
- verifying a fix rests on the judge's look at the wait and on the booking or cancellation records the turn-end capture attaches;
- the awareness text no longer invites sessions to cite `resource` evidence themselves.

## Known limits recorded at the second review

- **A remote wake is checked when it is sent, not when it is received.** Before waking a session on another machine, the sender reads that machine's `projectMomentum.enabled`. If the switch flips between that read and the delivery, the wake still arrives. That is one extra nudge to the session; no record is written on the other machine.
- **A late-joining S12a machine is backfilled with S12b records it refuses.** The S12b gate stops new S12b writes as soon as an S12a machine joins. But records written earlier, while every machine was on S12b, are still replicated to it, and its receive validator refuses them. S12a already has this exposure for its own S12 types (a pre-S12 machine joining late), so S12b adds no new kind of risk. The remedy is the same as for S12a: upgrade the machine, or switch `projectMomentum.enabled` off first.

## Second-review fixes

- **The read route is gated.** With the S12b gate closed, the response has no `fixes` field at all, byte-identical to S12a.
- **`remedy.` node ids are accepted on receive.** Only the session write route refuses them, so a peer's stream never stalls.
- **Stale requests are withdrawn, whatever their state.** A request older than the stale horizon is withdrawn, never turned into a late daily note.
- **A remote wake counts only when it is really delivered.** That means `delivered: true`, or a `delivered` or `read` phase.
- **One clean feature-off sweep is remembered.** The sweep runs again only after Momentum has been back on.

## Review should-fix items

- **S1. Acknowledgements need the receiving session's bind token.** Its conversation must be the one the request or handoff was delivered to (`sentTo`, or the episode's `recipient`). A request never sent is refused, and the acknowledgement stores who gave it.
- **S2. A closed S12b gate means the S12a facet exactly.** `facetFor` returns it with no owner wait, so no owner facet is shown and the legacy card does not close.
- **S3. Rollback cleans up.**
  - With Momentum off, the wait-card sync closes open Momentum cards with the feature-off text, and the pass later records them `feature-off`.
  - A request whose wait lineage has ended is withdrawn.
  - A request never sent for longer than `requestStaleMs` (24 h) is withdrawn rather than sent late.
- **S5. A wake dropped by the receiving gate is not sent.** This covers a running turn or a duplicate; the wake is retried at the next pass.
- **S6. Remote wakes respect the other machine's switch.** A wake for another machine's session goes out only when that machine reports `projectMomentum.enabled`.
- **S7. Every identity-like inventory name is masked.** This covers profiles, subscription emails, and any name carrying an `@`.
- **S8. The 30-minute look stops once a request closes.** A routed wait's look is forced only while its request is open.

## Review nits

- **N1.** The unacknowledged fallback is computed from the replicated `sentAt`.
- **N2.** Resource references are gated, including when a re-assessment carries them forward.
- **N3.** "Waiting on you" is shown only for an eligible card or a routed request. Otherwise the wording is "all steps waiting", which is still never a restart target.

## Off state

- The S12b pass is built only when the runtime gets its edges.
- Every part re-reads `projectMomentum.enabled` and the gate. With the gate closed, the judge prompt and records are the parent's exactly: no S12 option, no inventory, no recheck override. The facet with no owner wait and no remedy is the S12a facet exactly.
- The judge prompt and `JudgeInput` are unchanged without `omitWaitingOnUser`.
- The wait-card behaviour is unchanged without `momentumOwnerWait`.
- The read route carries no `fixes` without the pass.

## Rollback

Turning `projectMomentum.enabled` off stops the pass, so no request, card, wake or handoff is sent. Rolling back the code is a revert, and the records already written are ignored by older readers. One gap: open requests are not actively marked withdrawn when the switch goes off. They simply stop being sent.

## Second-pass review

Reviewer: an independent code-review subagent with no author context. It only read the code.

- **Read 1: CONCERN.** The blocker was B1: S12a already advertised projectMomentumS12. Eight should-fix items were raised (S1 to S8) and three nits (N1 to N3).
  - The fix for B1 is a new capability, projectMomentumS12b, which every S12b shape requires.
  - Each of the eight items and three nits was fixed, with tests.
- **Read 2: CONCERN.** Remaining items:
  - the read route still showed `fixes` while the gate was closed
  - `remedy.` was refused on receive
  - stale requests that had been sent
  - wakes that were received but not delivered
  - the sweep memo
  - the known limits

  All were fixed with tests.
- **Read 3: CONCUR.** This read was on the tree rebased onto 665f49ea (S12a plus the S9 tip, server wiring moved into startProjectMomentumForServer). It found:
  - The integration is correct. The S12b gate is built from the same s12Pool and needs both capabilities pool-wide; it fails closed.
  - Every earlier fix survived the rebase.
  - The off state is unchanged with the switch off and with the gate closed.
  - Nothing was added to main()'s state-sync resolver.
- **Accepted as a known limit.** One optional should-fix remains. sendRequest counts a bare received or queued delivery as delivered, while wakes require delivered. A request that never arrived is still caught by the ack and stale-sent withdrawal, but only after the stale window, not at the next pass.

Concur: second-pass reviewer, 2026-11-29 09:18 PT.

Booked test record: Studio run through with-heavy-turn.sh, 09:14:51 to 09:15:40. tsc clean. Unit 626/626 across 24 files, including no-silent-fallbacks, feature-ladders-coverage and momentumDegradationReporter. Integration 25/25. E2e 9/9.

## Hosted checks correction

The merge-forward changed `MomentumWaitStates.ts` outside the paths named in the original decision audit. This correction documents its existing owner-wait behavior in the module and public docs. It changes no executable logic, settings, or runtime state. The standard commit hook writes a fresh decision audit for the staged source path. Before publication, run the full pull request audit coverage check and the documentation coverage check at the existing floor.
