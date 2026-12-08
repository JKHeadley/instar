# Side-Effects Review — Orders come back, proposal 1

**Version / slug:** `orders-come-back-p1`
**Date:** `2026-12-05`
**Author:** `echo`
**Second-pass reviewer:** `independent reviewer subagent (see the section below)`
**Change class:** `Change class: capability — ladder: not applicable: ships live on every agent through the followThrough.enabled default (true, added on update), because the spec's maturation plan has no dark rung (the operator's no-dark-ship rule), and the pass itself sends only inter-session messages, while a session it restarts is restarted silently and then speaks in its own conversation as any session does`

## Summary of the change

Proposal 1 of `docs/specs/orders-come-back.md` (converged and approved 2026-12-05). One conversation can give another a dated task, an **order**, and the order comes back if it is not done. An order is a commitment row with an `order` block and no `topicId`, written through `CommitmentTracker.record()` (extended to accept `order` and `autoExpiryHold` in the same save) and changed only through `mutate()` as append-only events.

New files:
- `src/orders/orderModel.ts`: ids, replay, merge, predicates, fixed templates.
- `src/orders/OrderStore.ts`, `OrderService.ts`: routes logic, one-writer forwarding.
- `src/orders/SentLedger.ts`, `FollowThroughPass.ts`, `FollowThroughTicker.ts`: the pass and its timer.
- `src/orders/orderWiring.ts`, `orderBridge.ts`: server seams.
- `src/server/orderRoutes.ts`.
- `src/data/awareness/orders-come-back.md`.

Edited files:
- `src/server/routes.ts`: construction, the `/messages/send` capture.
- `src/server/AgentServer.ts`: arms the timer.
- `src/commands/server.ts`: the `order-write` handler and sender, and the topic start path.
- `src/core/MeshRpc.ts`, `src/core/meshVerbFenceClass.ts`: the verb, its RBAC case and its fence class.
- `src/core/MultiMachineCoordinator.ts`: the `currentLeaseHolder()` accessor.
- `src/config/ConfigDefaults.ts`: the `followThrough` defaults.
- `src/core/PostUpdateMigrator.ts`: the session-start digest fetch.
- `src/scaffold/templates.ts`: one Registry First row.
- `src/server/CapabilityIndex.ts`.
- `src/data/state-coherence-registry.json`.
- `src/testing/selfActionRegistry.ts`.

Routes: `POST /orders`, `GET /orders`, `GET /orders/:id`, `POST /orders/:id/{deliver,withdraw,reschedule,reassign,confirm,dismiss}`, `GET /follow-through/{digest,summary,status}`, `POST /follow-through/pass`.

Tier 2 by size and by the new authority to start a session. Effort: 6 spec review rounds (the Tier 2 cap); one second-pass round with eight findings, all fixed in the build (see the response below); one commit attempt at the time of writing.

