# Side-Effects Review — Trust-journey owner notices reach the Instar app, not only Telegram

**Version / slug:** `trust-notices-reach-app`
**Date:** `2026-12-07`
**Author:** `echo (echo-one-decision-card)`
**Second-pass reviewer:** `not required (Phase 5 criteria not met: no block/allow decision, no session lifecycle, no gate, and no trust level is read or changed; see Conclusion)`
**Change class:** `Change class: correction — corrects: CMT-2662 — surface: the trust-settings notices (an approval cancelled because it was not applied in time, trust settings put back to the last approved level, agent cards asking again) never reached an owner who uses only the Instar app, and were dropped on an agent without Telegram`

## Summary of the change

The trust-journey runtime tells the owner three kinds of one-line notice through its `notifyOwner` callback: an approval that was not applied in time and is cancelled, trust settings restored at load to the last level the owner approved, and agent cards asking again. Until now `server.ts` wired `notifyOwner` to `telegram.sendOwnerApproval` only, so an owner who uses only the paired Instar app never saw these notices, and an agent without Telegram had no `notifyOwner` at all, so they were dropped. This change sends each notice to every owner channel the agent has. The Telegram private-chat send is unchanged and gets the exact same text. Where phone pairing is on, the notice also becomes one attention row the app reads (category `trust`, source context `trust-journey`), plus one push to the owner's paired phones. With Telegram, the row goes into the Telegram attention store as record-only, so nothing extra is posted to Telegram. Without Telegram, it goes into `LocalAttentionItems`. The row id is a hash of the notice text, so raising the same notice twice refreshes one row instead of adding a second. The load check runs before the `AgentServer` exists, so a push asked for during boot is held and sent once, when `server.ts` binds the push to `server.mobilePairing` right after `wireTeamChecks(server)`. A failure on one channel never stops the other, never reaches the runtime, and is logged as `trust-owner-notice-not-delivered` with the channel name.

Files touched:
- `src/commands/server.ts` (+18/-1): builds `notifyOwner` through the new module and binds the held push after the server is built.
- `src/core/trustJourney/ownerNotices.ts` (new, 117 lines): `ownerNoticeId`, `createOwnerNoticeFanout`, `trustNoticePushTrigger`, `createTrustNoticePush`, `buildTrustOwnerNotify`.
- `tests/unit/trust-journey-owner-notices.test.ts` (new): app-only owner, Telegram plus app each getting one copy, either channel failing while the other still delivers, the held boot push.
- `tests/e2e/trust-owner-notice-app-alive.test.ts` (new, Tier 3 "feature is alive"): follows the production boot order with the real `initializeTrustJourneyRuntime`, `AgentServer`, `MobilePushService.onHubPost` (spied, called through) and `TelegramAdapter` (fetch stubbed). It proves the row on `GET /attention`, exactly one push per raise including the boot-time one, one row for a repeated notice, the unchanged Telegram private-chat text, and that the record-only row is never posted to Telegram (not at raise, re-raise, hub re-post drain, lifecycle pass, or close).
- `upgrades/next/trust-notices-reach-app.md` (new): release fragment, `bump: patch`.

Tier 1. 5 files, about +479/-1 including tests. The two in-scope `src/` files are about +135/-1; the precommit classifier gives size tier 2 (over 40 lines) and risk floor 1 (no safety-invariant path, no migration, no new route, class or config key), so a Tier-1 declaration is not below the floor.

## Decision-point inventory

- `notifyOwner` wiring in `server.ts`: **modify**. It used to be "Telegram or undefined"; it is now "every channel the owner has, or undefined when there is none". The meaning of `undefined` (no channel at all) is unchanged.
- `createOwnerNoticeFanout`: **add**. Which channels get a notice is decided once at boot from what exists (Telegram adapter present; `isMobilePairingEnabled(config)`). There is no per-notice judgment, no filtering and no suppression.
- Record-only routing (`upsertAttentionItem(row, { recordOnly: true })`): **pass-through**. It uses the existing record-only path of `TelegramAdapter`; no new routing rule.
- The trust runtime's own decisions (what to cancel, what to restore, when to tell the owner): **pass-through**. Untouched; this change only carries their text further.

---

## 1. Over-block

