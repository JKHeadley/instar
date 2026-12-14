# Convergence Report — Helpers are placed on another machine by a signed command, not a shared token

## Cross-model review: degraded-all-rounds (NO outside-model opinion was received)

The codex reviewer (codex-cli, gpt-6.2-astra) was present and was run on the round-1 body and again on the round-2 body with a seven-minute limit. Both runs ended `degraded: timeout` with no findings. Gemini is not signed in on this machine. This spec therefore converged on the constitution gate and one independent Claude reviewer only, with the same outside assurance as a spec that had no external reviewer at all.

related-work-review-sha256: d01993fd1a6788c7e495f9aab4faeb427563d1a54947a276b8a8d37ef71d663a

## ELI10 Overview

An agent that runs on several machines can start a background helper on whichever machine has room. Until now that hand-off carried the sending machine's own API token. Each machine keeps its own token, on purpose, so a machine with a different token refused every helper and was then dropped from every placement choice. On 12 December the Mini answered signed reads fine and refused every placed helper, so helpers piled up on the Studio.

This change adds one signed machine-to-machine command for the hand-off. The receiver knows who is asking from the signature, writes the request down before acting, runs its own ordinary session checks, and answers started, refused or unconfirmed. A repeated request gets the answer already on record, so a lost reply never starts a second helper. No token is copied anywhere and there is no fallback to the token path.

The main trade-off is reach against containment. With the switch on, any of the agent's own registered machines can start a helper on another on its mesh identity alone. That is what lets a pool share work without sharing tokens, and it also widens what a taken-over pool machine could do. The change ships switched off everywhere, and the spec states this trade-off and puts the turn-on question to the identity reviewer.

## Original vs Converged

The first draft retried three times over 51 seconds, treated every refusal-shaped answer as definite, kept unsettled request rows for ever, and gave the receiver's own admission 60 seconds. Review showed each of those could produce the exact harm the design exists to prevent, a second copy of a helper: the server cuts every request off at 30 seconds while the spawn keeps running, so a slow start would have been recorded as a refusal and the sender would have started the helper locally too.

The converged design fits both sides inside the 30-second request timeout (two tries of 12 seconds; admission bounded at 25 seconds), treats anything that is not a typed rejection from the dispatcher as "unknown", treats a timeout answer from its own admission as "unknown", and never reports "started" or "refused" for a same-name session it cannot tie to the request. Request rows are written to disk before memory changes, unsettled rows age out after a day, and one sender can begin only six new admissions a minute. The switch now has a written default (off, for development agents too), and the ladder entry counts signed hand-offs apart from token hand-offs. The spec also gained a plain statement of the security trade-off, an accepted-limits section, and a maturation plan.

## Iteration Summary

| Iteration | Reviewers who flagged | Design findings | Left behind | Spec changes |
|-----------|-----------------------|-----------------|-------------|--------------|
| 1 | constitution gate (10 flags), codex (degraded: timeout) | 4 | 6 | refusal after an unanswered try is unconfirmed; settled rows kept an hour; growing retry gap; rollout worded by role; sized limits named as sized; turn-on question raised |
| 2 | independent six-lens reviewer over spec and code (claude-fable-5-2 subagent), codex rerun | 12 code, 9 spec | 5 | timings fit the 30 s request timeout; typed-rejection rule; 408 and unattributable session are unconfirmed; write-before-memory; unsettled rows age out; per-origin limit; bounded reconcile window; default-off config key and exclusion row; ladder entry repaired; maturation plan; trade-off stated; forged-refusal case stated |

Standards-Conformance Gate: ran (10 flags) in round 1 on the whole spec (108 standards checked, fit checked). Round 2: not re-run; the round-2 edits answer round-1 flags and the independent reviewer's findings, and the route is on the Studio server, which is kept free of extra load during its verification runs.

