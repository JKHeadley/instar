---
title: "Everyday owner answers settle with one checked tap (Level 1) in the Instar app"
slug: "level1-everyday-answers"
author: "echo (echo-one-decision-card)"
eli16-overview: "docs/specs/level1-everyday-answers.eli16.md"
review-convergence: "2026-12-03T22:26:41.109Z"
review-iterations: 13
review-completed-at: "2026-12-03T22:26:41.109Z"
review-report: "docs/specs/reports/level1-everyday-answers-convergence.md"
related-work-review-sha256: e56c2dc4a3b5f5d643de014b0d894dedf6fcdeb85d9c54f236072e102ec2e445
cross-model-review: "codex-cli:gpt-6.2-astra"
parent-principle: "The Person Decides; the Agent Does the Rest"
parent-principle-fit: "That standard says the person only approves or declines, and where a person is truly needed the agent reduces it to one tap on the easiest surface. Level 1 makes an everyday owner answer settle with one checked tap in the Instar app instead of a Face ID prompt, while the Face ID proof stays required for everything the sign-off list guards."
approved: true
approved-by: "echo (echo-one-decision-card), self-approval of a converged spec: it amends neither the constitution nor a CODEOWNERS path (instar-dev Phase 0)"
approved-date: "2026-12-03"
---

# Everyday owner answers settle with one checked tap (Level 1) in the Instar app

## Problem statement

Several everyday answers the owner gives the agent ask for more proof than they need: the dashboard PIN, Face ID in the iPhone app, or an exact typed reply inside five minutes. Justin set the standard for every decision Instar asks of him on 2 December (topic 141385, message 153084, 11:22 PST): "User approval flows should almost always be just a few steps for the user and should be EXTREMELY CLEAR", with stronger authentication only "for approvals that need additional security".

Identity and Security reviewed the full protection list the same day (`.instar/state/handoffs/card-standard-audit/protection-identity-signoff-20261202.md`) and agreed a narrow set may drop to **Level 1**:

> Agree: D-049, D-050, D-051 for ordinary internal card answers and lifecycle actions. D-048 only for starting one already-authorized internal, non-executing card; no approve-all, custom-code enablement or access widening. D-004 and D-005 only for ordinary tracking status. D-026 for the existing bounded engine/model/effort change with its actual cost and authority disclosed. D-082 for grouping suggestions.

and defined what Level 1 is:

> Only the narrow Agree entries may go in the grouped owner card. The strongest effect in that narrow subset is Level 1. Give each category and its limits on the card. An independently verified owner tap must bind the exact decision. If the proposed implementation cannot maintain those bounds, return to review.

> The current dashboard PIN is readable by the agent and is not evidence of a human decision. For Level 1 use the independently verified owner reply/tap bound to the exact action.

Justin approved building exactly that scope: document cc0922b3 version 1 ("Everyday answers: one tap instead of a PIN or Face ID"), approved 2 December 19:28:38 PST through the verified Telegram decision path (ask 84d07832). This spec builds version 1 scope and nothing wider.

**Constitutional parent.** *Mobile-Complete Operator Actions* and the card standard Justin set: an owner answer costs one tap wherever the owner is, and stronger proof is added only where it closes a serious risk. It stays inside *Signal vs. Authority* (every check is an exact binding, no judgment gains authority) and *Widening trust needs the person* (nothing here widens trust; every widening action keeps its current proof).

## Proposed design

### 1. What counts as a Level 1 proof

A Level 1 proof is a tap that (a) the agent cannot produce itself, (b) is checked as coming from the current owner, and (c) is bound to the exact decision it settles, once. This change uses two mechanisms, each narrowed so no input the agent controls can stand in for the owner.