No block/allow surface — over-block not applicable. Nothing is refused or held. Every notice that used to reach Telegram still reaches it with the same text.

---

## 2. Under-block

No block/allow surface — under-block not applicable.

Delivery gaps that remain, stated so nobody reads this as "every owner always hears every notice":
- Where phone pairing is off (`isMobilePairingEnabled(config)` false) and there is no Telegram, `notifyOwner` stays undefined and the notice is still dropped, as before. That agent has no owner channel to carry it.
- A push that fails is not retried by this code. The row is already stored, so the app still shows the notice when opened; the push service reports its own degradation.
- If `LocalAttentionItems.raise` returns false (the row did not reach disk), no push is sent and the failure is logged. The runtime does not retry notices, and this change does not add a retry.

---

## 3. Level-of-abstraction fit

Right layer. The runtime already exposes one `notifyOwner(text)` seam and does not know which channels exist; the fan-out sits behind that seam, in a small module next to the runtime, and `server.ts` only wires it. It reuses the existing primitives instead of re-implementing them: the Telegram attention store's record-only path, `LocalAttentionItems` for agents without Telegram (the store built for exactly this case), and `MobilePushService.onHubPost` for the push. The held-push object exists only because of the boot order (runtime before server). It is a single bind point, not a second push path.

---

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

**Does this change hold blocking authority with brittle logic?**

- [ ] No — this change produces a signal consumed by an existing smart gate.
- [x] No — this change has no block/allow surface.
- [ ] Yes — but the logic is a smart gate with full conversational context (LLM-backed with recent history or equivalent).
- [ ] ⚠️ Yes, with brittle logic — STOP. Reshape the design. Brittle detectors must not own block authority. Either promote the logic to smart-gate level (with proper context) or demote it to a signal that feeds an existing smart gate.

This is delivery plumbing. It decides only which existing channels a notice is copied to, from facts fixed at boot, and it never blocks, filters or rewrites a notice. The notices carry information only: none of them asks for or grants anything, and the app row is not an approval surface.

---

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point. The channel choice is an enumerable invariant ("send to each channel that exists"). The row id is a deterministic text hash, which is an invariant dedupe key, not a judgment.

---

## 5. Interactions

- **Shadowing:** none. The Telegram send is the same call (`sendOwnerApproval(text)`) with the same text. The two legs run in parallel through `Promise.all`, each inside its own try/catch, so a slow or failing app leg cannot delay or stop the Telegram leg, and the reverse holds too.
- **Double-fire:** by design an owner with both Telegram and the app gets the notice once in each place: one private-chat message and one app row with one push. The row is record-only, so the Telegram hub never posts it as a second Telegram message; the E2E test pins this across raise, re-raise, the hub re-post drain, the lifecycle pass and close. A repeated notice refreshes its one row (same id) and gives one more push and one more private-chat message, the same as the private chat already did.
- **Races:** the boot-time restore notice may ask for its push before the server exists. `createTrustNoticePush` holds it in a set and sends it once at `bind`, then clears the set. After bind, pushes go straight through. `bind` is called once in `server.ts`. A notice raised after bind but before `server.start()` pushes through the bound service, which already exists at that point.
- **One behaviour change on failure:** before, a failed Telegram send from the `void d.notifyOwner?.(...)` call (TrustJourneyRuntime.ts:628) could surface as an unhandled rejection; now each leg's failure is caught and logged as `trust-owner-notice-not-delivered`. The callers at :575 and workBoardRoutes.ts:533 already used `.catch`, so their outcome is the same. Successful sends are unchanged.
- **Feedback loops:** none. The row and the push do not feed back into the trust runtime. The runtime's existing `.catch(() => {})` and `void` call sites are unchanged, and the fan-out never rejects.
- **Self-action:** each notice causes at most one push per raise, driven by the runtime's own one-shot events (a load-time restore, a cancelled approval). There is no loop, timer or retry here. The in-scope `src/` lines contain no emit token the self-action detector matches (`scripts/lib/self-action-detect.mjs`, run against the staged patch), so the Self-Action Convergence gate does not require a declaration.

---

## 6. External surfaces