Also added after the second pass: `GET /follow-through/sent?scope=local` (this machine's sent ledger, read by a new lease holder) and `buildTopicStartPath` in `src/orders/orderBridge.ts` (the Telegram start path, now unit-tested).

## Decision-point inventory

- `FollowThroughPass` start decision (start a stopped assignee's session) — **add**:
  - Deterministic floor: once per assignee conversation per local day; below `sessions.maxSessions`; nothing while a quota, scheduler, owner or stand-down pause holds; nothing after an operator stop since the order was given, or when the topic is bound to another project; nothing when the session list cannot be read, or when the conversation's owner (or, with no known owner, any registered machine) did not answer; ownership answers `owned-elsewhere`, `in-flight`, `lost` and `error` refuse.
  - Every refusal is listed to the issuer.
  - Classified `judgment-candidate` with this floor in the spec's decision table. The arbiter is the issuer session that reads the list.
- `OrderService` record validation — **add**. It refuses only incomplete records (unknown issuer or assignee, missing date, missing result or kind, a lever order without a project, a malformed done-check). It never refuses on identity. This is an invariant: a record nobody can be shown, or that has no date, is not an order.
- Unconfirmed capture on `POST /messages/send` — **add**, signal only. It writes a row, never blocks or changes the send, and its answer only adds `orderRecorded`.
- `order-write` receive — **add**. `verifyEnvelope` is the sole authority, the same posture as `commitment-mutate`, and the order store re-validates every write.

---

## 1. Over-block

- **Unresolvable caller.** A session that sends neither a memory-scoped token nor an `X-Instar-Session` header naming a running session is refused `order-unknown-issuer`. This is deliberate: an order nobody can be shown is not recorded.
- **Assignees on a machine without Telegram configured.** A `telegram:` assignee is accepted when this machine runs the Telegram adapter, when the agent's config names Telegram, or when a session here serves that topic. A machine with none of the three refuses Telegram assignees.
- **Slack and app assignees.** A Slack key needs the conversation registry here to know it; an app key needs the app conversation service. An agent without them cannot give orders to those kinds.

## 2. Under-block

- **Missed captures.** The capture misses times `detectPromisedTime` cannot parse ("by" and "before" only), messages of type `info`, and orders given inside one session. The spec states this gap.
- **Self-reported issuers get no pushed list.** An issuer resolved from the `X-Instar-Session` header is `verified: false`, so its morning list is never pushed and is available only by pull: the session-start fetch and `GET /follow-through/digest`. On an agent where sessions do not hold memory-scoped tokens, every issuer is self-reported. Such an agent still gets every assignee notice and pickup, and the issuer sees its list at its next session start. The spec chose this ("a self-reported issuer is never an injection target").
- **Lease moves.** A move to a machine that cannot read the old holder's sent ledger can repeat one day's list or one notice. The repeat is bounded by the three-attempt cap and accepted in the spec.
- **App and Slack pickup.** No start path keyed by an app or Slack conversation exists on main. For those the pickup is listed to the issuer as "no start path for this conversation kind", and the order reaches the assignee at its next session start.

## 3. Level-of-abstraction fit

Orders reuse the commitment store (its CAS `mutate()`, the age-sweep hold, the creation chokepoint's opt-out) instead of a new store. The pass is its own ticker, built beside the check-in reminder ticker and modelled on it. It does not ride that ticker, because that ticker skips entirely when the reminder is off (spec, related work).

Sends go through the existing message router. Session lookup uses the existing pool session listing over loopback, the same way the mobile session router does. Starts follow the existing autonomous wake sequence. The machine-to-machine write is a new verb, because `commitment-mutate` exists only with replication on and lacks create, reschedule and reassign.

## 4. Signal vs authority compliance

- [x] No — this change has no block/allow surface over other components.

The capture is a pure signal: it never blocks a message. Record validation refuses only structurally incomplete input. Nothing anywhere refuses an action on identity (spec, "Who may act"): identity only decides who is told. The start decision is a bounded action (one start per conversation per day) behind deterministic floors. It holds no authority over messages or other gates.

## 4b. Judgment-point check

The start decision is the only competing-signals point. It is declared in the spec's decision table as a judgment candidate with the floor above. The pass itself never picks between conflicting live signals: an `unknown` location never starts a session, and a closed copy closes the merged order.

## 5. Interactions

- **Check-in reminder, late notice and PromiseBeacon.** Orders carry `softDeadlineAt` and no `topicId`. The late-notice core returns `no-topic` for such rows (`lateNoticeCore.ts:91`), so the person is never told about an order. The opt-out reason keeps PromiseBeacon off them, and the order pass shares no gate with the check-in reminder.
- **Age sweep.** Open, confirmed orders carry `autoExpiryHold {reason: "open order"}`, so the sweep does not archive them. The hold is dropped on close, on adoption and for unconfirmed orders.
- **Double fire.** The route's `POST /follow-through/pass`, the timer and the after-create `requestSoon()` all share one in-flight pass. Two machines that both believe they hold the lease may each send one list a day (spec: accepted, and visible in the ledger).
- **Autonomous wake sequence.** The start path is the same function the green-PR agent-stop wake uses. It claims ownership first and never doubles a live session.
- **Message send.** The capture runs after the router accepted the send, waits at most 1.5 s (a slower record finishes in the background without `orderRecorded`), and a failure only logs.

## 6. External surfaces

- **Other agents and sessions.** Assignees receive inter-session `info` messages (fixed template, free text fenced as `<untrusted>`, "do not relay to the person"). Issuers receive one morning list a day.
- **The person.** The pass sends nothing to the person, and `followThrough.ownerSummary` is `"none"`. A restart is silent (`respawnSessionForTopic` with `silent: true`, so no "session is back" notice). A session the pass starts then works in its own conversation like any session, and may reply there; that is the point of starting it. One existing path can still post: a topic-profile fallback notice, emitted once per profile transition by any spawn of a pinned topic.
- **Persistent state.** Commitment rows with an `order` block, plus `state/follow-through/sent.jsonl` and `last-live.json` (registered in the state-coherence registry).
- **Timing.** The digest hour (08:00 by default) is in the configured `followThrough.timeZone`, or the machine's zone.
- **Operator surface.** No operator-facing actions: every action is a session's API call.

## 6b. Operator-surface quality

No operator surface — not applicable.

## 6c. Delight the user

No screen a person sees — not applicable.

- Screenshots: no visible change — server routes and an inter-session message only.

## 7. Multi-machine posture

- **Orders: unified.** There is one writer (the writer-lease holder) through the signed `order-write` verb, falling back to a local write when the holder is unknown, unreachable or older. Reads are proxied by a fan-out over `GET /orders?scope=local` (bounded to 16 peers, 2.5 s each, cached 60 s). An unreadable peer is named in every list's coverage line. Copies merge as the union of events, and the holder's pass adopts local copies.
- **The pass: unified, one sender.** Only the lease holder sends or starts. Each message is addressed to the machine running the recipient's session, read from the pool session listing, so a moved conversation is reached where it lives.
- **The sent ledger is proxied on read.** Each machine serves its rows at `GET /follow-through/sent?scope=local`, and the lease holder absorbs the other machines' rows before each pass (60 s cache, the same 16-peer bound), as the spec's "Record of sending" says. An unreachable old holder can repeat one day's list, capped at three. The last-live map stays machine-local: it only dates when an issuer was last seen running. Both are registered in `src/data/state-coherence-registry.json`.
- **Status surfaces.** `GET /follow-through/status` is this machine's timer state. `/summary` and `GET /orders` are agent-wide, with a coverage line naming unreadable machines.
- **Notices** are one-voice by the lease rule. Nothing strands on a topic transfer, because orders are keyed by conversation and messages are addressed by the live listing. No URLs are generated.

## 8. Rollback cost

`followThrough.enabled: false` stops the pass, the routes (503), the capture and the forwarded-write handler. Orders then stay as inert commitment rows that nothing person-facing reads.

A version rollback is safe: older code ignores the `order` block, the `no-topic` rule keeps person notices off the rows, and the hold keeps the sweep from archiving open orders. The sent ledger is append-only JSONL that older code never reads. No migration has to be undone, because the config default only adds a missing block.

---

## Conclusion

The review moved two things in the design:
- A dead "copies disagree" branch was removed. The union merge already closes an order whose copy closed anywhere, so a disagreeing copy can never start a session.
- `conversationKnown` was widened, so a standby machine whose Telegram adapter is not running still accepts Telegram assignees.

The remaining limits are the spec's own stated gaps: the self-reported issuer list is pull-only, the time parser has limited coverage, and there is no app or Slack start path. Clear to ship after the second pass and the full suite.

---

## Second-pass review (if required)

**Reviewer:** independent reviewer subagent (Claude)
**Independent read of the artifact: concern**

- **The person is reached (contradicts section 6 and the Change class line).** `src/commands/server.ts:29343` calls `respawnSessionForTopic(sessionManager, tg, live, topicId, brief, topicMemory)` with no options. Restarting a topic whose old session name is still registered (the usual case for a stopped topic) therefore posts `SESSION_BACK_NOTICE` into the person's Telegram topic (`server.ts:2326`, which is gated only on `options.silent` / `quietAfterRespawn`). A started session can also post in its topic of its own accord. Fix: pass `undefined, undefined, { silent: true }` as the userProfile, recoveryPrompt and options arguments, and add a unit or wiring assertion that pickup never calls `sendToTopic`. Then reword section 6 to say a started session may speak in its own topic. Until that is done, the claim "ladder: not applicable, nothing reaches the person" does not hold, so request the `class-challenged` label.
- **The pickup start is not held below `maxSessions` (spec proposal 1, item 5).** `startBlocked` (`src/server/routes.ts:42194`) checks quota, the scheduler, owner pause and stand-down only. Interactive spawns are capped only at `maxSessions × 3` (`SessionManager.ts:5526`), and the project-binding check is missing. Fix: refuse when `listRunningSessions().length >= config.sessions.maxSessions` (or use `interactiveSpawnCapacity` plus that bound), or record the gap as a stated deviation.
- **Sent ledger is not read across machines (spec, "Record of sending").** `SentLedger.absorb()` (`src/orders/SentLedger.ts:91`) has no caller. The spec says a new lease holder reads the old holder's ledger by fan-out. Section 7 calls it "machine-local by design", which is a divergence from the spec that the spec never accepted. Fix: fan-out read `sent.jsonl` rows and `absorb()` them at the start of a pass, or amend the spec.
- **Dark-ownership double start.** `locateFromPoolListing` (`src/orders/orderWiring.ts:41`) returns `none` when a registered machine is asleep and has no resolved URL, because such peers never appear in `pool.failed`. With ownership `dark`, the spec relies on a "fully read" pool list. Fix: also treat `pool.machines[]` entries with an empty-state other than idle (offline or unreachable) as `unknown`.
- **Capture can delay the send's answer.** `routes.ts:42235` awaits a loopback `/sessions?scope=pool` fan-out (10 s timeout) for remote recipients, against section 5 ("never delays"). Fix: fire-and-forget, or use a cached listing.
- **Forwarded `events` keep the payload's `actor.verified`** (`src/orders/OrderService.ts:177`), unlike `create`. Fix: AND each event's `actor.verified` with `verifiedSender === origin`.
- **E2E will fail.** `tests/e2e/orders-come-back-alive.test.ts:136` expects one morning list, but `/sessions` reads `ctx.state.listSessions()` from a `StateManager` with no session files (the mock only fills `sessionManager.listRunningSessions`). So `locateSession('telegram:11')` answers `none` and no list is sent. Fix: write the `echo-cos` session into the StateManager (`state.saveSession`) before boot.

**Response (author), 2026-12-05:** every finding is fixed in the build.
1. The restart is silent (`buildTopicStartPath` → `respawnSessionForTopic(..., { silent: true })`), with unit tests for the start path. Section 6 and the Change class line now state that a started session speaks in its own conversation. The class stays `capability`. The ladder is `not applicable` because of the operator's rule against dark shipping, not because nothing can reach the person.
2. `startBlocked` refuses at `sessions.maxSessions`. The start path checks the topic binding against this project, the operator stop since the order was given, and the Chief of Staff stand-down, as the resume queue does.
3. The sent ledger is read by fan-out (`GET /follow-through/sent?scope=local`, `buildPeerLedgerReader`) and absorbed before each pass, with a unit test.
4. `locateFromPoolListing` also counts `pool.asleepOrUnreachable` and registered machines not shown online. It blocks on the topic's owner when ownership is readable, and on any unread machine when it is not.
5. The capture waits at most 1.5 s.
6. Forwarded events keep `actor.verified` only when `verifiedSender === origin`, with a unit test.
7. The merge takes `expectedResult` and `kind` from the copy holding the latest confirm, with a unit test.
8. The e2e test registers the issuer's session in the StateManager. The integration test closes the ticker before removing its directory; the ticker gained `close()`, which the server's stop also calls. The comment placement in `AgentServer.ts` is fixed.

**Reviewer (re-check):** independent reviewer subagent (Claude)
**Re-check: concur**

- All eight findings are fixed in the code:
  - **Silent restart.** `server.ts:29345` passes `{ silent: true }` as the options argument, in the correct position.
  - **Reality checks before any start.** `buildTopicStartPath` (`orderBridge.ts:76`) runs the operator stop since `since`, the stand-down, the binding (the same rule the resume queue uses at `server.ts:13574`) and the ownership claim before it starts anything.
  - **`maxSessions` bound.** It is in `startBlocked` (`routes.ts`).
  - **Shared sent ledger.** `buildPeerLedgerReader` reads it, `/follow-through/sent?scope=local` serves it, and `absorb()` runs before each pass (`FollowThroughPass.ts:103`).
  - **Machines that weren't read.** `locateFromPoolListing` counts `asleepOrUnreachable` and roster machines whose `emptyState` is not online. When the topic owner is known, only the owner counts.
  - **Capture wait.** It now waits at most 1.5 s.
  - **Forwarded events.** `actor.verified` is cleared unless `verifiedSender === origin`.
  - **Merge.** It takes the patched fields from the copy holding the latest confirm.
  - **Shutdown.** `close()` is wired into `AgentServer.stop`.
- **Change class line: now right.** It no longer claims that nothing reaches the person, section 6 matches the code, and "ladder: not applicable" rests on the operator's no-dark-ship rule rather than on a false safety claim. No `class-challenged` label is needed.
- The following are not blocking:
  - **Shutdown can wait a long time.** `FollowThroughTicker.close()` waits for the in-flight pass with no limit, and each lookup inside the pass can take up to 10 to 15 s, so `AgentServer.stop` can wait a long time. Suggest `Promise.race` with a 5 s cap. `pass()` also does not check `closed`, so `POST /follow-through/pass` still runs after close.
  - **Pickup may never start.** When the topic owner is unknown, any roster machine that is retired or long offline blocks every pickup. This fails safe (the issuer's list says why), but it may mean pickup never starts on such an agent.
  - **Fewer blocking machines than the spec names.** `matters` names only the topic owner. The spec also counts the machine holding the order row and the one that last ran the session.
  - **Registry entry.** `last-live.json` is registered with `transport: peer-http` but is never served.

---

**Author, after the re-check:** two of the non-blocking notes are fixed. `FollowThroughTicker.close()` waits at most 5 s for a running pass, and `pass()` refuses after close. `last-live.json` is now its own machine-local registry entry (`order-follow-through-last-live`); only `sent.jsonl` is served to peers. The narrower blocking set (only the topic owner, when known) and a roster machine that stays offline blocking pickups on agents with no readable ownership are kept: both fail toward not starting, and the issuer's list names the machine.

---

## Evidence pointers

- Unit: `tests/unit/orders-model.test.ts`, `orders-store-service.test.ts`, `orders-pass.test.ts`, `orders-wiring.test.ts`.
- Integration: `tests/integration/orders-routes.test.ts`.
- E2E: `tests/e2e/orders-come-back-alive.test.ts`.

---

## Class-Closure Declaration (display-only mirror)

- **`defectClass`:** `unbounded-self-action` (this change adds a self-triggered controller: the order pass sends and starts sessions on its own timer).
- **`closure`:** `guard`.
- **`guardEvidence`:**
  - enforcementType: `ratchet`;
  - citation: `tests/unit/self-action-convergence.test.ts`, over `src/testing/selfActionRegistry.ts#order-follow-through-pass`;
  - howCaught: the control-loop edge is tick → per-key send. The steady-state bound is SENT_MAX_ATTEMPTS (3) emits per key, plus one start per assignee conversation per local day, counted in a ledger written before the send and reloaded on restart. The settling brake is the `gave-up` stamp. The ratchet drives the model under sustained failure and fails if the cap is removed.

**Author, at PR open (2026-12-05):** the Change class line's two semicolons were replaced with commas and joining words. The change-class parser splits a ladder on `;` into separate routes, so the reviewed wording failed to parse. The meaning is unchanged: one `not applicable:` route with the same reason.

---

## Round 2: independent check of the whole delta at 6136dbab (2026-12-07)

After the merge with main 2898bca9, a fresh independent reviewer subagent read the whole PR delta against main, with the post-review commit 8b9a080a and the five last-round design fixes as focus. Verdict: concern, one blocking finding. It also confirmed 8b9a080a is correct and that the last-round adoption and replay fixes hold.

**Blocking, fixed here: a restart was not silent toward the person.** The order brief was passed to `respawnSessionForTopic` / `spawnSessionForTopic` as the latest message. The session bootstrap frames a latest message as "The user's latest message: [telegram:N] ..." and tells the session to acknowledge it. `silent: true` only suppresses the "session back" notice. So a restarted assignee would have read the order as the person's own message and answered it in the person's conversation, against section 6 and the Change class line.

Fix: a new start option, `internalNotice`, in `spawnSessionForTopic` (and threaded through `respawnSessionForTopic`). It renders `formatInternalNoticeBlock` (`src/core/TopicSpawnBriefStore.ts`): a block marked as agent-internal and not from the person, telling the session not to acknowledge or answer it in the conversation. It has no `[telegram:N]` tag and no "latest message" framing, in both the history (restart) and no-history (fresh start) branches. A real latest message still wins over a notice. The Orders start path now passes no latest message and the brief as `internalNotice`, for both restart and fresh start.

Side effects of the fix:
- Over-block: none. The option is used only by the Orders start path; every other caller is byte-identical.
- Under-block: a session can still choose to message the person if the work itself needs it, which the notice allows on purpose. The bootstrap's restart instruction still tells a session to answer an unanswered real user message already in the history, unchanged from any restart.
- Signal vs authority: no new decision point; this changes framing only.
- Multi-machine: unchanged. The start happens on the machine that owns the conversation.
- Rollback: revert the commit; the earlier framing returns.

**Non-blocking, fixed here:**
- The Chief of Staff copy stamped each `cos7:` key before the send. If the Chief of Staff was not running or the send failed, those orders were never copied. Keys are now stamped only after a delivered copy, both lists are capped at 50 lines with the remainder named as a count, and a failed copy is reported in the pass report.
- The pass looked up the pool listing (which fans out to every peer) per order and per issuer. Lookups are now remembered for the length of one pass, and issuers whose orders all closed before the digest window are not looked up at all.

**Non-blocking, triaged to the Orders queue (not in this PR; tracked under CMT-2872):** <!-- tracked: CMT-2872 -->
- Forwarded order writes from a peer machine are stored without re-validating the block and patch keys (`OrderService.applyForwarded`). Peers are this agent's own authenticated machines, so this is defense in depth, not an open door.
- `SentLedger.absorb` uses `in` on the state rank (accepts inherited keys), does not validate row fields, and keeps absorbed rows in memory only.
- A caller-chosen event id that repeats an existing id is accepted with no change.
- An overdue notice gives up after three failed passes (about 15 minutes); the digest and the session-start fetch still list the order.
- The 1.5 s capture wait on a remote recipient, and unconfirmed captures reaching the issuer by pull only (within the design).

Tests added: `tests/unit/TopicSpawnBriefStore.test.ts` (the notice block), `tests/unit/orders-wiring.test.ts` (the start path passes the brief only as `internalNotice`; both bootstrap branches render it without a telegram tag), `tests/unit/orders-pass.test.ts` (Chief of Staff copy stamped only after delivery; one lookup per conversation per pass; idle issuers skipped). All 9 new tests fail on 6136dbab and pass with the fix. `tsc --noEmit` clean.

### Round 2 second pass

**Reviewer:** independent reviewer subagent (Claude), on the uncommitted fix diff
**Independent read of the artifact: concern**

- In the restart-with-history branch the notice sat before the handoff instruction, whose "wait silently" line could leave the order unacted on (non-blocking, likely to matter).
- `respawnSessionForTopic` with a recovery prompt and no latest message built a non-empty message, which would suppress the notice (latent; the Orders caller passes no recovery prompt).
- The per-pass lookup memo kept "none" for a conversation the pass had just started, so the same conversation as an issuer could look stopped and its list slip a day; the memo was a shared field that an overlapping run could clear.
- Smaller notes: the server.ts wiring tests are source-level; the stopped-issuer list beyond 50 is counted but not listed later; a closed order just outside the window can lose an "acted on by others" line.

**Author response:**
1. The notice block now says it is work in flight and is to be acted on even if an instruction above says to wait, and in the history branch it is placed after the handoff instruction, so it is the last word.
2. When an internal notice is set and there is no latest message, `effectiveMessage` is undefined and any recovery text is folded into the notice block instead.
3. The memo is a per-run map, cleared only by its own run, and the assignee's entry is dropped after a successful start (new test in `orders-pass.test.ts` that fails without it).
4. The "never passes the brief" test now extracts both start calls and asserts the latest-message argument is undefined; placement and the recovery guard are pinned. A behaviour test of the full bootstrap text needs the whole session manager and is left to the end-to-end test.
5. The smaller notes are within the design or added to CMT-2872. <!-- tracked: CMT-2872 -->

**Reviewer (re-check):** independent reviewer subagent (Claude)
**Re-check: concur.** Findings 1, 2 and 4 are fixed. The production `locateSession` catches every error and answers `unknown`, so no rejected lookup is cached. Residual, non-blocking: overlapping runs would share the lookup map; the ticker runs one pass at a time, and the guard prevents a wrong clear.

---

## Round 3: project containment in the start path (2026-12-07)

Pipeline's independent reviewer for verification group G withheld concurrence on the start path's project check (`src/commands/server.ts`, `bindingMatches`): it compared directories with a plain string prefix, so an agent running in a sibling project such as `/x/echo-2` would pass the check for a topic bound to `/x/echo` and could start that topic's session.

Fix: `isSameOrInsideDir` and `buildBindingMatches` in `src/orders/orderBridge.ts`. Containment is decided by `path.relative` over resolved paths: the same directory or a directory nested inside the bound one is allowed (intentional nesting kept), a sibling, a parent, an unrelated tree or a `..` escape is refused. An unbound topic still runs in this project. The server wiring now calls the builder with `config.projectDir` and the same binding loader.

Side effects:
- Over-block: paths are resolved, not followed through symlinks (as before), so an agent reaching the bound directory only through a symlink is refused, as the old check also did. A directory literally named `..foo` inside the bound one is allowed (tested). Refusals fail toward not starting; the issuer's list names the reason.
- Under-block: none found for the start path. Case-insensitive file systems compare case-sensitively here, as before.
- Interactions: the resume queue keeps its own copy of the old prefix comparison (`src/commands/server.ts`, resume-queue binding check, already on main). It is not changed here; it was reported to Pipeline on 2026-12-07 (message 258f1436) for the resume-queue owner.
- Multi-machine and rollback: unchanged; revert restores the prefix check.

Tests: `tests/unit/orders-wiring.test.ts` gains direct containment cases (sibling, nested, parent, trailing slash, `..`), the builder, the start path refusing a sibling-bound topic with no start call, and a production-wiring check that `server.ts` uses the builder with `config.projectDir` and no prefix comparison. All four fail before the fix and pass after; Orders unit files 87 of 87; `tsc --noEmit` clean.

**Reviewer:** independent reviewer subagent (Claude), on the Round 3 diff
**Concur with the review.** Direction matches the old intent (agent directory same as or inside the bound one); bindings still read lazily; the Windows cross-drive case is caught. Non-blocking note taken: a directory literally named `..foo` was wrongly refused; fixed with a `..` or `..` plus separator check and a test. Wording of the symlink and resume-queue lines corrected.


---

## Round 4: independent concurrence on the whole PR (2026-12-07)

Pipeline asked for one independent concurrence covering the whole composition at the exact head, since earlier records each covered a part. A fresh independent reviewer subagent read the whole delta at 32a24ad7 (merge-base with main 71e81f62 to head, 44 paths), verifying the earlier fixes rather than trusting them.

First read: concern, one blocking finding. The start path's operator-stop check answered "not stopped" when the stop record was not wired (it is wired only inside the resume-queue block), so on an agent with the resume queue off or failed to start, an operator stop after the order would not stop a restart. The sibling use elsewhere fails closed.

Fix: `operatorStoppedSince` now answers true, false or `'unknown'`; the start path refuses on `'unknown'` with the reason "the operator's stop record could not be read on this machine" and starts nothing; the server wiring answers `'unknown'` when the record is not wired. Two tests added (fail before, pass after); Orders unit files 89 of 89; `tsc` clean. The release note says that such an agent does not restart stopped assignees.

Side effects: an agent with the resume queue off never has stopped assignees restarted by the order pass; the issuer's list carries the reason, once per assignee per day. Fails toward not starting. Rollback: revert.

Non-blocking findings from this read, added to the Orders hardening change (CMT-2872): an `unwired` ownership claim allows a start on a multi-machine agent (the pool listing still blocks a live duplicate); a missing binding loader treats every topic as unbound; `conversationKnown` does not check that a telegram topic exists; orders may appear in the phone's Promises list; `pickupNotes` is unbounded; one pool listing per distinct conversation per pass. <!-- tracked: CMT-2872 -->

**Reviewer (whole PR, re-check):** independent reviewer subagent (Claude)
**Re-check: concur** on the whole PR as it stands in this commit, with finding 1 fixed and the listed items judged non-blocking.