Per-round internal reviewer model: claude-fable-5-2 (one subagent of the builder session, read-only, covering the security, scale, adversarial, integration, decision-completeness and lessons lenses in one pass). This is one independent reviewer, not six parallel ones: the owner's standing rule is one review round by one non-author, with only a named real harm holding work.

## Proportion

Tier 2. One new mesh verb, one new module of about 450 lines, seam changes in two selectors and two routes, wiring, three test files. Two rounds. The second round changed real behaviour in eight places, which is in line with a change whose whole risk is a duplicate session.

## Experience fit

Source: the stewardship brief of 12 December and the Identity review at 02:26 PT. The person's outcome is that a machine with room takes helpers without any token being shared and without a second copy ever starting. Ordinary journey with the switch on: a caller asks for a placed helper, gets "started" with a session id from the other machine, or a refusal code from that machine's own checks, or "unconfirmed" with the existing single attention item. Contrasting cases checked: a peer that has not updated (stays local, named `no-signed-placement`), a lost reply (same request asked again, one helper), a receiver crash on either side of the session start. No new approval, notice or operator step is added to the ordinary journey. Evidence limit: nothing has run; the journey is read from code and fixtures, and the first live placement is step 3 of the rollout.

## Left behind

- **Whether turning the switch on needs the owner's explicit yes, and whether accepting should have its own switch.** Put to the identity reviewer with the fixture results. Merging grants nothing: the verb is refused everywhere until a machine's switch is set.
- **The posture key for the receiver's ledger.** The spec uses `hardware-bound-resource` (the rows describe sessions in this machine's own process table), following the same use in `unified-self-action-backpressure.md`. The independent reviewer read the key as meant for devices and thought `operator-ratified-exception` more exact. Kept as is, and named here so the identity reviewer can overrule it.
- **Unsigned mesh answers (SEC-114).** A forged refusal on the path could cause a local start beside a remote one. True of the token path before this change; not made worse; not fixed here.
- **Reconciliation by name and a ten-minute window.** A same-name session started by someone else on the receiver inside that window would be reported as this request's helper, marked `reconciled`. The sender holds the name read-only for the hand-off and the spawn route refuses a second live session of one name.
- **A very long session list on the receiver** makes the signed reconciliation read count as failed (the 512 KB limit). Unconfirmed stays unconfirmed until the attention item is handled. Recorded on the first rung.
- **Sized constants** (500 rows, six admissions a minute per origin, one hour, one day, ten minutes): each has its reason in the spec; none is measured yet.

## Full Findings Catalog

Round 1, constitution gate (signal only): sized limits without measured evidence (500 rows, three attempts); the one re-admission cap; reconcile by name; unsigned "started"; an unreadable advert excluded; rollout named a machine instead of a role; a security trade-off without an owner decision; related work recalled by keyword only. Answers: sized limits named as sized with their reasons; the cap kept (each further try is a chance of a duplicate); the reconcile window bounded and the residual stated; advert exclusion kept (errs toward local); rollout reworded; trade-off stated and routed; a by-meaning search added to the evidence.

Round 2, independent reviewer, code:
1. Ladder entry text over the registry's length limits (driver 150 of 80, plan 441 of 400): the whole registry would fail to parse. Fixed.
2. Ladder flag without `on`: a development agent would read the feature as live while the code has it off, and token hand-offs would satisfy its metric. Fixed (`on: true`; `transport` on log rows and in the metric).
3. The `dark:` change-class route needs the key in the measured switched-off set. Fixed: default `enabled: false` in the config defaults and an action-bearing row in `DARK_GATE_EXCLUSIONS`. The declared key is `multiMachine.placement.signedPlacement`.
4. No maturation plan section. Added.
5. A slow admission was recorded as a refusal (30 s request timeout against a 60 s loopback), leading to a second copy. Fixed: 25 s, and a 408 is unknown.
6. The sender outlasted its own route's timeout (51 s), and read untyped failures as refusals. Fixed: 26 s; only a typed rejection is definite.
7. A re-admission meeting `session-exists` always reported "started". Fixed: started only if a session began inside the row's window; otherwise unconfirmed (the reviewer proposed "refused"; unconfirmed was chosen because a refusal lets the sender start a copy if the session is in fact the helper).
8. Unsettled rows never aged; the table could fill for good. Fixed: droppable after a day.
9. Memory changed before the disk write. Fixed, with `ledger-write-failed` as a definite refusal before admission and an unchanged answer after it.
10. The authorization comment claimed the fence blocks a below-build sender. Corrected; the spec says the same.
11. All loopback admissions shared one rate-limit bucket. Fixed: six new admissions a minute per origin in the receiver.
12. Reconcile had no upper time bound. Fixed: ten minutes.
Also: the e2e test now ends the session it may start; a no-op ternary removed. The reviewer traced every test expectation against the code and found none that contradicts it, and confirmed the switch-off paths are unchanged.