- **Instar app (owner's phone):** new rows on `GET /attention` with title "Trust settings notice", category `trust`, source context `trust-journey`, priority NORMAL, and one push per raise. The summary is the runtime's existing notice text. The restore notice names settings by their internal keys (for example `gmail.delete (autonomous → blocked)`); that wording is not new, since Telegram showed the same text, but it is now on the app list too. Making that text plainer belongs to the runtime's notice wording, not this delivery change.
- **Telegram:** no visible change. The same private-chat message; the record-only row is never posted.
- **Persistent state:** attention rows in the existing stores (Telegram attention store, or `LocalAttentionItems` on disk). No new file, schema or config key.
- **Other agents / install base:** reaches agents on update as ordinary code. No migration needed.
- **Operator surface (Mobile-Complete Operator Actions):** no operator-facing actions are added. The notices are informational; the row can be dismissed in the app like any attention row, through the existing routes.

---

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface — not applicable. None of the five files matches `isOperatorSurfaceFile` (no `dashboard/*.js|html`, and no approval / operator-approval / secret-drop basename) or `isAuthorizationSurfaceFile` (no mandates / grant / authorization-request / approval basename) in `scripts/lib/operator-surface.mjs`.

---

## 6c. Delight the user (Delight the User standard)

No file this change touches is a user-facing surface under `isUserFacingSurfaceFile` (`scripts/lib/delight-the-user.mjs`): it adds data rows that the existing app attention list already renders, and changes no screen code.

- Screenshots: no visible change — the change adds rows to an attention list the app already draws, using the existing row layout; no screen, style or asset file changes.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

**Machine-local by design, following the trust runtime.** Each notice is raised by the machine whose runtime made the decision (the cancel notice already says "On this machine"), and this change delivers it from that same machine, exactly where the Telegram private-chat send already went from. The row lives in that machine's attention store, and the push goes through that machine's pairing service to the owner's paired phones.

- **User-facing notices:** yes. One voice holds as before: each machine that makes a trust decision tells the owner about its own decision. If two machines both restore the same setting at boot, the owner already got two Telegram messages before this change; they now also get one app row per machine and one push per machine. This change adds no new duplication beyond mirroring the existing per-machine send.
- **Durable state:** the attention row is per machine; it does not move on topic transfer. These notices are not bound to a topic.
- **URLs:** none generated.
- **Status surfaces:** none new or changed. `GET /attention` gains rows; its scope is unchanged.

---

## 8. Rollback cost

Pure code change. Revert the two `src/` hunks and the new module, and ship a patch. Rows already raised stay in the attention list as ordinary rows the owner can dismiss; nothing reads them, so no cleanup or migration is needed. No user-visible regression during rollback: Telegram behaviour is identical on both sides of the revert.

---

## Conclusion

The change closes a real delivery gap (CMT-2662): an app-only owner never heard trust notices, and an agent without Telegram dropped them. The review found no blocking surface, no operator, authorization or user-facing surface file, and no self-triggered loop. Two honest notes for the reader: the restore notice's internal key names now also appear in the app (existing text, not this change's wording), and per-machine notices stay per-machine, as they already were on Telegram. A second pass is not required under Phase 5: the change does not decide block/allow on messaging, touch session lifecycle, gates or sentinels, or read or change any trust level. It lives under `trustJourney/` and carries trust notices, so a reviewer may still choose to give it one. Clear to ship as a Tier-1 correction.

---

## Second-pass review (if required)

Not required (see Conclusion).

---

## Evidence pointers

- Unit: `tests/unit/trust-journey-owner-notices.test.ts`.
- Tier 3 E2E: `tests/e2e/trust-owner-notice-app-alive.test.ts`, which follows the `server.ts` boot order with the real runtime, `AgentServer`, push service and Telegram adapter.
- Release fragment: `upgrades/next/trust-notices-reach-app.md`.

---

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable. The defect is in server wiring code (a notice routed to one channel only), not in an LLM prompt, hook, config, skill or standards text. The change adds no self-triggered controller: one push per runtime-raised notice, no loop, timer or retry.


Independent review (fresh subagent, 2026-12-07 13:12, given the patch and paperwork, not the author's conclusions): Concur with the review. Two notes applied: the release note now names the e2e test, and section 5 states the one behaviour change on failure (a failed Telegram send is now caught and logged instead of a possible unhandled rejection).
