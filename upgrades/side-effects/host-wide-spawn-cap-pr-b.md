# Side-Effects Review — Host-wide spawn cap, PR B: certification, the reply lane, the capacity-hold notice and the retrier (CMT-2076)

**Version / slug:** `host-wide-spawn-cap-pr-b`
**Date:** `2026-11-29`
**Author:** `echo (Scaling the Test Line, topic 145097)`
**Second-pass reviewer:** `independent reviewer subagent (response appended)`

Spec: `docs/specs/host-wide-spawn-cap.md` (converged round 6 of 6, approved 2026-11-29 06:24 PT; ELI16 `docs/specs/host-wide-spawn-cap.eli16.md`). This PR carries D1.4 holder certification, D2 (the lane rule, the shed detail, the notice, the retrier) and the D3 surfaces, awareness and migration after PR A (#4125). It does NOT carry the D3 attention items (see "Not in this PR"). Eight one-clause build amendments are folded into the spec under D2 ("PR B build amendments"); the ELI16 retry sentence is aligned with them.

## Summary of the change

Tier 2 (reply-path admission and delivery semantics on every agent; 40 files, ~1,000 LOC incl. tests). Four increments:

1. **Certification (D1.4).** `certifyHolders(rows, liveness, holderPids)` in `src/core/hostSpawnDeclarations.ts` names every live holder pid that has no declaration, is excluded (stale-live) or enforces its own value; `compute()` relabels the host `shared:uncertified` (kill-switch label kept first; the more specific `ceiling-bound` / `operator-ceiling` / `pressure-bound` labels are replaced while uncertified — the spec's label; `certified: false` carries the fact separately) and the reservation `partial`. A holder on this host whose pid is gone is never certified against (its heartbeat may still be fresh for 5 min); an unreadable caps file proves nothing but names no pid as "undeclared". Route fields `certified`, `undeclaredHolderPids`, `excludedHolderPids`, `ownEnforcerPids`, `reservation.state`. The interactive reservation defaults ON (`interactivePriority.enabled ?? true`, ladder entry finished).
2. **The reply lane (D2).** `recipientIsPerson` is a new gate input beside `recipientClass`; the lane is `(person || operator) && synchronousReply`, and `synchronousReply` now requires the ROUTE (`replyRoute`) as well as the reply kind. Set by the four reply callers only: `/telegram/reply` (not server automation, not a job or a script, reply kind — the existing verified-reply-envelope predicate; person = verified operator, else newest person-authored inbound from a team member or an app phone, never a forwarded or forwarded-unknown row), the origin send-policy pass over a session's reply, `/slack/reply` (`fromSession`; person = the adapter-remembered authorized sender of the channel's latest inbound, new `SlackAdapter.noteInboundSender`/`inboundSenderFor`, bounded), `/app/session-reply` (a live conversation is a person's). The shed error carries `{ lane, refusal, liveBackground, liveInteractive, effectiveCap, effectiveCapSource }` and a fixed-template line; the provider prefers `tryAcquire()` so a lock timeout is no longer reported as a full cap; the gate result and the 422 body carry `capacityReason` and the counts.
3. **The capacity-hold notice (D2).** `src/messaging/capacityHoldNotice.ts`: two grammar-bounded templates (closed reason vocabulary, two integers), registered in `matchesSystemTemplate`. Category `capacity-hold-notice` (protected; producer `capacity-hold`; selectivity delivers with an anchor, records without, per-topic budget 6/10 min). Carriers in `src/server/capacityHoldCarriers.ts`: Telegram through the deterministic-origin sender anchored to the newest person-authored inbound; Slack adapter-direct into the thread; app as a `systemSource: 'capacity-hold'` agent line. Deduped for a day, 256 keys (a reply held again and again for the same message never repeats the line): Telegram per (topic, waiting message); Slack per (channel, thread, person); app per conversation. Both notice controllers are registered in the self-action convergence registry (`capacity-hold-notice`, `capacity-hold-still-waiting`), whose ratchet proves one line per target under an hour and two hours of sustained holds. Counts on `/spawn-limiter → capacityHoldNotices`. Where the Never-Silent watcher is on, `openCapacityHold` records a structural `capacity-hold` incident (one per waiting message); the notice never depends on that switch.
4. **The retrier (D2, Telegram).** No new ladder: when the origin boundary owns the send, the route keeps the capacity hold off the wire (`holdCapacityForOrigin` → `res.locals.outboundDecision`) and carries the refusal into the boundary (`markCurrentSendPolicyRefused`; `reviewPreparedSendPolicy` throws it for the same canonical text, no second gate call). The operation is admitted durably; `sendOriginHoldResponse` answers `409 telegram-origin-held` `{ reason: 'capacity-hold', … checkOutcome }`; the recovery pass replays on its 30 s / 60 s / 2 min / 5 min / 15 min ladder (`CAPACITY_UNAVAILABLE` is `retain`, pinned); `CapacityRetainedLedger` counts refused replays of a SESSION's reply (256 operations; cleared on either success path) and the third refusal fires `onCapacityRetained` → `telegramCapacityStillWaiting` (once, anchored like the first line). `/spawn-limiter → capacityHolds`.
5. **Surfaces (D3).** `src/server/spawnLimiterView.ts` is the one body for the route, the `/capabilities` spawn section (live numbers, rewritten description) and the machine-care `spawnCap` part (built outside the drain-rehearsal check; care-row sentence + self-row ceiling control flag). CLAUDE.md: template sentence rewritten, migrator append rewritten, and an idempotent in-place rewrite migration for existing agents.

Files: `src/core/{hostSpawnDeclarations,hostSpawnSemaphore,MessagingToneGate,SpawnCapIntelligenceProvider,PostUpdateMigrator,AppConversationStore}.ts`, `src/commands/server.ts` (one `?? true`, one hook), `src/server/{routes,CapabilityIndex,telegramOriginRoutes,neverSilentRoutes,spawnLimiterView,capacityHoldCarriers}.ts`, `src/messaging/{capacityHoldNotice,system-templates,notificationCategories,NotificationSelectivityGate}.ts`, `src/messaging/slack/SlackAdapter.ts`, `src/messaging/telegram-origin/{OriginDeterministicSend,TelegramOriginService,TelegramOriginRuntime,CapacityRetained}.ts`, `src/monitoring/neverSilent/{NeverSilentStore,NeverSilentPolicy,ConversationSilenceJudge}.ts`, `src/scaffold/templates.ts`, `src/data/feature-ladders.json`, `dashboard/console/machine-care-model.js`, tests (unit 10 files, integration 3, e2e 1), the spec and ELI16.

## Not in this PR (tracked) <!-- tracked: CMT-2083 -->

- **The four D3 Needs-you items** — a recount window open past 10 min (names the pid; a CLI declarer gets the one-tap end after the reassert self-heal), a host uncertified for 24 h, a caps file still unreadable after the repair backoff runs out, a ceiling file quarantined — and **the 24 h mixed-version machine-care item**. None is built here. Today the uncertified state is readable on `/spawn-limiter`, in the `/capabilities` spawn section and on the care row ("not yet proven for every helper"); nobody is paged. Tracked as **CMT-2083** (one-time action, owner echo, soft 3 Dec / hard 5 Dec), to be built through `dashboard/console/needs-model.js` and the attention surface after this PR lands. The spec's clause (8) says the same.
- **Slack and app retrier** — the session is the retrier there (spec); recorded in status as `capacityHolds.channels: ['telegram']`.
- **A per-channel notice variant** — the one template says "I will send my reply as soon as one frees"; on Slack, in the app and on Telegram outside the origin boundary the reply arrives when the session resends, which it does when it next runs. A channel-specific line would be a second registered template; not done here.

## Decision-point inventory

- Tone-gate lane choice (`interactiveLane`) — modify — `(recipientIsPerson || recipientClass==='operator') && synchronousReply`; `synchronousReply` requires `replyRoute`. Capacity routing only, never a verdict.
- `checkOutboundMessage` refusal path — modify — a CAPACITY refusal from a reply route whose send rides the origin boundary is kept off the wire and carried into the boundary; every other refusal answers as before.
- `reviewPreparedSendPolicy` — modify — throws a carried capacity refusal for the same canonical text before any review; a verdict is never carried.
- `sendOriginHoldResponse` — modify — a capacity refusal with an operation is `409 telegram-origin-held` (`capacity-hold`), not 422.
- Recovery pass refusal handling — add (observe) — counts a capacity refusal per operation; the third fires the still-waiting hook. The ladder is unchanged.
- Selectivity gate — add — `capacity-hold-notice`: deliver with anchor, record without, budget 6 per topic per 10 min.
- `compute()` label — modify — `shared:uncertified` + `partial` when any live holder is uncertified (value unchanged; kill switch label wins).
- Person binding (`telegramRecipientIsPerson`, `slackRecipientIsPerson`) — add — server state only; a read failure lanes background.

---

## 1. Over-block

- A reply whose topic has no verified operator and whose newest inbound is a legacy row with `forwarded` unknown is laned BACKGROUND (fail-safe on provenance), so it competes with background work: the pre-PR behaviour, now only for that case. Documented; the operator-channel reply (the incident class) is interactive.
- A proactive message a session sends through the reply route with no `messageKind` is laned interactive (named cost in the spec); a burst of such sends could hold the reserve. Mitigation: the in-process proactive senders skip the gate or set a non-reply kind (pinned by test); the relay script's documented way to mark a proactive send is `messageKind`.
- The selectivity budget (6 notices per topic per 10 min) can record a seventh notice unseen: by then the person has been told six times; the counts on `/spawn-limiter` show it.
- The still-waiting line requires a person-authored inbound to anchor; without one it is recorded, not sent (the first notice had the same rule, so the person already saw nothing — consistent with the floor: no anchor, no automated line).

## 2. Under-block

- Slack and app holds have no server retrier (spec: the session resends; the deployed scripts report NOT SENT). The hold is terminal there, with the notice. Recorded in status (`capacityHolds.channels: ['telegram']`).
- A capacity hold outside the origin boundary (no producer context: a tokenless standby's local gate before relay, the test harness) keeps the terminal 422 and the notice; the session is the retrier. Unchanged from the parent.
- The Slack person binding is per channel (latest authorized sender); in a busy channel a reply may be laned interactive for the latest sender although it answers an earlier one. Lane only, never a verdict; threads keep their own key for the notice.
- The ledger forgets after 256 operations or on restart (in-memory): a still-waiting line could be told twice across a restart or never for the 257th. The replay itself is durable (store), so delivery is unaffected.

## 3. Level-of-abstraction fit

- The retrier reuses the origin store's admission, claim fence, recovery pass and outcome route instead of a parallel in-memory ladder: the one place that already guarantees "never sent twice" across restarts. A separate 20/40/80 s lane would have duplicated that guarantee and invented a second deadline; the amendment records the choice.
- The notice rides the existing deterministic system-template path (`X-Instar-System` precedent) per channel rather than a new sender; the only new piece per channel is the carrier function.
- `spawnLimiterView` lifts the route body into a module so the route, the capability index and the care page cannot drift.

## 4. Signal vs authority compliance

- The lane is capacity routing, not authority: no verdict changes. The hold itself is the parent's constitutional fail-closed, unchanged.
- `recipientIsPerson` and `replyRoute` are server-derived (verified operator binding, team-member verdict, adapter memory, route identity), never request metadata; a source test pins that no caller reads `req.body` or `metadata` for them.
- The carried refusal is accepted only when `capacityUnavailable === true`; a verdict on the text can never be carried into the boundary (so a content block is never "retained").

## 4b. Judgment-point check (Judgment Within Floors standard)

- All decision points above are deterministic by design (lane routing, wire shape, template grammar, budgets). No LLM judge was added; the spec's judgment-candidate rows (binding window) are untouched by this PR.

## 5. Interactions

- The route's `markCurrentSendPolicyReviewed()` and the new `markCurrentSendPolicyRefused()` are exclusive per request: a pass marks reviewed, a capacity refusal marks refused; the boundary checks the refusal first.
- `endForPolicy` returns `ended: false` for `retain`, so the new `noteCapacityRetained` runs only for a retained capacity refusal; advisory/refused verdicts end the copy as before.
- On the carried path the origin boundary owns the content, so the route takes no route-level dedupe reservation at all; duplicate protection there is the origin store's own `reservePreparedContent` (a resend while the hold is pending is suppressed as `duplicate-content`). The route's own reservation applies only to sends outside the boundary, where the hold is terminal.
- The still-waiting line counts only a SESSION's reply refused on capacity during replay; an operation retained for another reason, or automation, gets no second line. It can still reach a topic whose first notice was recorded, not sent (no anchor then; the second line needs an anchor too, so both go or neither).
- The still-waiting hook is assigned beside the Never-Silent send-hold recorder in `server.ts`, inside that boot block's `try`: if `buildNeverSilent` throws at boot the second line is not wired (the replay ladder is unaffected). Known coupling; moving it is a server.ts change kept off this PR for the file's size limit.
- `heldOperations()`/`RECOVERABLE_HOLD_REASONS` are untouched: the admitted operation is a recoverable admission (`takeRecoverableAdmissions`), not an in-memory hold.
- Never-Silent: `capacity-hold` is a structural class excluded from the judge's vocabulary (like `waiting-for-machine`); `renderNotice` has plain words for it. `openCapacityHold` records on a fresh or capacity incident only — it never overwrites a judged class — and its `evidenceRevision` is not the watcher's hash, so where the watcher is on it may re-judge the incident and the person may see both the capacity line and a waiting line (the watcher is dev-gated dark on the fleet).

## 6. External surfaces

- Wire: `422 tone-gate-blocked` gains `capacityUnavailable`, `capacityReason`, `held`, `cap`, `lane` on a capacity hold; a boundary-owned Telegram reply answers `409 telegram-origin-held` with reason `capacity-hold` (the relay script's existing 409 branch handles it; no script change, so no Migration Parity step and no `TemplatesDriftVerifier` entry).
- `GET /spawn-limiter` gains `certified`, `undeclaredHolderPids`, `excludedHolderPids`, `ownEnforcerPids`, `reservation.state`, `capacityHoldNotices`, `capacityHolds`. `GET /capabilities` spawn section carries live numbers. `/machine-maintenance?scope=pool` and `/mobile/machine-care` self body carries `spawnCap` even when maintenance is off.
- Notices: one new category and two templates; one new Never-Silent class.
- Agent awareness: template + migrator rewrite (content-sniffed, idempotent, tested); CapabilityIndex description rewritten.

## 6b. Operator-surface quality

- The care row reads "AI helpers at once: 14 (ceiling 64)" and, when uncertified, "not yet proven for every helper: 2 running from an older version" — plain words, no ids. The notice lines are plain and name no files or commands.

## 6c. Delight the user

- A person whose reply is held hears at once that their message arrived and why the reply waits; on Telegram the reply then arrives by itself without anyone resending.
- The care page reads at a glance: the machine's card keeps its one sentence and one obvious action (Restart now); the new clause adds the number of AI helpers the machine runs at once and, only when it matters, that two helpers run from an older version. No ids, no raw formatting; the same model renders on the Mac console and the phone care page (one sentence per card, calm spacing from the shared stylesheet). Screenshots are the care page rendered from the care model with one fixture pool reading (this machine certified at 14; the Studio uncertified with two older helpers) through the console stylesheet, at 1280x728:
  - Before: docs/specs/images/machine-care-spawn-cap-before.png
  - After: docs/specs/images/machine-care-spawn-cap-after.png

## 7. Multi-machine posture (Cross-Machine Coherence)

- Machine-local BY DESIGN (`hardware-bound-resource`): the spawn cap bounds the processes on one computer; declarations and holders are per machine (spec D1). The notice is sent by the machine that holds the reply; a relayed reply is laned by the lease holder that sends it. The retained operation is in that machine's origin store and recovers there (the origin store's own multi-machine rules apply unchanged).

## 8. Rollback cost

- Revert the PR: all surfaces return to PR A's shape. Kill switch for the shared cap (`sharedCap:false` / env) is unchanged. The CLAUDE.md rewrite migration is text-only and idempotent (a revert leaves the newer sentence in place, harmless). No data migration; the notice category is additive.

## Class-Closure Declaration

- Class `unbounded-self-action` — closure **guard**, enforcement **ratchet**, citation `tests/unit/self-action-convergence.test.ts`. The two new self-triggered notifies are registered controllers `capacity-hold-notice` and `capacity-hold-still-waiting` in `src/testing/selfActionRegistry.ts`; the ratchet drives both under an hour and two hours of sustained holds on the same waiting messages and proves the steady state: one hold line per (conversation, waiting message) while its key is held for a day (256 keys; route-sent only, so a reconstruction never repeats it), one still-waiting line per retained operation on the third refused replay (256 operations; a reconstruction may repeat it once). The replay itself is the pre-existing origin recovery pass and its ladder, unchanged.

Every mandatory LLM gate on the HTTP reply path was enumerated (the tone gate alone; `evaluateOutbound` makes no other model call), every gate caller that sets `replyRoute` is pinned by a source test, and every in-process proactive sender is pinned as gate-skipping or non-reply. The retrier covers Telegram; Slack and app are recorded as terminal-with-notice in status, matching the spec.

## Second-pass review

**Reviewer:** independent reviewer subagent (no author context, exact working tree, three rounds on 2026-11-29; report `review-spawncap-prB.md`). Round 3 looked at the two care-page pictures `docs/specs/images/machine-care-spawn-cap-before.png` and `docs/specs/images/machine-care-spawn-cap-after.png`.

**Round 1 (11:31 PT): Concern raised** — one BLOCKING: the spec's D3 Needs-you items (four) and the 24 h mixed-version machine-care item were neither built nor declared left out, while the artifact claimed "the remaining four deliverables". Folded: the "Not in this PR (tracked)" section above, commitment CMT-2083 (one-time action, soft 3 Dec / hard 5 Dec), spec clause (8) with the tracked marker, the carrier ledger and the inlined excerpt; the summary no longer claims D3 in full. The reviewer verified every audited claim (A–J): the lane changes no verdict; only a capacity refusal can be carried; the capacity 422 never reaches the wire on the carried path; the operation is admitted before the refusal and no second gate call happens; 409 `capacity-hold`; a retained replay stays admitted and counted; no double send (outcome `pending`, origin content reservation); lane inputs are server-derived; the notice grammar, anchor, budget and bounds hold; migration text identical and idempotent; every new structure bounded; machine-local as declared; the server hook is in scope, main-chat only, cannot throw into the runtime.

Minors folded in code: dead local pids never count toward certification and an unreadable caps file names no "undeclared" pid; the retained ledger clears on the browser success path too and counts only a session's reply; `openCapacityHold` never overwrites a judged class; misplaced JSDoc and comments and the stale `ConfigDefaults` comment fixed; tests: the outcome route's `pending` / `safeToResend: false` asserted, a Slack hold at route level, a dead-local-pid negative case, a judged-class no-overwrite case. Minors folded in wording: dedupe keys per channel, "not server automation", the dedupe-reservation sentence, the Never-Silent interaction, the hook coupling. Recorded, not changed: the `shared:uncertified` relabel replaces the more specific source labels (the spec's label; `certified` carries the fact); the one notice template on terminal channels; a replay-then-deliver integration case and an end-to-end third-refusal hook case are not written (the recovery ladder's next replay waits 30 s of store time the test cannot move; the ledger and the hook are unit-tested, the one-replay path is integration-tested); clearing the retained ledger on expiry or a verdict ending (bounded, cosmetic).

**Round 2 (11:40 PT, folded tree): Concur with the review — nothing blocking remains.** Verified at the line level: the pidAlive filter (holders on another host still count, the right fail-safe side), the unreadable branch names no pid, the producerKind guard, the browser-path clear, the no-overwrite rule, the comment placements, the test additions; read CMT-2083 live on the server.

**Round 3 (12:15 PT, the care page pictures): Concur.** Viewed `machine-care-spawn-cap-before.png` and `machine-care-spawn-cap-after.png`: identical layout; the self card's sentence gains "AI helpers at once: 14 (ceiling 64)", the Studio card's gains the same plus "not yet proven for every helper: 2 running from an older version" and wraps to a second line; buttons, hint, colours and spacing unchanged; hierarchy and the one obvious action unchanged; no ids or raw formatting; the clause reads as one more fact in the machine's voice. Two polish notes, non-blocking and recorded: the uncertified clause could stand as its own quiet line for scanning; "not yet proven for every helper" offers no next step today, which is honest until CMT-2083's attention item carries the "update that agent" action.