Round 2, independent reviewer, spec: security trade-off unnamed (stated); forged refusal not covered (stated); prompts travel to the mesh address (stated); truncated session list (accepted limit); posture key (left behind); three-attempts evidence measured against the wrong limit (rewritten); "any registered peer" evidence proves membership only (row amended); 500-row evidence ignored unsettled rows (rewritten); the `X-Instar-Placed` header skips the receiver's name lock (stated).

Second pass by the same reviewer after the fixes: ten of twelve confirmed fixed; it found the one-line config default would be attributed to the wrong key by the dark-gate lint and would break that lint's golden-path test, and that the timing claim left out the reconciliation reads on the automatic path. Both were then corrected (five-line default, golden map shifted by +8 with the new row, timing stated in the side-effects review); those last corrections were not re-read by the reviewer.

Not checked by anyone yet: nothing was compiled or run. The reviewer did not check the fixture arithmetic for the selectors' load readings, whether a bare `AgentServer` mounts the dispatcher option used by the e2e test, the awareness size budget, or the silent-fallback and fixed-wait ratchet counts. These go to the Mini screen.

## Round 3 — the revised authorization (Identity follow-up, 2026-12-12 05:14 PT)

Scope: current-base tree 0325ff52 plus the correction that keeps the helper name and load reservation on an unsigned or ambiguous refusal and reconciles the same request id until an authenticated terminal outcome. Identity concurred with receiver-local ledger scope (no change there).

Design: the receiver signs each terminal answer with its mesh key; the receipt binds origin, recipient, request id, the normalized-payload hash, status, code or session id, and whether the ledger records it. The origin recomputes every bound field and verifies against the recipient's registered key. Only an authenticated refusal releases the name and reservation. A pre-ledger refusal is final only if no earlier unanswered copy of the request could still arrive. Unsigned answers hold the name; the same request id is re-asked in the request and by the pool tick through the ten-minute window; the window ends `unknown`, never `not-observed`.

Alternatives weighed: (a) a new read-only outcome-query verb: rejected for now, it needs a new RBAC case, fence class and a "no row" proof whose meaning breaks when settled rows are pruned after an hour; (b) storing the prompt with the held entry so re-asks survive a restart: rejected, it makes the placement store a secret-bearing file; (c) treating a signed session-list absence as terminal: rejected, that answer is itself unsigned.

Cross-model review: not run this round (no outside reviewer was run from the Studio; Studio limits). Standards-Conformance Gate: not re-run (Studio server kept free of extra load).

### Review round (one non-author: an independent read-only reviewer subagent of the builder, claude-opus-5-5, 2026-12-12 05:37-05:40 PT)

Each point and how it is met:

1. **High — a signed start from the tick's re-ask was overwritten to `gone` in the same tick.** The tick went on to read the peer's session list; a list lagging the spawn read `not-running`, and with `lastSeenAt` just set the entry became `gone`, freeing the name. Fixed: when the same-id answer settles the entry, the tick returns before the list read (`agentSessionPlacement.ts`, tickOne). Also fixed, as the reviewer suggested: an entry whose start no receipt proved (`awaitingAuthenticatedOutcome`) is never moved from `live` to `gone` by an unsigned list read (recordRead). Fixtures: the forged-refusal retry fixture (its expectation was the contradiction the reviewer found) and a new "unsigned start from the re-ask, empty session list never frees it".
2. **Medium — a pre-ledger refusal could be taken as final while the first copy was still being admitted.** An answered `unconfirmed` attempt did not set `mayHaveArrived`, and a policy flip refuses before the row lookup, so attempt 2 could return a signed `ledger: false` refusal while the row was `admitting`. Fixed both ways: the sender sets `mayHaveArrived` on an answered `unconfirmed`; the receiver signs no refusal while the request is in flight or while its row records anything but `refused`. Fixtures: "policy flipped off while admitting is not signed" and "after an answered unconfirmed attempt a pre-ledger refusal is not final".
3. **Low — reservations expire on their own; started answers carry unsigned `id`.** The reservation expiry is an accepted limit (load accounting only, stated in the spec). The session id is now checked: a start is authenticated only when the answer's session id equals the one the receipt signed. Fixture: "a signed start is authenticated only for the session id the receipt signed".

Reviewer's checked-and-sound list: receipt binding (all bound fields computed by the origin, registered key, status match, fixed order, replay of a request's own receipt only repeats its true outcome, old `ledger: false` receipts cut off by `afterUnanswered` on every reconcile); the tick lifecycle and window end apart from point 1; TypeScript narrowing in the new code; bearer path and switches-off unchanged; every new test expectation traced against the code apart from point 1. The fixes after the review were not re-read by the reviewer.

Not checked by anyone: nothing compiled or run (Studio rules); tsc and the fixtures go to the Mini screen.

## Round 4: no unverified terminal success (Identity, 2026-12-12 05:44 PT)

Scope: screen-only tree 0ee9b28b (Turns run 726) plus the correction Identity named. On both the initial and the same-request-id answer paths, an apparent start without a valid receipt and an unsigned session-exists must be pending, never terminal. Wrong and absent receipt fixtures are required for both outcomes, along with proof that a restart preserves unresolved ownership.

Design: only an outcome whose receipt verifies for this request is terminal. An unproven start or session-exists keeps the name and reservation and does not record the unproven session id or tmux name. It answers 202 (heavy-work route: 504 after one same-id re-ask). A signed session-exists with a valid receipt is an authenticated refusal of this request. A session list is never a receipt: a held entry seen running keeps its state (`pending`, or `unknown` after the window), and a later request for the name answers 202, never "session exists". After a restart, reconciliation is read-only (spec section 5).

Alternatives weighed: (a) trusting a signed session-list hit as the start. Rejected because it names a session, not a request, and the session can be someone else's. (b) Rebuilding the re-ask after a restart from the store. Rejected because the prompt is not stored, the receiver matches by full-payload hash, and storing the prompt was rejected in Round 3. (c) Keeping `409 exists-on-peer` for a signed session-exists. Rejected because a valid receipt proves this request started nothing, so it is a refusal.

Cross-model review and the Standards-Conformance Gate were not run this round (Studio limits).

### Review round (one non-author: an independent read-only reviewer subagent of the builder, claude-opus-5-5, 2026-12-12 06:30-06:33 PT)

1. **Medium: after the window, an unproven entry could become `live`.** The `unknown` recheck passed a running list read to `recordRead`, which kept the state only while `pending`. Answers stayed 202, but the stored state said started without a receipt. Fixed: a held entry seen running keeps its state whatever it is (`recordRead`). Fixture: a step added to the restart test, where a running list after the window keeps the entry `unknown`.
2. **Low: re-asks stop at the window end.** This is the existing Round 3 design and is unchanged. The name stays held and one attention item is raised. Stated as an accepted limit.
3. **Low: reservations are in memory and are gone after a restart.** Nothing is released or started because of this. Stated in the code comment and in the side-effects.
4. **Low: unused destructured names in a fixture helper.** Fixed: the helper deletes the receipt fields from a copy instead.