- **App, device-signed action, on an approver phone only.** The phone signs the exact action line over a one-use server challenge with its **device (pairing) key** instead of its Face ID-protected presence key. The flow is the same challenge and action-line flow the app uses today (`/mobile/permissions/challenge`, `actionLine`, `provenDetail` in `src/server/mobilePermissionsRoutes.ts`). The device key is what replaces the **per-tap Face ID**, and nothing else:
  - Nothing in this list takes effect until `LEVEL1_DEVICE_WRITES` is turned on with row 5j (Multi-machine posture rule 3, Identity's ruling of 2026-12-03 14:12).
  - The phone must still be an **approver**: `approverPresenceKey(svc, deviceId) !== null` (`mobileApprover.ts:80-89`). That key is in the signed owner record only after the owner's own phone was proven: by local install, by Face ID, or by the Telegram-confirmed activation in the separate phone-approvals repair.
  - **The signing key must be the one the owner confirmed with Face ID.** Approver status is bound to the phone's presence key (`approverPresenceKey`, `mobileApprover.ts:80-89`), not to its pairing key, which signs Level 1. So the app includes its own locally derived pairing-key fingerprint in the presence-signed (Face ID) action line. The server verifies that fingerprint against the active device record at commit and, only if they match, stores `level1Endorsement = { keyFingerprint, presenceKeyHash }` (only once `LEVEL1_DEVICE_WRITES` is on; before that nothing is stored, and the first Face ID tap after the flip records it), the second being the hash of the presence key that signed it. A device-proof tap is accepted only when the device's current pairing-key fingerprint equals `level1Endorsement.keyFingerprint` and its current approver presence key hashes to `level1Endorsement.presenceKeyHash`, so a removal and re-enrollment with a new presence key needs a fresh endorsement even if the pairing key survived; both are read at challenge and again at commit. After any pairing-key replacement under the same device id, including one during the confirming Face ID tap itself (the fingerprints then differ and nothing is stored), Level 1 is refused (`presence-required`) until a Face ID tap endorses the new key. It is not stored in the device-key ledger: ledger rows are immutable activation and revocation rows whose signature covers every field (`MobileDeviceKeyLedger.ts:82`, `AppRecordSignatures.ts:96`), so an extra field fails as `bad-signature` on older readers and a new row type stalls their stream. Instead it is its own replicated kind, `level1-endorsement`, written through `ReplicatedRecordEmitter` into the coherence journal, key = device id, data `{ agentId, deviceId, keyFingerprint, activationRowId, presenceKeyHash, endorsedAt, presenceKey, endorsementSignature }` (all `knownFields`, each required by `validate`), impact tier `'low'`: the reader returns the single latest record per device id. If that record fails verification, the device is treated as unendorsed and falls back to Face ID; an older valid record is not used instead (fail closed). The record carries the owner's own evidence (below). The evidence is a dedicated endorsement signature, not the one-use action line: on every Face ID tap the app also signs, with the same presence key in the same Face ID prompt, the UTF-8 bytes of `instar-level1-endorse-v1\n<agent canonical id>\n<device id>\n<pairing-key fingerprint>\n<activation row id>\n<endorsedAt ISO-8601>`, where the activation row id is the device-key ledger row that activated the current pairing key. The record replicates every one of those fields with the signature and the presence public key, so any machine can rebuild the exact bytes after the challenge has expired; shared vectors in `tests/fixtures/level1-endorsement-vectors.json` pin the encoding for the server and the app. A reader ignores the record if the named activation row is revoked or is not the device's current activation, and a revoked key stays revoked under that device id even if the same key bytes are activated again (matching the device-key ledger's permanent revocation), so such a phone is endorsed again only under a new device id, through a fresh pairing and a fresh Face ID endorsement. Every machine that reads it re-verifies the signature over those bytes, checks that the signed fingerprint equals `keyFingerprint` and that the presence key hashes to `presenceKeyHash`, and ignores the record otherwise, so no machine's assertion alone endorses a key. A reader without the kind skips it without marking anything suspect (`JournalSyncApplier.ts:459`). It is written only after the flip, when 5j keeps below-floor machines from acting. The phone-approvals repair (`telegram-approved-phone-activation` spec, §2) binds the same `keyFingerprint` with the presence key at activation; when it lands, its activation can seed `level1Endorsement` instead of waiting for the next Face ID tap.
  - Without that condition, a pairing the agent started with a key it made, then approved with the dashboard PIN (`mobilePairingRoutes.ts:1790, 1988`), would be an "owner phone". Identity ruled that PIN is readable by the agent.
  - A device with `localBinding` or `deviceKind === 'computer'` (`MobileDeviceKeys.ts:240-246, 485`) never gets Level 1, because the agent can operate the app on its own computer.
  - A new signature domain, `instar-permission-device-v1`, keeps these signatures apart from presence signatures in both directions.
  - The route verifies the signature with `deviceKeyOf` (`MobileDeviceKeys.ts:326`), refuses a revoked key, and applies the owner checks through the exported `mobileOwnerDeviceAdmission` (`mobileOwnerDeviceAdmission.ts:63`), with browser devices refused for Level 1.
- **Telegram is not used in this spec.** On Echo, and on any install where the lifeline owns polling, every button tap reaches the server forwarded through the lifeline (`handleForwardedCallback`, `TelegramAdapter.ts:7803`; `/internal/telegram-callback`, `routes.ts:34621`), proven only by the lifeline secret, which the agent can read. Identity ruled on 2026-12-03 (13ed8b82) that such a tap is not owner proof. Telegram approval taps come back through row 5k (isolated, signing lifeline ingress).

The dashboard PIN is not Level 1 evidence (Identity, above). The dashboard keeps today's steps. The PIN itself is repaired by Tier 1 item 3 of this project, not here.

### 2. One table decides the proof each action needs

A new module `src/core/ownerActionLevels.ts` exports one closed function, `ownerActionProof(action, facts, { deviceWrites }): 'device' | 'presence'`. Every action not in the table needs `'presence'` (today's rule), so the table can only lower proof for the listed actions. A stronger proof is always accepted where a weaker one would do: an app that still sends a Face ID signature keeps working.

**The inward predicate** (computed from fields that exist on the folded card): `!outward && carrier === 'agent' && !serverOwned && !isVersionCard(cardId)`, where `serverOwned` is read affirmatively from the card's own fold (a server-written creation or a `mirror`); a card whose fold cannot show it is not server-owned fails the predicate. `isVersionCard` is true when a `project-app-version-card` record carries that card id (`ProjectAppCustomFold.ts:113`). Any field that is missing or unreadable makes the predicate false.

| Category (Identity id) | Level 1 (`'device'`) | Kept at today's proof |
|---|---|---|
| Card restricting taps (D-050, D-051) | `hold`, `withdraw-approval`, `reopen`, `archive` and `confirm-done`, only when the inward predicate holds **and** `RESTRICTING_TAPS_LEVEL1` is true, which requires the pool to enforce a minimum holder build (Multi-machine posture) | until both hold, every restricting tap keeps Face ID; always Face ID on an outward or version card; `redact` |
| Card permitting taps (D-049, D-050, D-051) | `answer`, `unhold`, `unarchive`, only when the inward predicate holds | the same taps on an outward or version card |
| Start one card (D-048) | `approve` and `retry` of ONE card, only when the inward predicate holds | approve-all and approve-and-widen (`/work-board/not-started/approve*`, `workBoardRoutes.ts:428`), any outward or version card, board-policy changes |
| Project tracking (D-004, D-005) | `project-pause` (pause and resume), `project-item-check`, `project-finish` | — |
| Chat model and engine (D-026) | none in this cut: no reader today can prove a chat's actual billing (a `claude-code` chat can run on a pay-per-use key, `SessionManager.ts:6266-6272`; Codex likewise, `:6251-6255`), so the actual-cost condition cannot be met; project row 5c-d designs a billing reading on the machine the chat runs on | every engine, model, tier, thinking and effort change keeps today's proof |
| Grouping suggestions (D-082) | no change: the app route is already device-signed without Face ID (`mobileOwnerDeviceAdmission`), though it admits browser devices when browsers are on (`mobileOwnerDeviceAdmission.ts:42`); recorded for Identity as project row 5c-c | — |

**What a project tap does, traced.** All three go through `projectTapPort` (`workProjectActions.ts:21-45`), and each writes only Chief of Staff tracking state plus a check-in (`loop.checkIn`, `:28`):
- `project-pause` (pause or resume) writes the pause record for that conversation (`appPause`); work sessions are not stopped or started by it.
- `project-item-check` ticks or unticks one done-item, bound to its `itemId` and `checkRef` (`appItemCheck`).
- `project-finish` closes the project's tracking: `appFinish` (`ChiefOfStaffLoop.ts:1770-1786`) calls `confirmDoneCore` (`:1624`), only after the project's own done checks pass, bound to `bindingRef`; it merges, ships and deletes nothing.
The signed line already names the conversation, the value, and the item and check reference or binding reference. `appTapPrecheck` (`ChiefOfStaffLoop.ts:1791` onward) runs at the challenge and again before writing, so a project changed between display and tap is refused, and the phone redraws from the fresh row in the answer. If a later change makes any of these handlers do more than tracking, that action leaves the Level 1 list in the same pull request (a unit test pins the three handlers to the loop calls above).

**The app signs what it showed, including the chosen answer.** Today `materialHash` is optional in the work-card tap line (`mobilePermissionsRoutes.ts:239`) and `tap()` checks it only for `approve` and `confirm-done` (`WorkBoardService.ts:948, 960`). For a device-proof tap it becomes required on every work-card action (answer, approve, retry, unhold, unarchive), it is the hash of the snapshot the app displayed, and `tap()` refuses the tap as stale if the card's current hash differs; the app then redraws the card and asks for a fresh tap. For every `answer`, the line also gains `questionDigest` and, for a question with options, `answerIndex`. `questionDigest` is the lowercase hex sha256 of the UTF-8 bytes of the canonical JSON array `[questionText, options]`, where `options` is the array of option strings in displayed order or `null` when the question has none, serialized with no whitespace and no Unicode normalization (`JSON.stringify` in TypeScript; the app uses the same encoding). Shared vectors in `tests/fixtures/question-digest-vectors.json` cover Unicode, an empty-string option, options that would collide under plain concatenation (`["ab","c"]` vs `["a","bc"]`), and a question without options; the app's tests read the same file. `tap()` gains a new check: the current question must give the same digest and its option at `answerIndex` must equal the signed answer text exactly, else the tap is refused as stale. So an edit to the question alone, with the same options, also needs a fresh tap. `questionDigest` and `answerIndex` are checked at commit and never stored. For a question without options (options are optional, `WorkCardStore.ts:632`), `answerIndex` must be absent, the signed text is the answer itself, and the digest still binds the question text, so a changed prompt needs a fresh tap. When `RESTRICTING_TAPS_LEVEL1` is turned on, device taps for hold, withdraw-approval, reopen, archive and confirm-done carry the same `materialHash` binding, and `withdraw-approval` also signs the id of the approval record it displayed; `tap()` refuses it as stale if the card's current approval is a different record. Every `answer` already carries `questionId` in today's tap line (`WorkCardStore.ts:614`), and it is checked against the current question (a replaced question gets a new id), so a repeated question asked again is a different ask. Likewise `retry` signs the id of the failure record it displayed (a new failure is a new record, so a retry signed for attempt A is refused after attempt B fails), `unhold` signs the id of the hold record it displayed and `unarchive` the archive record's id; `tap()` refuses them as stale if the card's current hold or archive is a different record, so a replaced hold needs a fresh tap. Face ID taps keep today's rules.

**What approving a card authorizes.** The tap binds the card's current `materialHash`, which covers its title, need, done-when items, carrier, outward flag and links (`WorkCardStore.ts:185-190, 603-605`). It does **not** cover the brief: the brief can change after a tap without voiding it. So the app must show the material fields as the thing being approved, never the brief. An edit to a material field after the tap needs a new tap (today's rule).

**"Already-authorized" and "non-executing".** These are read as the inward predicate:
- The card is carried by the agent and has no outward step, so it is the class the board policy holds only for the owner's go-ahead (`outward-only` policy class, `WorkBoardService.ts:270`), not for new authority.
- The tap itself runs no custom or project-app code.
- The card is not server-owned. Every project-app version card is a server-owned card (`ProjectAppCustomSource.ts:638`, "the server-owned, phone-only class"), and server-ownership is read from the card's own fold (its server-written creation and `mirror`, `WorkCardStore.ts:659`). So device proof never depends on the separate project-app fold having caught up: a server-owned card always needs presence, and a version card whose classification record has not arrived yet is still server-owned.

No per-card grant record exists in the code to check further; a card's free text is not evidence. Identity confirms this reading before pull request 1 is pushed. If Identity does not accept it, `approve` and `retry` stay at presence and every other row ships unchanged (frontloaded).

**Where the level is checked.** The level is read inside `WorkBoardService.tap`, from the same fold that validates the tap's `materialHash`, using the proof the route actually verified. This means `routes.ts:44943` (`performOwnerTap(... proof: 'presence' ...)`) stops hard-coding the proof, and `workCardTap(cardId, tap)` (`mobilePermissionsRoutes.ts:786`) becomes `workCardTap(cardId, tap, proof)`, passed through `performOwnerTap`'s `By`. `tap()` refuses before recording:
- a device-proof `approve` of a version card. The custom fold already ignores it (`ProjectAppCustomFold.ts:247-250`), but the board fold would otherwise show the card approved.
- any device-proof tap whose row needs presence now. It answers `presence-required`, so the app asks again with Face ID.

### 3. App routes

- **Challenge.** `POST /mobile/permissions/challenge` already picks its gate from the action kind and requires the approver key (`mobilePermissionsRoutes.ts:946-959`). The change is that it also answers `proof: 'device' | 'presence'` from the table, the card's current facts and the pool reader check (Multi-machine posture). Older apps ignore the field.
- **Verification.** A sibling of `provenDetail`, `provenAtLevel(req, res, g, action)`, handles a request carrying `deviceSignature`. When the table says `'device'` for the action as rebuilt at commit time, it verifies the device-domain signature over the same `permissionPresenceMessage` fields and consumes the challenge exactly as today. A `presenceSignature` goes to `provenDetail` unchanged. A device signature for an action that now needs presence gets `presence-required`.
- **Gate.** `writeGate` keeps every condition, including the approver requirement.
- **Record.** A Level 1 tap records `By.proof: 'device'` (`WorkCardStore.ts:172, 253`). Approval validity does not read `proof`, except the custom fold, which ignores `device`. The card's approval-source label (`workBoardViews.ts:89`) today shows "console PIN" for any proof other than `presence` or `message`; it gains "your phone (one tap)" for `device`, with a unit test.
- **Routes touched:** `POST /mobile/work-board/cards/:id/tap` (`:1025`), `/mobile/work/projects/pause`, `/done-item`, `/finish` (`:1125-1127`).

### 4. The iPhone and Mac apps

The apps must stop asking for Face ID on Level 1 actions and sign with the device key instead. That app change goes to the Apple app session (echo-instar-apple-app-rebuild) as a tracked commitment with this contract:
- Read `proof` from the challenge answer.
- Before signing a Level 1 action, show what it settles: the card's material fields, or the project action.
- **Only when the server says it can read them.** The server fixes the line version when it issues the challenge and stores it with that one-use challenge; at commit it requires every field that version and action call for, so a version 2 request missing one (including a Face ID retry) is refused, while a challenge issued at version 1 accepts the old line. The challenge answer carries `lineVersion`: `2` from a server that verifies the new fields (`deviceKeyFingerprint`, `materialHash` on every work-card action, `questionDigest`, `answerIndex`, and the displayed approval, hold or archive record id; all checked at commit and never stored except the endorsement), `1` or absent otherwise. The app adds the new fields only when it sees `2`, so an upgraded app works against today's server and against a rolled-back reader-only release (which answers `1`).
- **Endorse its pairing key on every Face ID action.** Add `deviceKeyFingerprint` (its own pairing-key fingerprint, derived on the phone exactly as the server's device record does, `MobileDeviceKeys.ts:58`: the first 16 hex characters of sha256 over the raw pairing public key, upper case, in four groups of four joined by `-`, e.g. `6983-C7A9-8387-D347`; the shared vectors pin it, and the signed activation row id carries the full key hash) as a field of the presence-signed action line, on every Face ID tap. The server stores it as `level1Endorsement` after it matches (§1), so an existing approver phone's first Face ID tap after the update enables Level 1 for the next eligible tap.
- **Carry the display binding on every work-card tap, Face ID included.** An upgraded app always sends `materialHash` of the displayed snapshot and, for `answer`, `questionDigest` and `answerIndex`, whether it signs with the device key or with Face ID. So a fallback to Face ID after `presence-required` still binds the question the owner saw; the server checks them whenever present. Older apps that send none keep today's checks.
- When `proof` is `'device'`, sign the same message with the device key under domain `instar-permission-device-v1`, send it as `deviceSignature`, and show no Face ID prompt.
- On `presence-required`, or a stale answer, redraw the card from the server and ask again before any Face ID prompt.
- Otherwise behave as today.

The Mac app is a `computer` device and never gets `'device'`. The server is safe without the app change, because presence is still accepted.

### 5. Chat engine and model changes (D-026): not in this cut

Identity's D-026 condition requires the change's **actual cost** to be disclosed. No reader today proves what a chat is billed on: a `claude-code` chat runs on a pay-per-use API key whenever the configured key is not a subscription token (`SessionManager.ts:6266-6272, 6806-6810`; `Config.ts:785-798`), and a Codex chat keeps `OPENAI_API_KEY` unless an account is pinned (`SessionManager.ts:6251-6255`). The billing would also have to be read on the machine the chat runs on, not the serving machine (`mobileSessionControlsRoutes.ts:407-409`). So every engine and model change keeps today's proof: Face ID in the app, and the typed yes in Telegram (owned by PR #4222). Project row 5c-d designs the billing reading and brings this category back to Identity.

### 6. What does not change

- Code approvals (pull requests) keep their GitHub review. Custom project-app code keeps Face ID.
- Anything that spends beyond the disclosed cost, pairs a device or agent, touches a credential, or widens anyone's access keeps its current checks.
- Approve-all, approve-and-widen and board-policy changes keep their current proof.
- The dashboard keeps its PIN steps.
- Work cards in Telegram: row 5d sends each approval card to the owner's chat with a link that opens it in the app; it carries no decision. When row 5k brings signed Telegram taps, the Level 1 actions in §2 use the same table and record `proof: 'telegram'`.

## Decision points touched

| Decision | Classification | Basis |
|---|---|---|
| Which proof an owner action needs (`ownerActionProof`) | invariant | basis: external-constraint; evidence: Identity's sign-off lists exactly which decisions may be Level 1 and their limits; the table is that list, closed, with everything else at today's proof |
| The inward predicate (D-048, permitting taps) | invariant | basis: external-constraint; evidence: Identity's D-048 and "ordinary internal" conditions; computed only from stored fold fields; missing means presence |
| Does a device-domain signature verify, from an approver phone that is not a computer or browser | invariant | basis: irreversible-consequence; evidence: it settles an owner decision; exact cryptographic and record checks over a one-use challenge, no judgment |

## Multi-machine posture

- **The proof table:** code, the same on every machine.
- **Work-card taps:** **unified**, recorded in the existing replicated work-card store, exactly like today's taps. `device` is a new value of an existing field.
- **Older readers (rollout and rollback condition).**
  - `vBy` (`WorkCardStore.ts:250-256`) rejects any `proof` other than `pin` or `presence`, so an older machine drops a `device` tap. For a restricting tap that fails open: the older reader keeps the card approved. Three rules close it.
  - (1) **Reader a release ahead of writers.** The parser for `device` and `telegram` ships in its own release, before any route writes them. That reader release is the **rollback floor before the flip**; after the flip the floor is the newer of it and row 5j's minimum holder build (Rollback, one rule per phase). A rollback below the floor is not supported once a `device` tap exists, and the release note says to fix forward.
  - (2) **Pool check at challenge and at commit.** `proof: 'device'` is offered at the challenge, and accepted again when the tap is recorded, only when every machine still in the pool (machines marked as having left are excluded) reports a version at or above the reader release, read per machine through `peerVersionOf` (`routes.ts:3303`: the coherence advert, then `hardware.instarVersion`, recorded at boot, `server.ts:28440-28442`), never through the monotonic pool floor, which would hide a machine that came back older. An unknown or older version means presence (today's behaviour), so a pool that changes between challenge and commit gets `presence-required`.
  - **The `level1-endorsement` kind.** Unified, as its own replicated kind in the coherence journal. Written only after the flip. A reader without the kind skips it without marking anything suspect (`JournalSyncApplier.ts:459`). Impact tier `'low'` through a `tierOf` function in the reader setup (registration has no tier field). Each reader re-verifies the Face ID evidence inside the record.
  - (3) **What an older reader does with a `device` record.** It does not simply skip it: its `vBy` rejects the record (`WorkCardStore.ts:253`), the stream reader marks the stream suspect and stops there, and every later record on that stream, for every card and including later Face ID holds and withdrawals, stops reaching that machine (`JournalSyncApplier.ts:33`). Rule (2) is what prevents this inside the pool: no `device` record is written while any machine still in the pool is below the reader release. The residual is a machine marked as having left the pool, or a newly paired machine, on a build below the reader release: it would stall on the first `device` record until it updates. Per Identity's ruling below, no `device` record is written until row 5j closes this. Restricting taps (hold, withdraw-approval, reopen, archive, confirm-done) additionally stay at Face ID until the pool enforces a minimum holder build (project row 5j), which also closes that residual (a below-floor machine cannot hold the lease and act). The switch is the constant `RESTRICTING_TAPS_LEVEL1 = false` in `ownerActionLevels.ts`. A source-level unit test (no import of the 5j module, so the build never depends on it) checks that while the constant is `true`, `ownerActionLevels.ts` imports row 5j's enforcement module and `server.ts` wires it; that import is added in the same pull request that flips the constant. A stream-level test feeds a journal with a `device` record to the older reader and shows it stops at that record (the documented stall), and a pool test shows no `device` record is written while a below-reader machine is in the pool. Identity ruled on 2026-12-03 at 14:12 (2b9f8f6a): "B. Keep device-proof writes dark until enforcement prevents an older rejoining reader from missing withdrawals while it can still act. Verify that row 5j covers that reader path, including rejoin and rollback." So **no device-proof record is written at all** until row 5j's enforcement is live. The switch is one constant, `LEVEL1_DEVICE_WRITES = false` in `ownerActionLevels.ts`; while false, every listed action answers `'presence'` at the challenge, exactly as today, and nothing new is stored. `ownerActionProof(action, facts, { deviceWrites })` takes the switch as a parameter: production passes the constant, and only unit and integration tests pass `true`, so the activated behaviour is tested now without being reachable in production. Row 5j's minimum holder build must be at or above this spec's reader release, so a machine 5j lets act can always read `device` records; rule (2) stays as a second check after the flip. After the flip, the supported rollback target is the newer of this reader release and 5j's minimum holder build, so a rolled-back machine both reads `device` records and is held by 5j until it has applied every record before acting; activation test (d) has two separate cases: (d1) roll back to exactly that target with a cached approval and an unapplied withdrawal, and verify it catches up before acting; (d2) roll back below it, and verify 5j refuses it. Restricting taps additionally need `RESTRICTING_TAPS_LEVEL1`. The same source-level test covers both constants: while either is `true`, `ownerActionLevels.ts` must import row 5j's enforcement module and `server.ts` must wire it. Before flipping, this row checks with Identity that 5j covers the reader path named in the ruling: a machine that left and rejoins, a newly paired machine on an older build, and rollback below the reader release. Activation also needs behavioral tests, run on the test agent with 5j live: a holder on an old build with a cached approval goes away, and a Face ID withdrawal is recorded after a device record. (a) The machine rejoins still on the old build: it cannot hold the lease or act. (b) It then upgrades: it regains authority only after it has applied the withdrawal. (c) A newly paired machine on an old build meets the same refusal as (a). (d) Rollback, as two cases (d1, d2) under rule (3).
- **Project taps:** unified through the existing project action path.

## Frontloaded Decisions

- **Scope is version 1 of cc0922b3, exactly**, narrowed where the code cannot yet meet a condition: chat engine and model changes (D-026) keep today's proof until row 5c-d; restricting taps wait for row 5j; Telegram buttons are row 5k.
- **App proof uses the device key on an approver phone**, replacing only the per-tap Face ID. A phone that has not turned on approvals keeps Face ID for everything, as today.
- **Presence stays accepted everywhere** Level 1 is allowed, so old apps keep working and the server and app ship independently.
- **D-082 needs no build.** The browser question is project row 5c-c for Identity.
- **If Identity rejects the inward reading of D-048**, `approve` and `retry` stay at presence and the rest ships.
- **Delivery:**
  - First, a reader release: the `By` parser accepts `device` and `telegram`, the `level1-endorsement` kind is registered and readable, and nothing writes either.
  - Then two pull requests, shipped dark: (1) the proof table, the device-domain signature and the work-card routes; (2) project tracking.
  - Then the flip, its own small pull request, only after: row 5j's enforcement is live; Identity confirms 5j covers rejoin, new pairing and rollback; and activation tests (a)-(d) pass on the test agent. The flip sets `LEVEL1_DEVICE_WRITES` (and later `RESTRICTING_TAPS_LEVEL1`) to true and adds the 5j import.
  - Dates are the project's, reported to the Chief of Staff.
- **Gate:** `LEVEL1_DEVICE_WRITES` (and `RESTRICTING_TAPS_LEVEL1` for restricting taps), both `false` in code; there is no config switch. Each route also keeps its existing feature gate.
- **Rollback, one rule per phase.** Before the flip (dark): revert any writer release down to the reader release; nothing has written `device` records. After the flip: the only supported target is the newer of the reader release and row 5j's minimum holder build; a machine rolled back there reads `device` records and is held by 5j until it has applied every record. Rolling back below that target is not supported after the flip, and 5j refuses such a machine.
- **Run boundary and handoffs.** Done when all of these hold:
  - the reader release and the two pull requests are merged and released, dark (this is "done" for this run; the flip is tracked on the project as row 5c-e, tied to row 5j);
  - the app path is proven dark on the test agent with the app build that implements §4 (it still uses Face ID, and its new fields are accepted), driven by the app session through the real app. The real app producing an accepted device-domain signature is an acceptance criterion of the flip (row 5c-e), tested against an activated throwaway agent;
  - Identity has reviewed the implementation before each push (tracked handoff to echo-identity-and-security-levels);
  - the §4 contract is handed to echo-instar-apple-app-rebuild as a tracked commitment.
  Justin is told what changed only when his installed app skips Face ID for these taps.

## Open questions

*(none)*

## Related work

```related-work-json
{
  "observedAt": "2026-12-03T22:00:00Z",
  "paths": [
    "src/server/workBoardRoutes.ts",
    "src/core/WorkCardStore.ts",
    "src/server/mobilePermissionsRoutes.ts",
    "src/server/workProjectActions.ts",
    "src/core/MobileDeviceKeyLedgerReplicatedStore.ts"
  ],
  "keywords": [
    "Level 1",
    "one tap",
    "Face ID",
    "device signature",
    "work card tap",
    "project pause",
    "grouping suggestions",
    "pairing-key endorsement",
    "signing-key rotation"
  ],
  "semanticScope": "Lowering the proof for Identity's narrow Level 1 set of everyday owner answers (work card answers and lifecycle, starting one internal card, project tracking status, grouping suggestions) to one owner-verified tap bound to the exact decision, in the Instar app",
  "mergedLookbackHours": 96,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "One Decision Card project plan row 5c and Identity's protection sign-off of 2 December; Apple app rebuild session owns the app side",
      "locator": "repo:.instar/state/handoffs/card-standard-audit/PROJECT.md",
      "matchCount": 5,
      "matches": [
        {
          "ref": "project one-decision-card row 5c",
          "decision": "extend",
          "reason": "This is row 5c, approved by Justin as document cc0922b3 version 1"
        },
        {
          "ref": "project instar-apple-app-rebuild",
          "decision": "extend",
          "reason": "The app must sign Level 1 actions with the device key; handed over as a tracked contract"
        },
        {
          "ref": "project one-decision-card row 5j",
          "decision": "reuse",
          "reason": "Its enforced minimum holder build gates ALL device-proof writes (Identity ruling 2b9f8f6a, 2026-12-03 14:12), not only restricting taps; activation also needs its rejoin, new-pairing and rollback coverage"
        },
        {
          "ref": "project one-decision-card row 5d",
          "decision": "set-aside",
          "reason": "Link-only Telegram notice for approval cards; it carries no decision"
        },
        {
          "ref": "project one-decision-card row 5k",
          "decision": "extend",
          "reason": "Signed Telegram taps through isolated lifeline ingress; when it lands the same proof table applies and records proof telegram"
        }
      ]
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "ls docs/specs for work-board, work-cards, phone-work-cards, topic-profile, one-tap; the closest were read",
      "locator": "repo:docs/specs/phone-work-cards.md",
      "matchCount": 5,
      "matches": [
        {
          "ref": "docs/specs/phone-work-cards.md",
          "decision": "extend",
          "reason": "Defines the app's signed work-card tap route whose proof this lowers for listed actions"
        },
        {
          "ref": "docs/specs/agent-work-cards-default.md",
          "decision": "reuse",
          "reason": "Its fold supplies the inward, agent-carried and approval facts the D-048 check reads"
        },
        {
          "ref": "docs/specs/TOPIC-PROFILE-SPEC.md",
          "decision": "set-aside",
          "reason": "Defines the profile proposal and typed yes; unchanged, since engine changes are out of this cut (row 5c-d)"
        },
        {
          "ref": "docs/specs/work-board-asks.md",
          "decision": "reuse",
          "reason": "Defines the card answer and lifecycle actions listed in the proof table"
        },
        {
          "ref": "docs/specs/telegram-approved-phone-activation.md (phone-approval-activation worktree, not yet merged)",
          "decision": "reuse",
          "reason": "Binds keyFingerprint with the presence key at activation; this spec reuses its fingerprint function and public-key byte encoding (shared vectors) so its activation can seed level1Endorsement"
        }
      ]
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "gh pr list --state open --limit 400 including drafts, filtered by the four paths and by title words (Face ID, one tap, work card, profile, engine, grouping); also filtered by MobileDeviceKeyLedgerReplicatedStore.ts and by pairing-key endorsement / signing-key rotation: no open PR changes the ledger's fields",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 6,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4222",
          "decision": "set-aside",
          "reason": "Owns the typed yes for profile changes; unchanged, since engine changes are out of this cut (row 5c-d)"
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4224",
          "decision": "set-aside",
          "reason": "One Face ID card that starts several waiting cards; approve-all stays at Face ID here, so no conflict"
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3809",
          "decision": "set-aside",
          "reason": "Dark signed owner approval slips for Face ID approvals; compared for the endorsement evidence: its slips sign one approval's content, not a pairing-key binding, so the endorsement carries its own Face ID-signed line instead; this change lowers proof only for the listed actions"
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3790",
          "decision": "set-aside",
          "reason": "Draft spec for approving listed cards with Face ID; a widening path that keeps Face ID"
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3824",
          "decision": "set-aside",
          "reason": "Code-owner pull request approval with Face ID; code approvals keep their proof here"
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3879",
          "decision": "reuse",
          "reason": "First approver enrollment; checked for a presence-signed pairing-key binding and found none (it binds the presence key only), so this spec adds the fingerprint inside the Face ID line; Level 1 also requires the approver presence key that enrollment creates"
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "gh pr list --state merged since 2026-11-29 --limit 300 filtered by the four paths and by TelegramAdapter.ts (rerun after the first attempt returned 502)",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Amerged",
      "matchCount": 5,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3827",
          "decision": "extend",
          "reason": "Shows each card's approval source; this change adds the label for the new device proof"
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4219",
          "decision": "set-aside",
          "reason": "Topic-profile operator binding across machines; engine changes are out of this cut (row 5c-d)"
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3887",
          "decision": "set-aside",
          "reason": "Projects Work Board owner decisions into Needs-you; reads cards, does not decide their proof"
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4178",
          "decision": "set-aside",
          "reason": "Needs-you source adapters for Work Board asks; display only"
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3453",
          "decision": "reuse",
          "reason": "Piece 3a approver presence key; Level 1 requires the phone to be an approver through it"
        }
      ]
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "GET /projects (2026-12-03 14:17 PST, 2 registered projects) searched for callback, button, one tap, single-use, proposal, Face ID, Level 1, minimum build, lease admission and catch-up: no registered project matched (the One Decision Card plan rows 5d, 5j and 5k are recorded under open projects); docs/specs searched for minimum holder build and catch-up: none",
      "locator": "repo:.instar/state/handoffs/card-standard-audit/PROJECT.md",
      "matchCount": 0,
      "matches": []
    }
  }
}
```


Candidates were also searched by meaning, not only by file name: `GET /semantic/search` for "approve with one tap", "lighter proof Face ID" and "device signature without Face ID" (2026-12-03 13:35 PST) returned stored learnings about Face ID evidence, the paired-phone Face ID proof, Work Board approval attribution and the Telegram-dependent first-device approval (the phone-approvals repair, a separate spec). None describes a lighter-proof design for these actions.

## Verification

- **Unit:**
  - `ownerActionProof` returns `'device'` only for the listed actions; everything else returns `'presence'`.
  - D-048: an inward agent-carried card without custom code qualifies. Each of these needs presence: outward, custom-code, a widening approval, approve-all, and an unknown condition.
  - Device-domain signature: valid, wrong domain, wrong key, revoked key, reused challenge, a presence signature presented as device and the reverse; a non-approver phone, a `computer` or `localBinding` device, a browser device, and a PIN-approved device without a presence key all get presence.
  - Inward predicate: permitting taps on an outward or version card need presence. Restricting taps get presence while `RESTRICTING_TAPS_LEVEL1` is false; when it is true, an inward card gets Level 1 and an outward or version card gets presence.
  - Older reader: the stream-level stall test and the no-write-while-below-reader pool test (Multi-machine posture rule 3); a pool change between challenge and commit gives `presence-required`.
  - `By.proof` parses the new values; the approval-source label shows "your phone (one tap)" for `device`.
  - Switch: while `LEVEL1_DEVICE_WRITES` is false, every listed action answers `'presence'` at the challenge and a device-signed tap is refused.
  - Project taps: each handler calls only the tracking loop methods listed in §2; a project changed between display and tap is refused at commit.
  - Signing key: a Face ID line carrying a fingerprint that does not match the active device record stores nothing; a pairing-key replacement during the confirming Face ID tap, between challenge and commit, or since the last confirming tap gets `presence-required`; the next Face ID tap that endorses the new key restores Level 1.
  - Line versions: an upgraded app against a `lineVersion: 1` server (today's, and the reader-only rollback release) sends the old line and succeeds with Face ID; against a `2` server it sends the new fields.
  - Concurrent endorsements: two machines endorsing different keys for one device at once resolve to one record; a tap whose key does not match the winner gets presence until the next Face ID endorsement; an endorsement bound to a since-revoked ledger row is ignored.
  - Endorsement replay: a second machine verifies an endorsement from replicated data alone, after the challenge has expired, against the shared vectors.
  - Reactivation: revoking and re-activating the same key bytes leaves the old endorsement ignored until a new one.
  - Server-owned: a device-proof tap on a server-owned card gets presence, including a version card whose project-app record has not arrived.
  - Endorsement provenance: a received endorsement whose signature does not verify, or whose line fingerprint differs, is ignored and the device stays unendorsed.
  - Lifecycle binding: an `unhold` signed over hold A after it was replaced by hold B, and an `unarchive` over a replaced archive record, are each refused as stale.
  - Fail closed: a latest endorsement that fails verification gives presence even when an older valid one exists.
  - Endorsement rebinding: removing and re-enrolling the approver with a new presence key while the pairing key survives gets presence until a new Face ID endorsement.
  - Digest vectors: the server's `questionDigest` matches every entry in the shared vector file.
  - Endorsement: an existing approver phone with no stored fingerprint gets presence; after its first Face ID tap carrying `deviceKeyFingerprint`, its next eligible tap is accepted with device proof (when `LEVEL1_DEVICE_WRITES` is on in the test).
  - Version binding: a Face ID retry on a version 2 challenge that omits `materialHash` or the displayed record id is refused; a version 1 challenge accepts the old line.
  - Server-owned before classification: every eligible tap (answer, approve, retry) on a server-owned card whose version-card record has not arrived gets presence.
  - Retry binding: a `retry` signed for failed attempt A is refused after attempt B fails.
  - Fallback binding: a question-only edit between a `presence-required` and the Face ID retry is refused as stale and the app redraws.
  - Question binding: a question-only edit with the same options and index, and a changed prompt on a question without options with the card hash unchanged, each get stale.
  - Display binding: a device tap without `materialHash` is refused; one signed over a superseded `materialHash` is refused as stale for each action (answer, approve, retry, unhold, unarchive); an answer whose option text at `answerIndex` changed after display is refused as stale; Face ID taps keep today's checks.
  - D-048 conditional: the `approve`/`retry` device cases run only when Identity's recorded decision accepts the inward reading; otherwise the tests assert both need presence while an inward `answer` still succeeds with device proof.
- **Integration:**
  - The challenge answer carries `proof`.
  - Dark (production wiring): every listed action's challenge answers `proof: 'presence'`, and a device-signed tap is refused.
  - Activated (test seam `deviceWrites: true`): a work-card answer with a device signature from an endorsed approver phone succeeds and records `proof: 'device'`; the same from a phone without a presence key gets presence.
  - A custom-code card approve with a device signature is refused with a plain reason.
  - Activated: project pause with a device signature succeeds.
  - An old-app presence signature still works on every route.
- **E2E:** production server wiring, dark: a paired owner phone's card answer and project pause are challenged for presence and settle with Face ID as today; a device-signed attempt is refused. The activated path is covered by integration through the test seam and, at the flip, by activation tests (a)-(d).

## Maturation plan

- **test-agent-live:** dark: the three tiers above, then a throwaway agent built from the exact head: every listed action still asks for presence and a device-signed tap is refused. **At the flip:** a throwaway agent with 5j live and `LEVEL1_DEVICE_WRITES` on runs activation tests (a)-(d), then a device-signed card answer, start of an inward card (only if Identity accepted the D-048 reading; otherwise presence) and project pause each settle once and record `proof: 'device'`; a non-approver key, a computer device and an outward-card answer each get presence.
- **live user surface before done:** the throwaway agent run drives the real HTTP routes with a real P-256 device key exactly as the app will. The phone route counts as proven end to end only when the Apple app build implementing §4 has been driven through the same scenarios on the test agent by the app session; until then this spec's run boundary says "server side done, app side pending" and Justin is not told the change is live.
- **dev-agent-live:** dark: Echo on the Studio after the update shows no change. At the flip, with the app build that implements §4: Justin's next inward card answer and project pause take no Face ID and record `proof: 'device'`.
- **fleet:** the dark release ships with no behaviour change, because the constants are false in code. The flip ships later as its own release; after it, the pool-reader check (rule 2) and 5j's enforcement both keep the new proof off any pool with a machine below the floor. Identity reviews the flip's Studio evidence (one owner tap per category, no fail-open record) before it is called graduated on the project.
- **graduation criterion:** dark: the three tiers pass on the exact head and Identity's implementation review concurs. Activated: tests (a)-(d) pass with 5j live, Identity confirms 5j's coverage, and one real owner tap per category is recorded on the Studio.
- **dark-window:** from the dark release until row 5j's enforcement is live (row 5j proposal due Mon 7 Dec; tracked as row 5c-e); basis: Identity's ruling of 2026-12-03 14:12 (2b9f8f6a); lifts when 5j is live and Identity confirms its coverage.
- **ladder:** mobilePairing.permissionActions