The reviewer checked these and found them sound: the initial and same-id paths, the heavy-work route, the bearer path unchanged, the TypeScript narrowing, and every new and edited test traced by hand. The fix after the review was not re-read by the reviewer.

Not checked by anyone: nothing was compiled or run (Studio rules). tsc and the fixtures go to the Mini screen.

## Round 5: the unresolved marker is durable before the send (Identity, 2026-12-12 06:35 PT)

Scope: verified current-base merge tree 859972f2 on main 96fbc182 (v4 held for landing; Turns skipped its screen). Identity asked for the durable signed unresolved marker to be persisted before forwarding, a fixture for an origin restart with the send still in flight, and a negative list read after the reconciliation window; the name must stay held, and the in-memory reservation is not a restart guarantee.

Gap closed: in v4 the store wrote a plain `pending` entry before the send and set `awaitingAuthenticatedOutcome` only after the reply. A crash in between left an entry that a running list read could make `live`, and that negative reads ended `not-observed` at the window, releasing the name 24 h later without any receipt.

Design: `AgentSessionPlacementStore.setPending` takes the marker and writes it in the same atomic save as the `pending` entry; `placeLive` passes it for the signed transport only. An authenticated start clears it (initial reply; the same-id path already did). Authenticated refusal and no-address remove the entry as before. Bearer path byte-identical.

Alternatives weighed: (a) a separate in-flight journal file. Rejected: a second write and a second recovery path for the same fact the entry already carries. (b) Treating a pre-send crash (nothing left the machine) as free. Rejected: the origin cannot tell from its own record whether the command left, and releasing on that ambiguity is the duplicate-start path.

Fixtures: "restart with the send still in flight", "post-window negative list after an in-flight restart", and the bearer/valid-receipt control, in the final describe of `tests/unit/signed-helper-placement.test.ts`.

Cross-model review and the Standards-Conformance Gate were not run this round (Studio limits).

### Review round (one non-author: an independent read-only reviewer subagent of the builder, claude-opus-5-5, 2026-12-12 07:05-07:07 PT)

Verdict: approve; no high or medium finding. Every new test traced by hand and passes; the second fixture would fail on the v4 code (it ends `not-observed`), so it tests the change. No existing test in the four named placement test files breaks; no likely TypeScript error.

1. **Low: a throw from the send step after the entry is written** now holds the name `unknown` until a person checks, instead of freeing it 24 h after `not-observed`. Accepted (fail-closed) and stated in the side-effects under-block.
2. **Low: the later `store.update(name, { awaitingAuthenticatedOutcome: true })` on the signed unconfirmed path is now redundant.** Left in place: harmless, and removing it would widen the diff for no harm prevented.

Not checked by anyone: nothing was compiled or run (Studio rules). tsc and the fixtures go to the Mini screen.

### Round 6 (07:31 correction, delta against 11296dc9)

Scope: the exact v5 tree's Mini run 734 was red. The receipts split the reds into causes:
- **Fixture, not product:** both placement test files imported `SHARED_DEFAULTS`, which `src/config/ConfigDefaults.ts` does not export. They read `undefined`, so the integration receiver fixture fell back to its own enabled config, and its "shipped defaults refuse" case saw a start. The unit defaults case threw.
- **Production refuses:** the receiver refuses first while receiving is off (`signedHelperPlacement.ts`, `answer`). The origin sends the signed verb only while sending is on (`routes.ts`, `signedPlacementOn`).
- **Registry:** the new ladder entry's plan was 426 characters against the 400-character text limit, so every registry reader failed.
- **Advert:** the new key placed first pushed `ws43JournalLease` outside an existing source check's 400-character window.
- **Lint:** the internal topic marker, two "follow-up" words and a missing Rule 3 exemption.

Changes:
- The tests read shipped defaults through `getInitDefaults`/`getMigrationDefaults`, and the fixture refuses a named-but-undefined config.
- Default-off and enabled positive controls cover the receiver and the heavy-work route, with the transport asserted.
- The ladder plan is shortened, and the receive switch is covered by an alias.
- The advert key is last.
- The marker is removed, not inlined.
- The Rule 3 exemption is added.

### Review round (one non-author: an independent read-only reviewer subagent of the builder, claude-opus-5-5, 2026-12-12 07:40-07:43 PT)

Verdict: approve, with no high or medium finding. Its answers:
- No production path starts a session, or sends the signed verb, with both switches off.
- The new tests pass when traced by hand.
- The registry entry passes every parser rule and the coverage universe.
- No other advert source check breaks, and no type error is likely.

Low notes:
1. **Stage exactly the reviewed tree.** Done at commit time.
2. **"Identity follow-up" remains in code and test comments.** These are consistency only; the spec scan does not read those files, so they are left alone.
3. **"follow-up" appears in the side-effects file.** Left alone, because the run 734 orphan-deferral lint scanned the staged spec only and passed that file.

Not checked by anyone: nothing was compiled or run (Studio rules).

### Round 7 (08:43 composition correction, base main 255adb62)

Scope: Turns reported that v6 and persistMeta v8 each pass tsc alone but together fail TS2563 in `src/commands/server.ts` (the startup function is at the compiler's control-flow limit). The receiver factory v6 added inside that function moved, text for text, into `src/commands/signedPlacementBootWiring.ts` (`signedPlacementReceiverOnFirstUse`). server.ts keeps one call at the same point with the same dependencies. The advert key, the verb handler line and the `NO_MESH_ADDRESS` sender line stay as in v6. Nothing in persistMeta or other boot logic is touched; Version Compatibility's envelope lines are untouched. The e2e wiring check reads the module; a new unit test runs the real getter.

### Review round (one non-author: an independent read-only reviewer subagent of the extraction builder, claude-opus-5-5, 2026-12-12 08:58-09:00 PT)

Verdict: approve, with no high or medium finding. Its answers:
- The moved factory is the same text: lazy build, config read at first use, bootId, ledger bound to the machine id, key loaded only when signing, admit URL, headers and timeout, findSession, the receive policy.
- The call sits inside `if (meshIdMgr && meshSelfId)`, so both narrow; `state` is the StateManager; InstarConfig carries every field read. The removed imports are used nowhere else in server.ts. No import cycle.
- The e2e check keeps every earlier assertion. Nothing else under tests/ or scripts/ reads the old factory text.

Low note: the module's getter was never run by a test. Answered: `tests/unit/signed-placement-boot-wiring.test.ts` runs it (nothing built at boot, one receiver reused, refused `signed-placement-off` with no session read and no ledger file).

Not checked by anyone: nothing was compiled or run (Studio rules); a booked narrow tsc goes to Turns.

## Convergence verdict

Round 7 (08:43 composition correction): converged after one non-author review round with no material finding; the one low note is answered with a unit test.

Round 6 (07:31 correction): converged after one non-author review round with no material finding; the three low notes are answered.

Round 5 (06:35 correction): converged after one non-author review round with no material finding; the two low notes are stated.


Round 4 (05:44 correction): converged after one non-author review round. The one material finding is fixed with a fixture. The remaining items are stated limits (re-asks end with the window, and in-memory reservations).


Round 3 (05:14 correction): converged after one non-author review round; both material findings fixed in code with fixtures; the remaining items are stated limits (a held name can stay held `unknown`; reservation expiry; general mesh answers unsigned). Earlier verdict follows.

Converged after two rounds for a build that ships switched off. Every finding that could cause a duplicate session, a broken registry or a refused merge was fixed in code and spec. What remains is stated in Left behind and is either an accepted limit or a question for the identity reviewer before the switch is turned on. The spec has no open question that needs the owner before the build.
